import { createFileRoute } from "@tanstack/react-router";
import { readVerified, admin, finalizeCall, recordUsage } from "@/lib/jackie.server";

// Number-level call status callback: final status + duration. Usage is recorded once per call.
export const Route = createFileRoute("/api/public/jackie/status")({
  server: { handlers: { POST: async ({ request }) => {
    const v = await readVerified(request);
    if (!v.ok) return v.response;
    const { CallSid, CallStatus, CallDuration } = v.params;
    if (!["completed", "busy", "no-answer", "failed", "canceled"].includes(CallStatus ?? "")) return new Response(null, { status: 204 });
    const db = await admin();
    const { data: call } = await db.from("jackie_calls").select("*").eq("call_sid", CallSid ?? "").maybeSingle();
    if (!call) return new Response(null, { status: 204 });
    await finalizeCall(db, call);
    await recordUsage(db, call, CallStatus!, CallDuration);
    return new Response(null, { status: 204 });
  } } },
});
