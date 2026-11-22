import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertOperational } from "@/lib/operational-controls.server";
import { ROOM_KINDS, normalizeProgram, type PlanIntent } from "./stormy-floorplan";

const uuid = z.string().uuid();
const Input = z.object({
  companyId: uuid,
  planId: uuid.nullable().optional(),
  leadRecId: z.string().max(80).nullable().optional(),
  message: z.string().trim().min(2).max(600),
  program: z.unknown().optional(),
  floorPrograms: z.array(z.object({ floor: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER), program: z.unknown() })).optional(),
});

const Cars = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const Op = z.discriminatedUnion("op", [
  z.object({ op: z.literal("move_room"), room: z.string().max(60), to: z.enum(["front", "back", "left", "right"]) }),
  z.object({ op: z.literal("resize_room"), room: z.string().max(60), factor: z.number().describe("Multiplier: 'bigger' ≈ 1.3, 'much bigger' ≈ 1.6, 'smaller' ≈ 0.75") }),
  z.object({ op: z.literal("add_room"), roomKind: z.enum(ROOM_KINDS), name: z.string().max(40) }),
  z.object({ op: z.literal("remove_room"), room: z.string().max(60) }),
  z.object({ op: z.literal("rename_room"), room: z.string().max(60), name: z.string().max(40) }),
  z.object({ op: z.literal("set_target"), sqft: z.number() }),
  z.object({ op: z.literal("set_garage"), cars: Cars }),
  z.object({ op: z.literal("add_windows"), side: z.enum(["front", "back", "left", "right"]), style: z.enum(["french", "standard"]), count: z.number().int().describe("0 = as many as fit sensibly") }),
]);
export const IntentSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("create"), bedrooms: z.number().int(), fullBaths: z.number().int(), halfBaths: z.number().int(), targetLivingSqft: z.number(), garageCars: Cars,
    extras: z.array(z.enum(["office", "dining", "pantry", "laundry"])).max(4), unsupported: z.array(z.string().max(200)).max(8), reply: z.string().max(400), floor: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional() }),
  z.object({ kind: z.literal("edit"), ops: z.array(Op).max(12), unsupported: z.array(z.string().max(200)).max(8), reply: z.string().max(400), floor: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional() }),
  z.object({ kind: z.literal("floor"), action: z.literal("add"), floor: z.number().int().min(2).max(Number.MAX_SAFE_INTEGER).optional(), duplicate: z.boolean(), unsupported: z.array(z.string().max(200)).max(8), reply: z.string().max(400) }),
  z.object({ kind: z.literal("unsupported"), unsupported: z.array(z.string().max(200)).max(8), reply: z.string().max(400) }),
]);

const INSTRUCTIONS = `You are Stormy inside StormBuddy's Plan Builder. Turn the user's words into ONE typed intent for a multi-story concept floor plan.
You never draw geometry: software computes all walls, doors and dimensions from your intent.
- "create": a new layout on one floor. Defaults when unstated: 2 full baths for 3+ bedrooms (1 for fewer), 0 half baths, 2-car garage, 2000 sq ft. Square footage means heated living area; the garage is separate. Only put office in extras if asked (dining, pantry and laundry are included automatically).
- "edit": changes to one CURRENT floor program (given as JSON). Use room names exactly as listed. "back"/"rear" = back, "front"/"street side" = front. Moving between left and right sides is allowed.
- Floor numbers are 1-based story numbers with no product story-count cap: ground/first = 1, second = 2, third = 3, and commercial towers may use floor 50 or higher. For "on the third floor make the pantry bigger", use kind edit with floor 3. Without an explicit floor, omit floor to use the selected floor. Skyscrapers are concept models only, never structural or code-reviewed designs.
- "floor": use action add for "add a second floor", "add a third floor", or "repeat this typical floor through level 8". floor is the requested 1-based story number; omit it for the next floor. duplicate=true only when the user asks to copy/repeat the current or typical floor. Adding never replaces an existing floor.
- Anything the software cannot do (basements, curved or angled walls, exact room dimensions, lot setbacks, code compliance, porches, decks, specific styles, engineered stairs) goes in "unsupported" as a short phrase. Still apply the parts you can.
- If nothing actionable remains, use kind "unsupported".
- Windows: "put French windows on the front" → edit op add_windows (side front, style french, count 0 unless a number is given). "French doors", "bay windows", "picture windows" etc. are not French windows: list them as unsupported. add_windows also works on hand-drawn plans with no current program.
- If there is no current program on the requested floor and the user asks for room edits, use "unsupported" and ask them to start a layout on that floor first.
- reply: one short plain sentence describing what you will change and naming any requested floor. Never claim the plan is code-compliant or buildable.`;

