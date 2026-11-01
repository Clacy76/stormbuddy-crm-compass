import { createFileRoute } from "@tanstack/react-router";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";
import { z } from "zod";
import { authorizeChat, db } from "@/lib/buddy.server";
import { createLovableAiGatewayRunIdFetch } from "@/lib/run-id";

// Translates on-screen text for the signed-in company and caches it per company,
// so each phrase is only translated once.
const Body = z.object({ lang: z.enum(["es"]), texts: z.array(z.string().min(1).max(600)).min(1).max(80) });
const LANGS = { es: "Spanish (Latin American, as used by U.S. roofing crews)" };

export const Route = createFileRoute("/api/translate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authorizeChat(request);
        if (auth instanceof Response) return auth;
        let body: z.infer<typeof Body>;
        try { body = Body.parse(await request.json()); } catch { return Response.json({ error: "Invalid request" }, { status: 400 }); }
        const client = db(auth.token);
        const texts = Array.from(new Set(body.texts));
        const { data: cached } = await client.from("ui_translations").select("src,out").eq("company_id", auth.companyId).eq("lang", body.lang).in("src", texts);
        const out: Record<string, string> = Object.fromEntries((cached ?? []).map((r) => [r.src, r.out]));
        const missing = texts.filter((t) => !(t in out));
        if (missing.length) {
          const apiKey = process.env["LOVABLE_API_KEY"];
          if (!apiKey) return Response.json({ error: "Translation isn't set up." }, { status: 500 });
          const provider = createOpenAI({ baseURL: "https://ai.gateway.lovable.dev/v1", apiKey, headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" }, fetch: createLovableAiGatewayRunIdFetch().fetch });
          const result = streamText({
            model: provider.responses("openai/gpt-6-astra"),
            providerOptions: { openai: { forceReasoning: true, reasoningEffort: "low", reasoningSummary: "auto", store: false, include: ["reasoning.encrypted_content"] } },
            system: `Translate each string in the JSON array from English to ${LANGS[body.lang]} for a roofing CRM app. Keep it short and natural, keep the same meaning. Do not translate people's names, street addresses, company names, product names (StormBuddy, Buddy Scope, Stormy, HarborShield, NOAA), numbers, money, dates, or IDs — copy those exactly. Keep punctuation and symbols. Reply with only a JSON array of the translations in the same order and same length.`,
            prompt: JSON.stringify(missing),
          });
          const text = await result.text;
          let arr: unknown;
          try { arr = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { arr = null; }
          if (Array.isArray(arr) && arr.length === missing.length) {
            const rows = missing.map((src, i) => ({ company_id: auth.companyId, lang: body.lang, src, out: String(arr[i] ?? src) }));
            rows.forEach((r) => (out[r.src] = r.out));
            await client.from("ui_translations").upsert(rows, { onConflict: "company_id,lang,src", ignoreDuplicates: true });
          }
        }
        return Response.json({ translations: out });
      },
    },
  },
});
