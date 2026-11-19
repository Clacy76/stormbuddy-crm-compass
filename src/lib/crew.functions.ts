import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { crewOrderView, emailMatches, tokenOk, type CrewShare, type OrderItem } from "@/lib/crew";

async function sha256(t: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
const newToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** Contractor sends (or re-sends) a portal invite. Old links for the crew stop working. */
export const sendCrewInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { crewId: string; origin: string; days?: number }) => ({
    crewId: String(d.crewId), origin: String(d.origin), days: Math.min(60, Math.max(1, Math.round(Number(d.days) || 30))),
  }))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: crew } = await supabase.from("crews").select("id, company_id, name, leader, email, companies(name)").eq("id", data.crewId).maybeSingle();
    if (!crew) throw new Error("Crew not found, or only the company owner can manage crews");
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "sendCrewInvite", crew.company_id);
    const { data: ok } = await supabase.rpc("has_company_role", { _company: crew.company_id, _roles: ["owner"] });
    if (!ok) throw new Error("Only the company owner can invite crews");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(crew.email)) throw new Error("Add a valid crew leader email first");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    await supabaseAdmin.from("crew_access").update({ revoked_at: now }).eq("crew_id", crew.id).is("revoked_at", null);
    const token = newToken();
    const expires = new Date(Date.now() + data.days * 86400000);
    const { error } = await supabaseAdmin.from("crew_access").insert({ company_id: crew.company_id, crew_id: crew.id, email: crew.email.toLowerCase(), token_hash: await sha256(token), expires_at: expires.toISOString(), created_by: userId });
    if (error) throw new Error("Could not create the invite");
    let origin = data.origin;
    try { origin = new URL(data.origin).origin; } catch { origin = new URL(getRequest().url).origin; }
    const link = `${origin}/crew/${token}`;
    let emailNote = "Invite emailed";
    try {
      const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
      const r = await sendTemplateEmail("crew-invite", crew.email, {
        templateData: { leader: crew.leader, crewName: crew.name, companyName: (crew.companies as { name: string } | null)?.name, link, expires: expires.toDateString() },
        idempotencyKey: `crew-invite-${crew.id}-${token.slice(0, 8)}`,
      });
      if (!r.sent) emailNote = "Recipient unsubscribed — share the link directly";
    } catch (e) {
      console.error("crew invite email failed", e);
      emailNote = "Email not sent yet (sender domain may still be verifying) — share the link directly";
    }
    return { link, emailNote, expiresAt: expires.toISOString() };
  });

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

async function resolveAccess(admin: Admin, token: string, email: string) {
  if (!tokenOk(token)) return null;
  const { data: acc } = await admin.from("crew_access").select("id, company_id, crew_id, email, expires_at, revoked_at, accepted_at").eq("token_hash", await sha256(token)).maybeSingle();
  if (!acc) return null;
  const {assertOperational}=await import('@/lib/operational-controls.server');
  try{await assertOperational(admin,acc.company_id,'account');}catch{return {state:'revoked' as const};}
  if (acc.revoked_at) return { state: "revoked" as const };
  if (new Date(acc.expires_at) < new Date()) return { state: "expired" as const };
  if (!emailMatches(acc.email, email)) return { state: "email" as const, companyId: acc.company_id };
  return { state: "ok" as const, acc };
}

