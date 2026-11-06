import { createFileRoute } from "@tanstack/react-router";
import { type StripeEnv, verifyWebhook } from "@/lib/stripe.server";

async function markSupplementPaid(session: any, env: StripeEnv) {
  const supplementId = session.metadata?.supplementId;
  if (!supplementId) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: sup } = await supabaseAdmin.from("supplements").select("id, paid, history").eq("id", supplementId).maybeSingle();
  if (!sup || sup.paid) return; // idempotent: never double-mark
  const history = Array.isArray(sup.history) ? sup.history : [];
  await supabaseAdmin.from("supplements").update({
    paid: true,
    paid_at: new Date().toISOString(),
    payment_session_id: session.id,
    payment_env: env,
    history: [...history, { at: new Date().toISOString(), event: `Paid $125${env === "sandbox" ? " (test payment)" : ""}` }],
  }).eq("id", supplementId);
}

/**
 * Activate a marketing campaign credit after a verified, paid checkout.
 * Idempotent on stripe_session_id — a replayed event never creates a second
 * credit. Sandbox purchases are recorded but labeled as test credits.
 */
async function activateMarketingCredit(session: any, env: StripeEnv) {
  if (session.metadata?.kind !== "marketing_credits") return;
  const companyId = session.metadata?.companyId;
  const recipients = Number(session.metadata?.recipients);
  const priceCents = Number(session.metadata?.priceCents);
  if (!companyId || !recipients || recipients <= 0 || Number.isNaN(priceCents)) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: existing } = await supabaseAdmin.from("campaign_credits").select("id").eq("stripe_session_id", session.id).maybeSingle();
  if (existing) return; // idempotent
  await supabaseAdmin.from("campaign_credits").insert({
    company_id: companyId,
    recipients_total: recipients,
    price_cents: priceCents,
    status: "active",
    stripe_session_id: session.id,
    environment: env,
  });
  if (session.metadata?.campaignId) {
    const { data: c } = await supabaseAdmin.from("marketing_campaigns").select("status").eq("id", session.metadata.campaignId).eq("company_id", companyId).maybeSingle();
    if (c && (c.status === "draft" || c.status === "quoted")) {
      await supabaseAdmin.from("marketing_campaigns").update({ status: "paid", price_cents: priceCents, updated_at: new Date().toISOString() }).eq("id", session.metadata.campaignId);
    }
  }
}

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawEnv = new URL(request.url).searchParams.get("env");
        if (rawEnv !== "sandbox" && rawEnv !== "live") return Response.json({ received: true, ignored: "invalid env" });
        const env: StripeEnv = rawEnv;
        try {
          const event = await verifyWebhook(request, env);
          const s = event.data.object;
          if (event.type === "checkout.session.completed" && s.payment_status !== "unpaid") { await markSupplementPaid(s, env); await activateMarketingCredit(s, env); }
          if (event.type === "checkout.session.async_payment_succeeded") { await markSupplementPaid(s, env); await activateMarketingCredit(s, env); }
          return Response.json({ received: true });
        } catch (e) {
          console.error("Webhook error:", e);
          return new Response("Webhook error", { status: 400 });
        }
      },
    },
  },
});
