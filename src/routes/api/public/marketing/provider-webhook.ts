// Bulk email provider delivery webhook (bounces, complaints, unsubscribes).
// Public path — security is the provider signature, verified before any write.
// Returns 503 until MARKETING_WEBHOOK_SECRET is configured; never fakes success.
import { createFileRoute } from "@tanstack/react-router";

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Buffer.from(new Uint8Array(sig)).toString("hex");
}

export const Route = createFileRoute("/api/public/marketing/provider-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["MARKETING_WEBHOOK_SECRET"];
        if (!secret) return new Response("Marketing webhook not configured", { status: 503 });

        const body = await request.text();
        const signature = request.headers.get("x-marketing-signature") ?? "";
        const expected = await hmacHex(secret, body);
        if (signature !== expected) return new Response("Invalid signature", { status: 401 });

        let event: { type?: string; company_id?: string; email?: string; idempotency_key?: string };
        try {
          event = JSON.parse(body);
        } catch {
          return new Response("Invalid payload", { status: 400 });
        }
        if (!event.company_id || !event.email || !event.type) return new Response("Missing fields", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const email = event.email.trim().toLowerCase();

        if (event.type === "bounced" || event.type === "complained" || event.type === "unsubscribed") {
          // Local convenience copy — the provider remains the suppression authority.
          await supabaseAdmin.from("marketing_suppressions").upsert(
            { company_id: event.company_id, email, source: event.type },
            { onConflict: "company_id,email" },
          );
        }
        if (event.idempotency_key) {
          const status = event.type === "delivered" ? "sent" : event.type === "bounced" || event.type === "complained" ? "failed" : null;
          if (status) {
            await supabaseAdmin.from("campaign_recipients")
              .update({ status, reason: event.type })
              .eq("idempotency_key", event.idempotency_key)
              .eq("status", status === "sent" ? "queued" : "sent");
          }
        }
        return Response.json({ received: true });
      },
    },
  },
});
