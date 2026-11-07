import { createFileRoute } from "@tanstack/react-router";
import { readVerified, admin, finalizeCall } from "@/lib/jackie.server";
import { twiml, say } from "@/lib/jackie";

// After a transfer attempt: logs the outcome and falls back to a callback promise.
export const Route = createFileRoute("/api/public/jackie/dial-result")({
  server: { handlers: { POST: async ({ request }) => {
    const v = await readVerified(request);
    if (!v.ok) return v.response;
    const { CallSid, DialCallStatus } = v.params;
    const db = await admin();
    const { data: call } = await db.from("jackie_calls").select("*").eq("call_sid", CallSid ?? "").maybeSingle();
    const result = String(DialCallStatus ?? "unknown").slice(0, 30);
    if (call) { await db.from("jackie_calls").update({ transfer_result: result, updated_at: new Date().toISOString() }).eq("id", call.id); await finalizeCall(db, { ...call, transfer_result: result }); }
    const body = result === "completed" ? "<Hangup/>" : say("Nobody's available to pick up right now. I'll make sure someone calls you back shortly. Goodbye.") + "<Hangup/>";
    return new Response(twiml(body), { headers: { "Content-Type": "text/xml" } });
  } } },
});