/** Crew opens the portal: link token + their invited email address. Returns only their assigned jobs. */
export const getCrewPortal = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string; email: string }) => ({ token: String(d.token), email: String(d.email ?? "") }))
  .handler(async ({ data }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const r = await resolveAccess(admin, data.token, data.email);
    if (!r) return { state: "invalid" as const };
    if (r.state !== "ok") return { state: r.state };
    const { acc } = r;
    const now = new Date().toISOString();
    await admin.from("crew_access").update({ last_used_at: now, ...(acc.accepted_at ? {} : { accepted_at: now }) }).eq("id", acc.id);
    const [{ data: crew }, { data: company }, { data: asg }] = await Promise.all([
      admin.from("crews").select("name, leader").eq("id", acc.crew_id).single(),
      admin.from("companies").select("name").eq("id", acc.company_id).single(),
      admin.from("crew_assignments").select("*").eq("crew_id", acc.crew_id).eq("company_id", acc.company_id).order("start_date", { ascending: true }),
    ]);
    const ids = (asg ?? []).map((a) => a.id);
    const jobIds = (asg ?? []).map((a) => a.job_rec_id);
    const [{ data: orders }, { data: msgs }, { data: reqs }] = await Promise.all([
      jobIds.length ? admin.from("material_orders").select("*").eq("company_id", acc.company_id).in("job_rec_id", jobIds) : Promise.resolve({ data: [] as never[] }),
      ids.length ? admin.from("crew_messages").select("id, assignment_id, sender, author, kind, body, photo_path, created_at").in("assignment_id", ids).order("created_at") : Promise.resolve({ data: [] as never[] }),
      ids.length ? admin.from("crew_material_requests").select("id, assignment_id, item, qty, unit, reason, status, review_note, order_id, created_at").in("assignment_id", ids).order("created_at", { ascending: false }) : Promise.resolve({ data: [] as never[] }),
    ]);
    const paths = (msgs ?? []).map((m) => m.photo_path).filter((p): p is string => !!p);
    const urls: Record<string, string> = {};
    if (paths.length) {
      const { data: s } = await admin.storage.from("field-photos").createSignedUrls(paths, 3600);
      (s ?? []).forEach((x) => { if (x.path && x.signedUrl) urls[x.path] = x.signedUrl; });
    }
    const jobs = (asg ?? []).map((a) => {
      const share = (a.share ?? {}) as CrewShare;
      return {
        id: a.id, job: a.job_rec_id, label: a.job_label, address: a.address, start: a.start_date, end: a.end_date,
        scope: a.scope, instructions: share.instructions === false ? "" : a.instructions, contact: share.contact === false ? "" : a.contact,
        progress: a.progress, status: a.status,
        orders: share.materials === false ? [] : (orders ?? []).filter((o) => o.job_rec_id === a.job_rec_id).map((o) => crewOrderView({ ...o, items: (o.items ?? []) as unknown as OrderItem[] }, share)),
        messages: (msgs ?? []).filter((m) => m.assignment_id === a.id).map((m) => ({ ...m, photo: m.photo_path ? urls[m.photo_path] ?? null : null, photo_path: undefined })),
        requests: (reqs ?? []).filter((q) => q.assignment_id === a.id),
      };
    });
    return { state: "ok" as const, company: company?.name ?? "Your contractor", crew: crew?.name ?? "", leader: crew?.leader ?? "", jobs };
  });

