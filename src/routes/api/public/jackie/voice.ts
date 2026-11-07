import { createFileRoute } from "@tanstack/react-router";
import { readVerified, admin, lineFor } from "@/lib/jackie.server";
import { twiml, say, gather, greeting } from "@/lib/jackie";

const xml = (body: string) => new Response(body, { headers: { "Content-Type": "text/xml" } });

// Twilio "A call comes in" webhook. Signature-verified; only enabled, non-sandbox, AI-on lines answer.
export const Route = createFileRoute("/api/public/jackie/voice")({
  server: { handlers: { POST: async ({ request }) => {
    const v = await readVerified(request);
    if (!v.ok) return v.response;
    const { CallSid, From, To, Direction } = v.params;
    if (!CallSid || !/^CA[0-9a-f]{32}$/.test(CallSid) || (Direction && Direction !== "inbound")) return xml(twiml(say("Sorry, this line can't take that call.") + "<Hangup/>"));
    const db = await admin();
    const line = await lineFor(db, To ?? "");
    if (!line) return xml(twiml(say("Thanks for calling. Our assistant isn't available right now. Please call back later.") + "<Hangup/>"));
    const hello = greeting(line.business_name, line.agent_name, line.greeting);
    await db.from("jackie_calls").upsert({ company_id: line.company_id, agent_id: line.agent_id, call_sid: CallSid, from_number: From ?? null, disclosure_given: true, transcript: [{ who: "jackie", text: hello }] }, { onConflict: "call_sid", ignoreDuplicates: true });
    return xml(twiml(gather(hello, "/api/public/jackie/turn")));
  } } },
});
