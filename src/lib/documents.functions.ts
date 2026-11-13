import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const tokenOk = (t: string) => /^[A-Za-z0-9_-]{32,80}$/.test(t);

export const sendForSignature = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { documentId: string; days: number; origin: string }) => ({
    documentId: String(d.documentId),
    days: Math.min(30, Math.max(1, Math.round(Number(d.days) || 7))),
    origin: String(d.origin),
  }))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: doc, error } = await supabase.from("documents").select("*, companies(name)").eq("id", data.documentId).single();
    if (error || !doc) throw new Error("Document not found or not allowed");
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "sendForSignature", doc.company_id);
    if (doc.status === "signed") throw new Error("Already signed");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(doc.signer_email)) throw new Error("Add a valid signer email first");
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const expires = new Date(Date.now() + data.days * 86400000);
    const { error: upErr } = await supabase.from("documents").update({ sign_token: token, expires_at: expires.toISOString(), sent_at: new Date().toISOString(), status: "sent", updated_at: new Date().toISOString() }).eq("id", doc.id);
    if (upErr) throw new Error("You don't have permission to send this document");
    let origin = data.origin;
    try { origin = new URL(data.origin).origin; } catch { origin = new URL(getRequest().url).origin; }
    const link = `${origin}/sign/${token}`;
    let emailNote = "Invite emailed";
    try {
      const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
      const r = await sendTemplateEmail("signing-invite", doc.signer_email, {
        templateData: { signerName: doc.signer_name, companyName: (doc.companies as { name: string } | null)?.name, title: doc.title, link, expires: expires.toDateString() },
        idempotencyKey: `signing-invite-${doc.id}-${token.slice(0, 8)}`,
      });
      if (!r.sent) emailNote = "Recipient has unsubscribed — share the link directly";
    } catch (e) {
      console.error("signing invite email failed", e);
      emailNote = "Email not sent yet (sender domain may still be verifying) — share the link directly";
    }
    await supabase.from("document_events").insert({ document_id: doc.id, company_id: doc.company_id, event: "sent", detail: `${emailNote} · to ${doc.signer_email} · expires ${expires.toDateString()}`, actor: context.userId });
    return { link, emailNote, expiresAt: expires.toISOString() };
  });

export const getSigningDocument = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string }) => ({ token: String(d.token) }))
  .handler(async ({ data }) => {
    if (!tokenOk(data.token)) return { state: "invalid" as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: doc } = await supabaseAdmin.from("documents").select("id, company_id, title, body, signer_name, status, expires_at, signed_at, viewed_at, signature_kind, companies(name)").eq("sign_token", data.token).maybeSingle();
    if (!doc || doc.status === "voided") return { state: "invalid" as const };
    const {assertOperational}=await import('@/lib/operational-controls.server');
    await assertOperational(supabaseAdmin,doc.company_id,'account');
    const base = { title: doc.title, body: doc.body, signerName: doc.signer_name, company: (doc.companies as { name: string } | null)?.name ?? "" };
    if (doc.status === "signed") return { state: "signed" as const, ...base, signedAt: doc.signed_at };
    if (doc.expires_at && new Date(doc.expires_at) < new Date()) {
      await supabaseAdmin.from("documents").update({ status: "expired" }).eq("id", doc.id);
      return { state: "expired" as const, ...base };
    }
    if (!doc.viewed_at) {
      await supabaseAdmin.from("documents").update({ viewed_at: new Date().toISOString(), status: "viewed" }).eq("id", doc.id);
      await supabaseAdmin.from("document_events").insert({ document_id: doc.id, company_id: doc.company_id, event: "viewed", detail: "Signer opened the link", actor: "signer" });
    }
    return { state: "open" as const, ...base };
  });

export const signDocument = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string; name: string; kind: "drawn" | "typed"; signature: string; agree: boolean }) => ({
    token: String(d.token), name: String(d.name).trim().slice(0, 120), kind: d.kind === "drawn" ? "drawn" as const : "typed" as const,
    signature: String(d.signature).slice(0, 400000), agree: d.agree === true,
  }))
  .handler(async ({ data }) => {
    if (!tokenOk(data.token)) throw new Error("Invalid link");
    if (!data.agree) throw new Error("Please agree to sign electronically");
    if (data.name.length < 2) throw new Error("Enter your full name");
    if (data.kind === "drawn" && !data.signature.startsWith("data:image/png;base64,")) throw new Error("Please draw your signature");
    if (data.kind === "typed" && data.signature.trim().length < 2) throw new Error("Please type your signature");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: doc } = await supabaseAdmin.from("documents").select("id, company_id, status, expires_at").eq("sign_token", data.token).maybeSingle();
    if (!doc || doc.status === "voided") throw new Error("Invalid link");
    const {assertOperational}=await import('@/lib/operational-controls.server');
    await assertOperational(supabaseAdmin,doc.company_id,'account');
    if (doc.status === "signed") throw new Error("Already signed");
    if (doc.expires_at && new Date(doc.expires_at) < new Date()) throw new Error("This link has expired");
    const req = getRequest();
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ua = (req.headers.get("user-agent") || "").slice(0, 160);
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin.from("documents").update({ status: "signed", signed_at: now, signature_kind: data.kind, signature_data: data.signature, signer_ip: ip, signer_name: data.name, updated_at: now }).eq("id", doc.id).neq("status", "signed");
    if (error) throw new Error("Could not save signature");
    await supabaseAdmin.from("document_events").insert({ document_id: doc.id, company_id: doc.company_id, event: "signed", detail: `${data.kind} signature by ${data.name} · IP ${ip} · ${ua}`, actor: "signer" });
    return { ok: true, signedAt: now };
  });
