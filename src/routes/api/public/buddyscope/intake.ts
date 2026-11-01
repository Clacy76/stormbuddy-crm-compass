import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { findLeadByAddress, hashKey } from "@/lib/field-intake";

// Buddy Scope app → StormBuddy. Caller proves which company it belongs to with
// a per-company connection key (Authorization: Bearer sbk_...), stored hashed.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type",
};

const Body = z.object({
  external_id: z.string().min(1).max(200).optional(),
  address: z.string().trim().min(3).max(300),
  photos: z.array(z.object({
    content_type: z.enum(["image/jpeg", "image/png", "image/webp", "image/heic"]),
    data_base64: z.string().min(10).max(15_000_000),
  })).max(30).default([]),
  measurements: z.record(z.union([z.string().max(500), z.number(), z.boolean(), z.null()])).default({}),
  estimate_total: z.number().nonnegative().max(10_000_000).optional(),
  report_url: z.string().url().max(1000).optional(),
  notes: z.string().max(5000).default(""),
});

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });

export const Route = createFileRoute("/api/public/buddyscope/intake")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const key = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
        if (!key || !key.startsWith("sbk_")) return json({ error: "Missing connection key" }, 401);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: row } = await supabaseAdmin.from("integration_keys").select("id, company_id").eq("key_hash", await hashKey(key)).eq("kind", "buddyscope").is("revoked_at", null).maybeSingle();
        if (!row) return json({ error: "Invalid connection key" }, 401);

        let body: z.infer<typeof Body>;
        try { body = Body.parse(await request.json()); } catch (e) { return json({ error: "Invalid request", details: e instanceof z.ZodError ? e.issues : undefined }, 400); }

        const company = row.company_id;
        const { data: leadRows } = await supabaseAdmin.from("crm_records").select("rec_id, data").eq("company_id", company).eq("kind", "leads");
        const leads = (leadRows ?? []).map((r) => ({ id: r.rec_id, address: (r.data as { address?: string })?.address }));
        const lead = findLeadByAddress(leads, body.address);

        const folder = `${company}/${crypto.randomUUID()}`;
        const paths: string[] = [];
        for (const [i, p] of body.photos.entries()) {
          const bytes = Uint8Array.from(atob(p.data_base64), (c) => c.charCodeAt(0));
          const path = `${folder}/${i + 1}.${p.content_type.split("/")[1]}`;
          const { error } = await supabaseAdmin.storage.from("field-photos").upload(path, bytes, { contentType: p.content_type });
          if (error) return json({ error: "Photo upload failed" }, 500);
          paths.push(path);
        }

        const record = {
          company_id: company, source: "buddyscope", external_id: body.external_id ?? null, address: body.address,
          lead_rec_id: lead?.id ?? null, photos: paths, measurements: body.measurements,
          estimate_total: body.estimate_total ?? null, report_url: body.report_url ?? null, notes: body.notes,
        };
        const q = body.external_id
          ? supabaseAdmin.from("field_uploads").upsert(record, { onConflict: "company_id,source,external_id" })
          : supabaseAdmin.from("field_uploads").insert(record);
        const { data: saved, error } = await q.select("id").single();
        if (error) return json({ error: "Could not save" }, 500);
        await supabaseAdmin.from("integration_keys").update({ last_used_at: new Date().toISOString() }).eq("id", row.id);
        return json({ ok: true, id: saved.id, matched_lead: Boolean(lead), photos: paths.length });
      },
    },
  },
});
