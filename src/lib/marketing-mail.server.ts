/**
 * Bulk marketing email provider adapter. Server-only.
 *
 * Marketing blasts must NOT go through the app's transactional email service
 * (mixing marketing with sign-in/notice mail damages sender reputation), so
 * campaigns send through a dedicated provider configured with server secrets:
 *   MARKETING_EMAIL_API_KEY      — provider API key (Resend-compatible API)
 *   MARKETING_EMAIL_FROM_DOMAIN  — verified tenant sending domain
 *   MARKETING_EMAIL_FROM_NAME    — optional default sender name
 *   MARKETING_WEBHOOK_SECRET     — provider webhook signing secret
 * When the key or domain is missing the adapter reports provider_not_configured
 * and every send is blocked — the UI shows "setup required", never a fake send.
 */

export interface ProviderConfig {
  apiKey: string;
  fromDomain: string;
  fromName: string;
}

export function getProviderConfig(env: NodeJS.ProcessEnv = process.env): ProviderConfig | null {
  const apiKey = env["MARKETING_EMAIL_API_KEY"];
  const fromDomain = env["MARKETING_EMAIL_FROM_DOMAIN"];
  if (!apiKey || !fromDomain) return null;
  return { apiKey, fromDomain, fromName: env["MARKETING_EMAIL_FROM_NAME"] || "StormBuddy" };
}

export type SendResult =
  | { sent: true; providerId: string | null }
  | { sent: false; reason: "provider_not_configured" | "rate_limited" | "rejected"; detail?: string };

export interface CampaignMessage {
  to: string;
  toName?: string | null;
  subject: string;
  html: string;
  replyTo?: string | null;
  idempotencyKey: string;
}

/** Send one campaign email to one recipient through the configured provider. */
export async function sendCampaignEmail(cfg: ProviderConfig, msg: CampaignMessage): Promise<SendResult> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": msg.idempotencyKey,
      },
      body: JSON.stringify({
        from: `${cfg.fromName} <campaigns@${cfg.fromDomain}>`,
        to: msg.toName ? [`${msg.toName} <${msg.to}>`] : [msg.to],
        subject: msg.subject,
        html: msg.html,
        ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
      }),
    });
    if (res.status === 429) return { sent: false, reason: "rate_limited" };
    if (!res.ok) return { sent: false, reason: "rejected", detail: `provider ${res.status}` };
    const body = (await res.json().catch(() => null)) as { id?: string } | null;
    return { sent: true, providerId: body?.id ?? null };
  } catch (e) {
    return { sent: false, reason: "rejected", detail: e instanceof Error ? e.message : "network error" };
  }
}

/** Branded campaign HTML. Unsubscribe footer is required for marketing mail. */
export function renderCampaignHtml(opts: {
  brandName: string;
 brandColor?: string | null;
  postalAddress?: string | null;
  body: string;
  unsubscribeUrl: string;
}): string {
  const color = opts.brandColor || "#172C47";
  const paragraphs = opts.body
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1f2937">${p.replace(/\n/g, "<br/>")}</p>`)
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#ffffff;font-family:Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="border-bottom:3px solid ${color};padding-bottom:12px;margin-bottom:18px">
      <span style="font-size:18px;font-weight:bold;color:${color}">${opts.brandName}</span>
    </div>
    ${paragraphs}
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>
    <p style="font-size:11px;color:#6b7280;line-height:1.5">
      ${opts.postalAddress ? `${opts.postalAddress}<br/>` : ""}
      You are receiving this because you are a customer or contact of ${opts.brandName}.
      <a href="${opts.unsubscribeUrl}" style="color:#6b7280">Unsubscribe</a> from marketing emails.
    </p>
  </div></body></html>`;
}
