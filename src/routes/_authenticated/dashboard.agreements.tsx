import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { jsPDF } from "jspdf";
import { Copy, Download, FileSignature, Plus, Send, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { demoPageMeta } from "@/lib/page-meta";
import { sendForSignature } from "@/lib/documents.functions";
import { DOC_TEMPLATES, fillTemplate, docStatusLabel } from "@/lib/documents";
import { BusinessDocumentEmail } from "@/components/app/BusinessDocumentEmail";

export const Route = createFileRoute("/_authenticated/dashboard/agreements")({
  head: () => demoPageMeta("Documents & Contracts", "Build contracts from templates, send signing links and track signatures."),
  component: DocumentCenter,
});

type Doc = { id: string; title: string; doc_type: string; body: string; signer_name: string; signer_email: string; status: string; expires_at: string | null; sent_at: string | null; signed_at: string | null; signature_kind: string | null; signature_data: string | null; signer_ip: string | null; created_at: string; sign_token: string | null };
type Ev = { id: string; event: string; detail: string; created_at: string };

function DocumentCenter() {
  const { active } = useCompany();
  const companyId = active.companyId;
  const send = useServerFn(sendForSignature);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [sel, setSel] = useState<Doc | null>(null);
  const [events, setEvents] = useState<Ev[]>([]);
  const [form, setForm] = useState<{ templateId: string; title: string; signer_name: string; signer_email: string; address: string; price: string; body: string }>({ templateId: DOC_TEMPLATES[0].id, title: DOC_TEMPLATES[0].name, signer_name: "", signer_email: "", address: "", price: "", body: "" });
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("documents").select("*").eq("company_id", companyId).order("created_at", { ascending: false });
    setDocs((data ?? []) as Doc[]);
  }, [companyId]);
  useEffect(() => { void load(); }, [load]);
  const [custom, setCustom] = useState<{ id: string; type: string; name: string; body: string }[]>([]);
  useEffect(() => { supabase.from("company_templates").select("id,name,doc_type,body").eq("company_id", companyId).order("name").then(({ data }) => setCustom((data ?? []).map((t) => ({ id: t.id, type: t.doc_type, name: t.name, body: t.body })))); }, [companyId]);
  useEffect(() => { if (!sel) return; supabase.from("document_events").select("id,event,detail,created_at").eq("document_id", sel.id).order("created_at").then(({ data }) => setEvents((data ?? []) as Ev[])); }, [sel]);

  const all: { id: string; type: string; name: string; body: string }[] = [...custom, ...DOC_TEMPLATES];
  const tpl = all.find((t) => t.id === form.templateId) ?? DOC_TEMPLATES[0];
  const preview = form.body || fillTemplate(tpl.body, { date: new Date().toLocaleDateString(), company: active.name, customer: form.signer_name, address: form.address, price: form.price });

  const create = async () => {
    if (!form.title.trim()) { toast.error("Add a title"); return; }
    const { data, error } = await supabase.from("documents").insert({ company_id: companyId, title: form.title, doc_type: tpl.type, body: preview, signer_name: form.signer_name, signer_email: form.signer_email.trim() }).select().single();
    if (error || !data) { toast.error("You don't have permission to create documents"); return; }
    await supabase.from("document_events").insert({ document_id: data.id, company_id: companyId, event: "created", detail: `From template “${tpl.name}”` });
    toast.success("Document created");
    setForm({ ...form, signer_name: "", signer_email: "", address: "", price: "", body: "" });
    await load(); setSel(data as Doc);
  };

  const doSend = async (d: Doc) => {
    setBusy(true);
    try {
      const r = await send({ data: { documentId: d.id, days, origin: window.location.origin } });
      await navigator.clipboard?.writeText(r.link).catch(() => {});
      toast.success(`${r.emailNote}. Link copied.`);
      await load(); const { data } = await supabase.from("documents").select("*").eq("id", d.id).single(); setSel(data as Doc);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not send"); } finally { setBusy(false); }
  };

  const voidDoc = async (d: Doc) => {
    const { error } = await supabase.from("documents").update({ status: "voided", sign_token: null }).eq("id", d.id);
    if (error) { toast.error("Could not void"); return; }
    await supabase.from("document_events").insert({ document_id: d.id, company_id: companyId, event: "voided", detail: "Signing link cancelled" });
    await load(); setSel({ ...d, status: "voided", sign_token: null });
  };

  const pdf = (d: Doc) => {
    const p = new jsPDF(); let y = 18;
    p.setFontSize(16); p.text(d.title, 14, y); y += 8; p.setFontSize(10);
    for (const line of p.splitTextToSize(d.body, 180) as string[]) { if (y > 270) { p.addPage(); y = 18; } p.text(line, 14, y); y += 5; }
    y += 8; if (y > 230) { p.addPage(); y = 18; }
    p.setFontSize(11); p.text("Signature", 14, y); y += 4;
    if (d.signature_kind === "drawn" && d.signature_data) { p.addImage(d.signature_data, "PNG", 14, y, 80, 24); y += 28; }
    else if (d.signature_data) { p.setFont("times", "italic"); p.setFontSize(20); p.text(d.signature_data, 14, y + 10); p.setFont("helvetica", "normal"); y += 16; }
    p.setFontSize(9); p.text(`Signed by ${d.signer_name} on ${d.signed_at ? new Date(d.signed_at).toLocaleString() : "—"} · IP ${d.signer_ip ?? "—"}`, 14, y + 4);
    y += 12; p.text("Audit trail", 14, y); y += 5;
    for (const e of events) { p.text(`${new Date(e.created_at).toLocaleString()} · ${e.event} · ${e.detail}`.slice(0, 120), 14, y); y += 5; }
    p.save(`${d.title.replace(/[^\w]+/g, "-")}.pdf`);
  };

  const counts = { waiting: docs.filter((d) => ["sent", "viewed"].includes(d.status)).length, signed: docs.filter((d) => d.status === "signed").length, drafts: docs.filter((d) => d.status === "draft").length, expired: docs.filter((d) => d.status === "expired").length };

  return (
    <div className="space-y-6 p-6">
      <div><h1 className="text-2xl font-bold">Documents & Contracts</h1><p className="text-sm text-muted-foreground">Build from a template, send a signing link by email, and track every step.</p></div>
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Awaiting signature", counts.waiting], ["Signed", counts.signed], ["Drafts", counts.drafts], ["Expired", counts.expired]].map(([l, v]) => <div key={l} className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="text-2xl font-bold">{v}</p></div>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="flex items-center gap-2 font-semibold"><Plus className="h-4 w-4" />New document</h2>
          <select className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={form.templateId} onChange={(e) => { const t = all.find((x) => x.id === e.target.value)!; setForm({ ...form, templateId: t.id, title: t.name, body: "" }); }}>
            {custom.length > 0 && <optgroup label="Your templates">{custom.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
            <optgroup label="Built-in">{DOC_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>
          </select>
          <div className="grid gap-2 sm:grid-cols-2">
            <In label="Title" v={form.title} on={(v) => setForm({ ...form, title: v })} />
            <In label="Customer name" v={form.signer_name} on={(v) => setForm({ ...form, signer_name: v, body: "" })} />
            <In label="Customer email" v={form.signer_email} on={(v) => setForm({ ...form, signer_email: v })} />
            <In label="Property address" v={form.address} on={(v) => setForm({ ...form, address: v, body: "" })} />
            <In label="Contract price" v={form.price} on={(v) => setForm({ ...form, price: v, body: "" })} />
          </div>
          <label className="block text-xs text-muted-foreground">Document text (edit freely)
            <textarea className="mt-1 h-56 w-full rounded-md border bg-background p-2 font-mono text-xs text-foreground" value={preview} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
          <button onClick={create} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Save draft</button>
        </section>
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 font-semibold">All documents</h2>
          {docs.length === 0 && <p className="text-sm text-muted-foreground">No documents yet.</p>}
          <ul className="divide-y">
            {docs.map((d) => <li key={d.id}><button onClick={() => setSel(d)} className={`flex w-full items-center justify-between px-2 py-2 text-left text-sm hover:bg-muted ${sel?.id === d.id ? "bg-muted" : ""}`}>
              <span><b>{d.title}</b><br /><span className="text-xs text-muted-foreground">{d.signer_name || "No signer"} · {new Date(d.created_at).toLocaleDateString()}</span></span>
              <span className="rounded-full border px-2 py-0.5 text-xs">{docStatusLabel(d.status)}</span></button></li>)}
          </ul>
        </section>
      </div>
      {sel && <section className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold"><FileSignature className="h-4 w-4" />{sel.title} · {docStatusLabel(sel.status)}</h2>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <BusinessDocumentEmail companyId={companyId} kind="document" id={sel.id} recipient={sel.signer_email} />
            {sel.status !== "signed" && sel.status !== "voided" && <>
              <label className="text-xs">Link valid <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded border bg-background px-1">{[3, 7, 14, 30].map((n) => <option key={n} value={n}>{n} days</option>)}</select></label>
              <button disabled={busy} onClick={() => doSend(sel)} className="flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-primary-foreground"><Send className="h-4 w-4" />{sel.sent_at ? "Resend" : "Send for signature"}</button>
              {sel.sign_token && <button onClick={() => { void navigator.clipboard.writeText(`${window.location.origin}/sign/${sel.sign_token}`); toast.success("Link copied"); }} className="flex items-center gap-1 rounded-md border px-3 py-1.5"><Copy className="h-4 w-4" />Copy link</button>}
              {sel.sent_at && <button onClick={() => voidDoc(sel)} className="flex items-center gap-1 rounded-md border px-3 py-1.5"><XCircle className="h-4 w-4" />Void</button>}
            </>}
            {sel.status === "signed" && <button onClick={() => pdf(sel)} className="flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-primary-foreground"><Download className="h-4 w-4" />Signed PDF</button>}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">To: {sel.signer_email || "—"} {sel.expires_at && `· link expires ${new Date(sel.expires_at).toLocaleString()}`}</p>
        <h3 className="text-sm font-semibold">Audit trail</h3>
        <ul className="space-y-1 text-xs">{events.map((e) => <li key={e.id}><span className="text-muted-foreground">{new Date(e.created_at).toLocaleString()}</span> · <b>{e.event}</b> · {e.detail}</li>)}</ul>
      </section>}
    </div>
  );
}

function In({ label, v, on }: { label: string; v: string; on: (v: string) => void }) {
  return <label className="block text-xs text-muted-foreground">{label}<input className="mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-sm text-foreground" value={v} onChange={(e) => on(e.target.value)} /></label>;
}
