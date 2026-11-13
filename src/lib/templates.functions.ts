import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createLovableAiGatewayRunIdFetch } from "@/lib/run-id";
import { assertOperational } from '@/lib/operational-controls.server';

const Input = z.object({
  companyId: z.string().uuid(),
  kind: z.string().min(2).max(80),
  details: z.string().max(4000).default(""),
  state: z.string().max(40).default(""),
});

const INSTRUCTIONS = `You draft document templates for a roofing contractor. Write plain text only (no markdown symbols like # or **).
Use these fill-in blanks exactly where they belong: {{company}}, {{customer}}, {{address}}, {{price}}. Use {{date}} for dates.
Start with the document title in capitals. Use short headed sections. Leave clear blank lines for anything specific to a job.
Keep it practical and readable for a homeowner. Do not invent license numbers, phone numbers or legal citations.
End with signature lines for the customer and the contractor.`;

/** Owner-only: AI writes a first draft of a template. The owner reviews and edits it before saving. */
export const draftTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "draftTemplate", data.companyId);
    await assertOperational(context.supabase,data.companyId,'ai');
    const { data: isOwner } = await context.supabase.rpc("has_company_role", { _company: data.companyId, _roles: ["owner"] });
    if (!isOwner) throw new Error("Only the company owner can generate templates.");
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) throw new Error("Template drafting isn't configured yet.");
    const provider = createOpenAI({ baseURL: "https://ai.gateway.lovable.dev/v1", apiKey, headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" }, fetch: createLovableAiGatewayRunIdFetch().fetch });
    try {
      const result = streamText({
        model: provider.responses("openai/gpt-6-astra"),
        system: INSTRUCTIONS,
        prompt: `Document type: ${data.kind}\nState: ${data.state || "not specified"}\nWhat the owner wants included:\n${data.details || "(standard terms)"}`,
        providerOptions: { openai: { forceReasoning: true, reasoningEffort: "low", reasoningSummary: "auto", store: false, include: ["reasoning.encrypted_content"] } },
      });
      const text = (await result.text).trim();
      if (!text) throw new Error("empty");
      return { body: text };
    } catch (e) {
      console.error("Template draft error", e);
      const msg = e instanceof Error ? e.message : String(e);
      if (/402|credit/i.test(msg)) throw new Error("Out of AI credits right now.");
      if (/429|rate/i.test(msg)) throw new Error("Busy — please try again in a minute.");
      throw new Error("Couldn't draft the template. Please try again.");
    }
  });