/** Crew posts a message, progress update, delivery confirmation/issue, or extra material request. */
export const crewPost = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string; email: string; assignmentId: string; kind: string; body?: string; progress?: number; orderId?: string; item?: string; qty?: number; unit?: string; photo?: string | undefined }) => {
    const kinds = ["message", "progress", "received", "issue", "request"] as const;
    const kind = kinds.find((k) => k === d.kind);
    if (!kind) throw new Error("Unknown action");
    const photo = d.photo ? String(d.photo) : undefined;
    if (photo && (photo.length > 8_000_000 || !/^data:image\/(png|jpe?g|webp|heic);base64,/.test(photo))) throw new Error("Photo must be an image under 6 MB");
    return {
      token: String(d.token), email: String(d.email ?? ""), assignmentId: String(d.assignmentId), kind,
      body: String(d.body ?? "").slice(0, 4000), progress: d.progress == null ? undefined : Math.min(100, Math.max(0, Math.round(Number(d.progress)))),
      orderId: d.orderId ? String(d.orderId) : undefined, item: String(d.item ?? "").slice(0, 200), qty: Number(d.qty) || 0, unit: String(d.unit ?? "").slice(0, 30), photo,
    };
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const r = await resolveAccess(admin, data.token, data.email);
    if (!r || r.state !== "ok") throw new Error("Your portal link is no longer valid");
    const { acc } = r;
    const { data: a } = await admin.from("crew_assignments").select("id, company_id, job_rec_id").eq("id", data.assignmentId).eq("crew_id", acc.crew_id).maybeSingle();
    if (!a) throw new Error("That job isn't assigned to your crew");
    const { data: crew } = await admin.from("crews").select("name, leader").eq("id", acc.crew_id).single();
    const author = crew?.leader || crew?.name || "Crew";
    let photo_path: string | null = null;
    if (data.photo) {
      const m = data.photo.match(/^data:(image\/[a-z]+);base64,(.*)$/);
      if (!m || !m[1] || !m[2]) throw new Error("Bad photo");
      const mime = m[1]; const b64 = m[2];
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const path = `${a.company_id}/crew/${a.id}/${crypto.randomUUID()}.${(mime.split("/")[1] ?? "jpg").replace("jpeg", "jpg")}`;
      const { error } = await admin.storage.from("field-photos").upload(path, bin, { contentType: mime });
      if (error) throw new Error("Photo upload failed");
      photo_path = path;
    }
    if (data.kind === "request") {
      if (!data.item || data.qty <= 0) throw new Error("Enter the material and quantity");
      const { error } = await admin.from("crew_material_requests").insert({ company_id: a.company_id, assignment_id: a.id, item: data.item, qty: data.qty, unit: data.unit, reason: data.body, photo_path });
      if (error) throw new Error("Could not send the request");
      await admin.from("crew_messages").insert({ company_id: a.company_id, assignment_id: a.id, sender: "crew", author, kind: "request", body: `Requested ${data.qty} ${data.unit} ${data.item}${data.body ? ` — ${data.body}` : ""}`, photo_path });
      return { ok: true };
    }
    if (data.kind === "received" || data.kind === "issue") {
      if (data.orderId) {
        const { data: o } = await admin.from("material_orders").select("id").eq("id", data.orderId).eq("company_id", a.company_id).eq("job_rec_id", a.job_rec_id).maybeSingle();
        if (!o) throw new Error("Order not found for this job");
        if (data.kind === "received") await admin.from("material_orders").update({ crew_received_at: new Date().toISOString() }).eq("id", o.id);
      }
    }
    if (data.kind === "progress" && data.progress != null) await admin.from("crew_assignments").update({ progress: data.progress, status: data.progress >= 100 ? "complete" : "in_progress" }).eq("id", a.id);
    const body = data.kind === "progress" ? `Progress ${data.progress ?? 0}%${data.body ? ` — ${data.body}` : ""}` : data.kind === "received" ? `Materials received${data.body ? ` — ${data.body}` : ""}` : data.body;
    if (!body && !photo_path) throw new Error("Write a message or add a photo");
    const { error } = await admin.from("crew_messages").insert({ company_id: a.company_id, assignment_id: a.id, sender: "crew", author, kind: data.kind, body, photo_path });
    if (error) throw new Error("Could not send");
    return { ok: true };
  });

/** Spanish for the crew portal: only for a valid crew link, cached per contractor like the main app. */
export const crewTranslate = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string; email: string; texts: string[] }) => ({
    token: String(d.token), email: String(d.email ?? ""),
    texts: Array.from(new Set((Array.isArray(d.texts) ? d.texts : []).map(String).filter((t) => t && t.length <= 600))).slice(0, 80),
  }))
  .handler(async ({ data }) => {
    if (!data.texts.length) return {} as Record<string, string>;
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const r = await resolveAccess(admin, data.token, data.email);
    // Only static screen text is translated, so a live (not expired/revoked) link is enough — even before the email step.
    if (!r || (r.state !== "ok" && r.state !== "email")) return {} as Record<string, string>;
    const company = r.state === "ok" ? r.acc.company_id : r.companyId;
    const { data: cached } = await admin.from("ui_translations").select("src,out").eq("company_id", company).eq("lang", "es").in("src", data.texts);
    const out: Record<string, string> = Object.fromEntries((cached ?? []).map((c) => [c.src, c.out]));
    const missing = data.texts.filter((t) => !(t in out));
    if (missing.length) {
      const { assertOperational } = await import('@/lib/operational-controls.server');
      await assertOperational(admin,company,'ai');
      const { aiTranslate } = await import("@/lib/translate.server");
      const got = await aiTranslate(missing, "es");
      if (got) {
        const rows = missing.map((src, i) => ({ company_id: company, lang: "es", src, out: got[i] ?? src }));
        rows.forEach((x) => (out[x.src] = x.out));
        await admin.from("ui_translations").upsert(rows, { onConflict: "company_id,lang,src", ignoreDuplicates: true });
      }
    }
    return out;
  });