const uuidRe = /^[0-9a-f-]{36}$/i;

/** Draft with Stormy: authorized, model-backed intent extraction. Geometry is generated deterministically by the caller. */
export const draftFloorplanIntent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => Input.parse(input))
  .handler(async ({ data, context }): Promise<{ intent: PlanIntent }> => {
    await assertOperational(context.supabase, data.companyId, "stormy");
    // Same authorization as saving the plan: the user must be able to edit this plan (or create one) for this company/lead.
    let lead = data.leadRecId?.trim() || null, owner = context.userId, action: "create" | "edit" = "create";
    if (data.planId && uuidRe.test(data.planId)) {
      const { data: plan } = await context.supabase.from("concept_plans").select("created_by,lead_rec_id").eq("company_id", data.companyId).eq("id", data.planId).maybeSingle();
      if (!plan) throw new Error("Plan not found or not available in your access");
      owner = plan.created_by; lead = plan.lead_rec_id; action = "edit";
    }
    const { data: ok, error } = await context.supabase.rpc("concept_plan_allowed", { _company: data.companyId, _lead: lead as string, _owner: owner, _action: action });
    if (error || !ok) throw new Error("You do not have permission to draft on this plan");

    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) throw new Error("Stormy isn't configured for drafting yet.");
    const program = normalizeProgram(data.program);
    const floorPrograms = (data.floorPrograms ?? []).map((floor) => ({ floor: floor.floor, program: normalizeProgram(floor.program) }));
    const [{ createOpenAI }, { generateText, tool }, { createLovableAiGatewayRunIdFetch }] = await Promise.all([import("@ai-sdk/openai"), import("ai"), import("@/lib/run-id")]);
    const provider = createOpenAI({ baseURL: "https://ai.gateway.lovable.dev/v1", apiKey, headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" }, fetch: createLovableAiGatewayRunIdFetch().fetch });
    try {
      const result = await generateText({
        model: provider.responses("openai/gpt-6-astra"),
        instructions: INSTRUCTIONS,
        prompt: `Selected floor program: ${program ? JSON.stringify({ targetLivingSqft: program.targetLivingSqft, garageCars: program.garageCars, rooms: program.rooms.map((r) => ({ name: r.name, kind: r.kind, side: r.zone })) }) : "none (empty pad)"}\nAll floor programs (1-based story numbers): ${JSON.stringify(floorPrograms.map((floor) => ({ floor: floor.floor, program: floor.program ? { targetLivingSqft: floor.program.targetLivingSqft, rooms: floor.program.rooms.map((r) => ({ name: r.name, kind: r.kind, side: r.zone })) } : null })))}\n\nUser: ${data.message}`,
        tools: { plan_intent: tool({ description: "The typed floor plan intent", inputSchema: IntentSchema }) },
        toolChoice: { type: "tool", toolName: "plan_intent" },
        providerOptions: { openai: { store: false, reasoningEffort: "low" } },
      });
      const call = result.toolCalls.find((c) => c.toolName === "plan_intent");
      const parsed = IntentSchema.safeParse(call?.input);
      if (!parsed.success) throw new Error("invalid-intent");
      return { intent: parsed.data as PlanIntent };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("Draft with Stormy failed", msg);
      if (/402|credit/i.test(msg)) throw new Error("Stormy is out of AI credits right now. Your sketch was not changed.");
      if (/429|rate/i.test(msg)) throw new Error("Stormy is busy — try again in a minute. Your sketch was not changed.");
      if (msg === "invalid-intent") throw new Error("Stormy's answer didn't pass the plan checks, so nothing was changed. Try rephrasing.");
      throw new Error("Stormy couldn't read that request. Your sketch was not changed.");
    }
  });
