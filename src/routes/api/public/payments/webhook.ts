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
          if (event.type === "checkout.session.completed" && s.payment_status !== "unpaid") await markSupplementPaid(s, env);
          if (event.type === "checkout.session.async_payment_succeeded") await markSupplementPaid(s, env);
          return Response.json({ received: true });
        } catch (e) {
          console.error("Webhook error:", e);
          return new Response("Webhook error", { status: 400 });
        }
      },
    },
  },
});
