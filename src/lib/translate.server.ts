import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";
import { createLovableAiGatewayRunIdFetch } from "@/lib/run-id";

const LANGS = { es: "Spanish (Latin American, as used by U.S. roofing crews)" };

/** Translates English UI strings with the AI gateway. Returns null if the reply can't be used. */
export async function aiTranslate(texts: string[], lang: keyof typeof LANGS): Promise<string[] | null> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("Translation isn't set up.");
  const provider = createOpenAI({ baseURL: "https://ai.gateway.lovable.dev/v1", apiKey, headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" }, fetch: createLovableAiGatewayRunIdFetch().fetch });
  const result = streamText({
    model: provider.responses("openai/gpt-6-astra"),
    providerOptions: { openai: { forceReasoning: true, reasoningEffort: "low", reasoningSummary: "auto", store: false, include: ["reasoning.encrypted_content"] } },
    system: `Translate each string in the JSON array from English to ${LANGS[lang]} for a roofing CRM app. Keep it short and natural, keep the same meaning. Do not translate people's names, street addresses, company names, product names (StormBuddy, Buddy Scope, Stormy, HarborShield, NOAA), numbers, money, dates, or IDs — copy those exactly. Keep punctuation and symbols. Reply with only a JSON array of the translations in the same order and same length.`,
    prompt: JSON.stringify(texts),
  });
  const text = await result.text;
  try {
    const arr = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    return Array.isArray(arr) && arr.length === texts.length ? arr.map((x) => String(x ?? "")) : null;
  } catch { return null; }
}
