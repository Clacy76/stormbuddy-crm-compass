import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { authorizeChat, db } from "@/lib/buddy.server";
import { aiTranslate } from "@/lib/translate.server";

// Translates on-screen text for the signed-in company and caches it per company,
// so each phrase is only translated once.
const Body = z.object({ lang: z.enum(["es"]), texts: z.array(z.string().min(1).max(600)).min(1).max(80) });

export const Route = createFileRoute("/api/translate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authorizeChat(request,'ai');
        if (auth instanceof Response) return auth;
        let body: z.infer<typeof Body>;
        try { body = Body.parse(await request.json()); } catch { return Response.json({ error: "Invalid request" }, { status: 400 }); }
        const client = db(auth.token);
        const texts = Array.from(new Set(body.texts));
        const { data: cached } = await client.from("ui_translations").select("src,out").eq("company_id", auth.companyId).eq("lang", body.lang).in("src", texts);
        const out: Record<string, string> = Object.fromEntries((cached ?? []).map((r) => [r.src, r.out]));
        const missing = texts.filter((t) => !(t in out));
        if (missing.length) {
          const got = await aiTranslate(missing, body.lang);
          if (got) {
            const rows = missing.map((src, i) => ({ company_id: auth.companyId, lang: body.lang, src, out: got[i] ?? src }));
            rows.forEach((r) => (out[r.src] = r.out));
            await client.from("ui_translations").upsert(rows, { onConflict: "company_id,lang,src", ignoreDuplicates: true });
          }
        }
        return Response.json({ translations: out });
      },
    },
  },
});
