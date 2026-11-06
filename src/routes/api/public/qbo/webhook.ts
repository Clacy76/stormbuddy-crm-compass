// QuickBooks Online webhook receiver. Intuit signs the raw body with the app's
// webhook verifier token (HMAC-SHA256, base64) in the `intuit-signature` header.
// The payload is never trusted for data: each notification only queues a canonical
// re-fetch of the named entity, which the sync engine performs with the tenant's
// own tokens. Unknown realms are acknowledged and ignored.
import { createFileRoute } from "@tanstack/react-router";
import { dedupeKey } from "@/lib/qbo";

async function verifyIntuitSignature(body: string, header: string | null): Promise<boolean> {
  const verifier = process.env["QBO_WEBHOOK_VERIFIER"];
  if (!verifier || !header) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(verifier), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const expected = Buffer.from(new Uint8Array(signed)).toString("base64");
  if (expected.length !== header.length) return false;
  // timing-safe compare
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ header.charCodeAt(i);
  return diff === 0;
}

interface WebhookPayload {
  eventNotifications?: Array<{
    realmId?: string;
    dataChangeEvent?: { entities?: Array<{ name?: string; id?: string; operation?: string; lastUpdated?: string }> };
  }>;
}

export const Route = createFileRoute("/api/public/qbo/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        const ok = await verifyIntuitSignature(body, request.headers.get("intuit-signature"));
        if (!ok) return new Response("Invalid signature", { status: 401 });

        let payload: WebhookPayload;
        try {
          payload = JSON.parse(body) as WebhookPayload;
        } catch {
          return new Response("Bad payload", { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let queued = 0;
        for (const note of payload.eventNotifications ?? []) {
          const realmId = note.realmId;
          if (!realmId) continue;
          const { data: conn } = await supabaseAdmin
            .from("qbo_connections")
            .select("company_id, status")
            .eq("realm_id", realmId)
            .eq("status", "connected")
            .maybeSingle();
          if (!conn) continue; // unknown or disconnected tenant — acknowledge, do nothing
          for (const entity of note.dataChangeEvent?.entities ?? []) {
            const name = (entity.name ?? "").toLowerCase();
            const id = entity.id;
            if (!id) continue;
            // Only invoice/payment changes feed reconciliation; everything else is ignored.
            if (name !== "invoice" && name !== "payment") continue;
            const version = entity.lastUpdated ?? new Date().toISOString();
            const { error } = await supabaseAdmin.from("qbo_sync_queue").upsert(
              {
                company_id: conn.company_id,
                direction: "import",
                entity: name === "payment" ? "payment" : "invoice",
                local_id: id,
                dedupe_key: dedupeKey("import", name, id, version),
                payload: {},
              },
              { onConflict: "company_id,dedupe_key", ignoreDuplicates: true },
            );
            if (!error) queued += 1;
          }
        }
        return Response.json({ queued });
      },
    },
  },
});
