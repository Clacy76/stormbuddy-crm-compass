import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { FileText, Library, Loader2, Pencil, Sparkles, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { demoPageMeta } from "@/lib/page-meta";
import { draftTemplate } from "@/lib/templates.functions";
import { extractTemplateText } from "@/lib/template-extract";

export const Route = createFileRoute("/_authenticated/dashboard/templates")({
  head: () => demoPageMeta("Templates", "Owner library of contracts, certificates of completion and other document templates."),
  component: TemplatesPage,
});

export const TEMPLATE_TYPES = [
  ["contract", "Contract"], ["certificate", "Certificate of completion"], ["authorization", "Authorization"],
  ["change_order", "Change order"], ["warranty", "Warranty"], ["other", "Other"],
] as const;
const typeLabel = (t: string) => TEMPLATE_TYPES.find(([k]) => k === t)?.[1] ?? t;

type Tpl = { id: string; name: string; doc_type: string; body: string; source: string; file_path: string | null; file_name: string | null; updated_at: string };
type Draft = { id?: string; name: string; doc_type: string; body: string; source: string; file_path: string | null; file_name: string | null };
const blank: Draft = { name: "", doc_type: "contract", body: "", source: "pasted", file_path: null, file_name: null };

function TemplatesPage() {
  const { active } = useCompany();
  const companyId = active.companyId;
  const isOwner = active.role === "owner";
  const draftFn = useServerFn(draftTemplate);
  const [list, setList] = useState<Tpl[]>([]);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [gen, setGen] = useState<{ kind: string; details: string; state: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("company_templates").select("id,name,doc_type,body,source,file_path,file_name,updated_at").eq("company_id", companyId).order("updated_at", { ascending: false });
    setList((data ?? []) as Tpl[]);
  }, [companyId]);
  useEffect(() => { void load(); }, [load]);

  if (!isOwner) return <div className="p-6"><div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Templates are managed by the company owner. Your saved templates show up when you create a document in <Link to="/dashboard/agreements" className="text-primary underline">Documents & Contracts</Link>.</div></div>;

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const text = await extractTemplateText(file);
      const path = `${companyId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
      const { error } = await supabase.storage.from("templates").upload(path, file);
      if (error) throw new Error("Couldn't store the file.");
      setEdit({ ...blank, name: file.name.replace(/\.[^.]+$/, ""), body: text, source: "uploaded", file_path: path, file_name: file.name });
      if (!text) toast.message("No text could be read from that file — type or paste it below. The original file is kept.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Upload failed"); } finally { setBusy(false); }
  };

  const generate = async () => {
    if (!gen) return;
    setBusy(true);
    try {
      const r = await draftFn({ data: { companyId, kind: typeLabel(gen.kind), details: gen.details, state: gen.state } });
      setEdit({ ...blank, name: typeLabel(gen.kind), doc_type: gen.kind, body: r.body, source: "generated" });
      setGen(null);
      toast.success("Draft ready — review it before saving");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't draft"); } finally { setBusy(false); }
  };

  const save = async () => {
    if (!edit || !edit.name.trim() || !edit.body.trim()) { toast.error("Add a name and the template text"); return; }
    const row = { name: edit.name.trim(), doc_type: edit.doc_type, body: edit.body, source: edit.source, file_path: edit.file_path, file_name: edit.file_name, updated_at: new Date().toISOString() };
    const { error } = edit.id ? await supabase.from("company_templates").update(row).eq("id", edit.id) : await supabase.from("company_templates").insert({ ...row, company_id: companyId });
    if (error) { toast.error("Only the owner can save templates"); return; }
    toast.success("Template saved"); setEdit(null); await load();
  };

  const remove = async (t: Tpl) => {
    if (!confirm(`Delete "${t.name}"?`)) return;
    const { error } = await supabase.from("company_templates").delete().eq("id", t.id);
    if (error) { toast.error("Couldn't delete"); return; }
    if (t.file_path) await supabase.storage.from("templates").remove([t.file_path]);
    await load();
  };

  const openFile = async (p: string) => {
    const { data } = await supabase.storage.from("templates").createSignedUrl(p, 300);
    if (data) window.open(data.signedUrl, "_blank");
  };

  const card = "group relative overflow-hidden rounded-xl border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md";

  return (
    <div className="space-y-6 p-6">
      <div><h1 className="flex items-center gap-2 text-2xl font-bold"><Library className="h-6 w-6 text-primary" />Templates</h1>
        <p className="text-sm text-muted-foreground">Your contracts, certificates of completion and other forms. Saved templates appear in Documents & Contracts for your team to use.</p></div>

      <div className="grid gap-4 md:grid-cols-3">
        <label className={`${card} cursor-pointer`}>
          <input type="file" accept=".docx,.pdf,.txt,.md" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
          <span className="mb-3 grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary"><Upload className="h-5 w-5" /></span>
          <p className="font-semibold">Upload a template</p><p className="text-sm text-muted-foreground">Word, PDF or text. We keep your file and pull out the wording.</p>
        </label>
        <button className={`${card} text-left`} onClick={() => setEdit({ ...blank })}>
          <span className="mb-3 grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary"><Pencil className="h-5 w-5" /></span>
          <p className="font-semibold">Paste or type one</p><p className="text-sm text-muted-foreground">Already have the wording? Paste it in.</p>
        </button>
        <button className={`${card} border-primary/30 bg-primary/5 text-left`} onClick={() => setGen({ kind: "certificate", details: "", state: "" })}>
          <span className="mb-3 grid h-10 w-10 place-items-center rounded-lg bg-primary text-primary-foreground"><Sparkles className="h-5 w-5" /></span>
          <p className="font-semibold">Need a template? Generate one</p><p className="text-sm text-muted-foreground">Pick the type, tell us what to include, and get a draft to edit.</p>
        </button>
      </div>
      {busy && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Working…</p>}

      {gen && <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-primary" />Generate a template</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-muted-foreground">Type<select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground" value={gen.kind} onChange={(e) => setGen({ ...gen, kind: e.target.value })}>{TEMPLATE_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="text-xs text-muted-foreground">State (optional)<input className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground" value={gen.state} onChange={(e) => setGen({ ...gen, state: e.target.value })} placeholder="e.g. Texas" /></label>
        </div>
        <label className="block text-xs text-muted-foreground">What should it include?<textarea className="mt-1 h-24 w-full rounded-md border bg-background p-2 text-sm text-foreground" value={gen.details} onChange={(e) => setGen({ ...gen, details: e.target.value })} placeholder="e.g. 10-year workmanship warranty, final walkthrough done, customer confirms site cleaned" /></label>
        <p className="text-xs text-muted-foreground">This is a starting draft, not legal advice — have your attorney review contracts before use.</p>
        <div className="flex gap-2"><button disabled={busy} onClick={generate} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Generate draft</button><button onClick={() => setGen(null)} className="rounded-md border px-4 py-2 text-sm">Cancel</button></div>
      </section>}

      {edit && <section className="space-y-3 rounded-xl border-2 border-primary/30 bg-card p-5">
        <h2 className="font-semibold">{edit.id ? "Edit template" : "New template"}{edit.source === "generated" && <span className="ml-2 rounded bg-primary/10 px-2 py-0.5 text-xs text-primary">AI draft — review before saving</span>}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-muted-foreground">Name<input className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <label className="text-xs text-muted-foreground">Type<select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground" value={edit.doc_type} onChange={(e) => setEdit({ ...edit, doc_type: e.target.value })}>{TEMPLATE_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        </div>
        {edit.file_name && <p className="text-xs text-muted-foreground">Original file: {edit.file_name}</p>}
        <label className="block text-xs text-muted-foreground">Template text — use {"{{customer}}"}, {"{{address}}"}, {"{{price}}"}, {"{{company}}"} and {"{{date}}"} where details get filled in
          <textarea className="mt-1 h-80 w-full rounded-md border bg-background p-3 font-mono text-xs text-foreground" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></label>
        <div className="flex gap-2"><button onClick={save} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Save template</button><button onClick={() => setEdit(null)} className="rounded-md border px-4 py-2 text-sm">Cancel</button></div>
      </section>}

      <section className="rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b bg-primary/5 px-5 py-3"><h2 className="font-semibold">Your templates</h2><span className="text-xs text-muted-foreground">{list.length} saved</span></div>
        {list.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No templates yet. Upload one you already use, or generate one above.</p> :
          <ul className="divide-y">{list.map((t) => <li key={t.id} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/40">
            <FileText className="h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{t.name}</p><p className="text-xs text-muted-foreground">{typeLabel(t.doc_type)} · {t.source === "generated" ? "Generated" : t.source === "uploaded" ? "Uploaded" : "Typed"} · updated {new Date(t.updated_at).toLocaleDateString()}</p></div>
            {t.file_path && <button onClick={() => openFile(t.file_path!)} className="text-xs text-primary underline">Original file</button>}
            <button onClick={() => setEdit({ id: t.id, name: t.name, doc_type: t.doc_type, body: t.body, source: t.source, file_path: t.file_path, file_name: t.file_name })} className="rounded p-1.5 hover:bg-muted" aria-label="Edit"><Pencil className="h-4 w-4" /></button>
            <button onClick={() => remove(t)} className="rounded p-1.5 text-destructive hover:bg-destructive/10" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
          </li>)}</ul>}
      </section>
    </div>
  );
}
