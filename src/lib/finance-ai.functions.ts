// Server-only helper that suggests which ledger category a cost belongs in.
import { createServerFn } from "@tanstack/react-start";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/lib/finance-data";
import { createLovableAiGatewayRunIdFetch } from "@/lib/run-id";
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { assertOperational } from '@/lib/operational-controls.server';

const MODEL = "openai/gpt-6-astra";
const GATEWAY = "https://ai.gateway.lovable.dev/v1";

export const suggestCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { description: string }) => input)
  .handler(async ({ data,context }) => {
    const memberships=await context.supabase.from('company_members').select('company_id').eq('user_id',context.userId);
    if(memberships.error||!memberships.data?.length)throw new Error('Active company required');
    for(const m of memberships.data)await assertOperational(context.supabase,m.company_id,'ai');
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) throw new Error("AI is not set up for this workspace.");
    const description = data.description.trim();
    if (description.length < 3) throw new Error("Type what the cost was for first.");

    const provider = createOpenAI({
      baseURL: GATEWAY,
      apiKey,
      headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
      fetch: createLovableAiGatewayRunIdFetch().fetch,
    });

    const result = streamText({
      model: provider.responses(MODEL),
      instructions:
        "You sort roofing-company costs into ledger categories. Reply with exactly one word from this list and nothing else: " +
        EXPENSE_CATEGORIES.join(", ") +
        ". Labor is crew or payroll. Materials is anything bought to install. Equipment is rentals or tools. Fuel is vehicle or truck. Insurance is policies or bonds. Marketing is ads, flyers or canvassing. Office is supplies, software or rent. Other is a last resort.",
      messages: [{ role: "user", content: description }],
      providerOptions: {
        openai: {
          store: false,
          forceReasoning: true,
          reasoningEffort: "low",
          reasoningSummary: "auto",
          include: ["reasoning.encrypted_content"],
        },
      },
    });

    const text = (await result.text).toLowerCase();
    const match = EXPENSE_CATEGORIES.find((c) => text.includes(c.toLowerCase()));
    return { category: (match ?? "Other") as ExpenseCategory };
  });
