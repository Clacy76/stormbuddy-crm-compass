import { useEffect, useState } from "react";
import { Download, FileUp, Search } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";

export const FILE_CATEGORIES = ["Contracts", "Insurance", "Permits", "Invoices", "Warranty", "Other"];
export interface LibraryItem { key: string; title: string; category: string; source: string; date: string; status?: string; href?: string; to?: string; search?: Record<string, unknown> }

/** One searchable library for a job: uploaded files plus links to records stored elsewhere (no copies). */
export function JobFiles({ companyId, leadId, canEdit, linked }: { companyId: string; leadId: string; canEdit: boolean; linked: LibraryItem[] }) {
  const [files, setFiles] = useState<LibraryItem[]>([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [upCat, setUpCat] = useState("Contracts");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data } = await supabase.from("lead_photos").select("id,path,name,folder,created_at").eq("company_id", companyId).eq("lead_rec_id", leadId).in("folder", FILE_CATEGORIES);
    setFiles((data ?? []).map((f) => ({ key: f.id, title: f.name || "File", category: f.folder, source: "Uploaded", date: f.created_at, href: f.path })));
  };
  useEffect(() => { void load(); }, [companyId, leadId]);

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    for (const file of Array.from(list)) {
      const path = `${companyId}/lead-${leadId}/files/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("field-photos").upload(path, file, { contentType: file.type || "application/octet-stream" });
      if (error) { toast.error(`Couldn't upload ${file.name}`); continue; }
      await supabase.from("lead_photos").insert({ company_id: companyId, lead_rec_id: leadId, path, folder: upCat, name: file.name });
    }
    setBusy(false); toast.success("Uploaded"); void load();
  };
  const open = async (path: string) => {
    const { data } = await supabase.storage.from("field-photos").createSignedUrl(path, 600);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  };

  const all = [...files, ...linked].filter((i) => (cat === "All" || i.category === cat) && `${i.title} ${i.source}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.date.localeCompare(a.date));
  const cats = ["All", ...Array.from(new Set([...FILE_CATEGORIES, ...linked.map((l) => l.category)]))];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search documents" className="pl-8" placeholder="Search documents…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select aria-label="Filter category" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</select>
        {canEdit && <>
          <select aria-label="Upload category" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={upCat} onChange={(e) => setUpCat(e.target.value)}>{FILE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          <label className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground ${busy ? "opacity-60" : ""}`}><FileUp className="h-4 w-4" />{busy ? "Uploading…" : "Upload file"}<input type="file" multiple className="sr-only" disabled={busy} onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} /></label>
        </>}
      </div>
      {all.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No documents yet.</p> : (
        <ul className="mt-3 divide-y divide-border rounded-md border border-border">
          {all.map((i) => (
            <li key={i.key} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <div className="min-w-0"><p className="truncate font-medium">{i.title}</p><p className="text-xs text-muted-foreground">{i.category} · {i.source} · {new Date(i.date).toLocaleDateString()}{i.status ? ` · ${i.status}` : ""}</p></div>
              {i.source === "Uploaded" && i.href ? <button aria-label={`Download ${i.title}`} onClick={() => open(i.href!)}><Download className="h-4 w-4" /></button> : i.to ? <Link className="text-xs text-primary underline" to={i.to as "/dashboard"} search={i.search as never}>Open</Link> : i.href ? <a className="text-xs text-primary underline" href={i.href}>Open</a> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
