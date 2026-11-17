import { createFileRoute } from "@tanstack/react-router";
import { campaignAttributionMatches, settledPaymentMatches, supplementAttributionMatches } from "@/lib/payment-fulfillment";
import { type StripeEnv, verifyWebhook } from "@/lib/stripe.server";

async function markSupplementPaid(session: any, env: StripeEnv) {
  const supplementId = session.metadata?.supplementId;
  if (!supplementId) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: sup, error: readError } = await supabaseAdmin.from("supplements")
    .select("id, order_no, company_id, price_cents, paid, history").eq("id", supplementId).maybeSingle();
  if (readError) throw new Error(`Supplement payment lookup failed: ${readError.message}`);
  if (!sup || sup.paid) return; // idempotent: never double-mark
  if (!supplementAttributionMatches(session, sup, env)) throw new Error("Supplement payment attribution mismatch");
  const history = Array.isArray(sup.history) ? sup.history : [];
  const { error: updateError } = await supabaseAdmin.from("supplements").update({
    paid: true,
    paid_at: new Date().toISOString(),
    payment_session_id: session.id,
    payment_env: env,
    history: [...history, { at: new Date().toISOString(), event: `Paid $${(sup.price_cents / 100).toFixed(2)}${env === "sandbox" ? " (test payment)" : ""}` }],
  }).eq("id", supplementId).eq("paid", false);
  if (updateError) throw new Error(`Supplement payment update failed: ${updateError.message}`);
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
  if (!companyId || !Number.isInteger(recipients) || recipients <= 0 || !Number.isInteger(priceCents) || priceCents < 0) {
    throw new Error("Marketing payment metadata is invalid");
  }
  if (!settledPaymentMatches(session, env, priceCents)) throw new Error("Marketing payment settlement mismatch");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: existing, error: existingError } = await supabaseAdmin.from("campaign_credits")
    .select("id").eq("stripe_session_id", session.id).maybeSingle();
  if (existingError) throw new Error(`Marketing credit lookup failed: ${existingError.message}`);
  if (existing) return; // idempotent

  if (session.metadata?.campaignId) {
    const { data: campaign, error: campaignError } = await supabaseAdmin.from("marketing_campaigns")
      .select("id, recipient_count, price_cents, status")
      .eq("id", session.metadata.campaignId).eq("company_id", companyId).maybeSingle();
    if (campaignError) throw new Error(`Campaign payment lookup failed: ${campaignError.message}`);
    if (!campaign || !campaignAttributionMatches(campaign, recipients, priceCents)) {
      throw new Error("Campaign payment attribution mismatch");
    }
  }

  const { error: insertError } = await supabaseAdmin.from("campaign_credits").insert({
    company_id: companyId,
    recipients_total: recipients,
    price_cents: priceCents,
    status: "active",
    stripe_session_id: session.id,
    environment: env,
  });
  if (insertError) throw new Error(`Marketing credit activation failed: ${insertError.message}`);
  if (session.metadata?.campaignId) {
    const { data: c, error: readCampaignError } = await supabaseAdmin.from("marketing_campaigns")
      .select("status").eq("id", session.metadata.campaignId).eq("company_id", companyId).maybeSingle();
    if (readCampaignError) throw new Error(`Campaign status lookup failed: ${readCampaignError.message}`);
    if (c && (c.status === "draft" || c.status === "quoted")) {
      const { error: updateError } = await supabaseAdmin.from("marketing_campaigns")
        .update({ status: "paid", price_cents: priceCents, updated_at: new Date().toISOString() })
        .eq("id", session.metadata.campaignId).eq("company_id", companyId);
      if (updateError) throw new Error(`Campaign paid-status update failed: ${updateError.message}`);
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
