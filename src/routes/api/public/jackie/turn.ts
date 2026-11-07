import { createFileRoute } from "@tanstack/react-router";
import { readVerified, admin, lineFor, aiTurn, finalizeCall, MAX_TURNS, mergeFields } from "@/lib/jackie.server";
import { twiml, say, gather, xmlEscape, type Turn } from "@/lib/jackie";

const xml = (body: string) => new Response(body, { headers: { "Content-Type": "text/xml" } });
const CALLBACK = "I'll make sure someone from the team calls you back shortly. Thanks for calling, goodbye.";

// Each caller utterance (Gather result). Stateless: state lives in jackie_calls.
export const Route = createFileRoute("/api/public/jackie/turn")({
  server: { handlers: { POST: async ({ request }) => {
    const v = await readVerified(request);
    if (!v.ok) return v.response;
    const { CallSid, To, SpeechResult } = v.params;
    const db = await admin();
    const { data: call } = await db.from("jackie_calls").select("*").eq("call_sid", CallSid ?? "").maybeSingle();
    const line = call ? await lineFor(db, To ?? "") : null;
    if (!call || !line || line.company_id !== call.company_id) return xml(twiml(say("Sorry, something went wrong. Please call back.") + "<Hangup/>"));
    const transcript: Turn[] = Array.isArray(call.transcript) ? call.transcript : [];
    const heard = (SpeechResult ?? "").trim().slice(0, 600);
    if (heard) transcript.push({ who: "caller", text: heard });
    const turns = call.turns + 1;
    const ai = heard ? await aiTurn(line.business_name, transcript, call.collected ?? {}, call.from_number ?? undefined, line.agent_name) : null;
    const fields = ai ? mergeFields(call.collected ?? {}, ai.fields) : (call.collected ?? {});
    const done = !!ai?.done || turns >= MAX_TURNS;
    const wantsTransfer = !!ai?.wantsTransfer;
    let reply = ai?.reply ?? (heard ? "Sorry, I'm having trouble on my end." : "Are you still there?");
    let out: string;
    if (wantsTransfer && line.transfer_number) {
      reply = "Okay, connecting you to the team now. One moment.";
      out = say(reply) + `<Dial timeout="20" action="/api/public/jackie/dial-result" method="POST" answerOnBridge="true"><Number>${xmlEscape(line.transfer_number)}</Number></Dial>`;
    } else if (wantsTransfer || done || (!ai && heard)) {
      reply = wantsTransfer ? `Nobody's available to pick up right now. ${CALLBACK}` : done && ai ? ai.reply : CALLBACK;
      out = say(reply) + "<Hangup/>";
    } else out = gather(reply, "/api/public/jackie/turn");
    transcript.push({ who: "jackie", text: reply });
    const row = { transcript, collected: fields, turns, transfer_requested: call.transfer_requested || wantsTransfer, updated_at: new Date().toISOString() };
    await db.from("jackie_calls").update(row).eq("id", call.id);
    if (done || wantsTransfer || (!ai && heard)) await finalizeCall(db, { ...call, ...row });
    return xml(twiml(out));
  } } },
});
