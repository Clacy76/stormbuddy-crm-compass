import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertOperational } from "@/lib/operational-controls.server";
import type { TradeOp } from "./plan-trades";

const uuid = z.string().uuid();
const Input = z.object({ companyId: uuid, planId: uuid.nullable().optional(), leadRecId: z.string().max(80).nullable().optional(), message: z.string().trim().min(2).max(600), rooms: z.array(z.string().max(60)).max(40) });
const TradeEnum = z.enum(["plumbing", "electrical", "hvac"]);
const OpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("shared_wet_wall"), roomA: z.string().max(60), roomB: z.string().max(60) }),
  z.object({ op: z.literal("island_outlet"), room: z.string().max(60) }),
  z.object({ op: z.literal("duct_run"), from: z.string().max(60).nullable(), to: z.array(z.string().max(60)).max(12) }),
  z.object({ op: z.literal("add_fixture"), trade: TradeEnum, kind: z.enum(["sink", "toilet", "shower", "tub", "washer_box", "water_heater", "hose_bib", "receptacle", "gfci", "switch", "light", "panel", "floor_box", "air_handler", "supply", "return", "condenser", "thermostat", "exhaust_fan"]), room: z.string().max(60) }),
]);
export const TradeIntentSchema = z.object({ ops: z.array(OpSchema).max(10), unsupported: z.array(z.string().max(200)).max(8), reply: z.string().max(400) });

const INSTRUCTIONS = `You are Stormy inside StormBuddy's Plan Builder trade coordination layers (plumbing, electrical, HVAC) for a residential concept plan.
You never draw geometry; software places symbols and routes deterministically from typed ops. Use room names exactly from the given list.
- "kitchen and laundry share a plumbing wall" / "back to back plumbing" → shared_wet_wall(roomA, roomB).
- "outlet on the island" / "island receptacle" → island_outlet(room = the kitchen).
- "run ducts" / "conceptual duct layout" → duct_run(from = equipment room if named else null, to = rooms named, [] for bedrooms + living).
- Single symbols ("add a toilet in Bath") → add_fixture.
- Never size pipes, wires, breakers or ducts, never compute circuit loads, never specify structural penetrations or notching, never claim code compliance or approval. Put such requests, and anything else unsupported (gas lines, second floor, exact heights), in "unsupported".
- reply: one short plain sentence of what you will place. Say it is conceptual.`;

/** Stormy trade suggestions: authorized, model-backed typed ops only. Caller applies them with pure plan-trades.ts. */
export const draftTradeIntent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => Input.parse(input))
  .handler(async ({ data, context }): Promise<{ ops: TradeOp[]; unsupported: string[]; reply: string }> => {
    await assertOperational(context.supabase, data.companyId, "stormy");
    let lead = data.leadRecId?.trim() || null, owner = context.userId, action: "create" | "edit" = "create";
    if (data.planId) {
      const { data: plan } = await context.supabase.from("concept_plans").select("created_by,lead_rec_id").eq("company_id", data.companyId).eq("id", data.planId).maybeSingle();
      if (!plan) throw new Error("Plan not found or not available in your access");
      owner = plan.created_by; lead = plan.lead_rec_id; action = "edit";
    }
    const { data: ok, error } = await context.supabase.rpc("concept_plan_allowed", { _company: data.companyId, _lead: lead as string, _owner: owner, _action: action });
    if (error || !ok) throw new Error("You do not have permission to draft on this plan");
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) throw new Error("Stormy isn't configured for drafting yet.");
    const [{ createOpenAI }, { generateText, tool }, { createLovableAiGatewayRunIdFetch }] = await Promise.all([import("@ai-sdk/openai"), import("ai"), import("@/lib/run-id")]);
    const provider = createOpenAI({ baseURL: "https://ai.gateway.lovable.dev/v1", apiKey, headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" }, fetch: createLovableAiGatewayRunIdFetch().fetch });
    try {
      const result = await generateText({
        model: provider.responses("openai/gpt-6-astra"), instructions: INSTRUCTIONS,
        prompt: `Rooms: ${data.rooms.length ? data.rooms.join(", ") : "none labeled"}\n\nUser: ${data.message}`,
        tools: { trade_intent: tool({ description: "Typed trade coordination ops", inputSchema: TradeIntentSchema }) },
        toolChoice: { type: "tool", toolName: "trade_intent" }, providerOptions: { openai: { store: false, reasoningEffort: "low" } },
      });
      const parsed = TradeIntentSchema.safeParse(result.toolCalls.find((c) => c.toolName === "trade_intent")?.input);
      if (!parsed.success) throw new Error("invalid-intent");
      return parsed.data as { ops: TradeOp[]; unsupported: string[]; reply: string };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("Trade suggestion failed", msg);
      if (/402|credit/i.test(msg)) throw new Error("Stormy is out of AI credits right now. Nothing was changed.");
      if (/429|rate/i.test(msg)) throw new Error("Stormy is busy — try again in a minute. Nothing was changed.");
      if (msg === "invalid-intent") throw new Error("Stormy's answer didn't pass the checks, so nothing was changed. Try rephrasing.");
      throw new Error("Stormy couldn't read that request. Nothing was changed.");
    }
  });
