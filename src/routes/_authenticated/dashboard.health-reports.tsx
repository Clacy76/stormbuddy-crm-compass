import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { jsPDF } from "jspdf";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { useCrm } from "@/components/app/CrmContext";
import { Panel } from "@/components/app/P2";

export const Route = createFileRoute("/_authenticated/dashboard/health-reports")({
  validateSearch: (s: Record<string, unknown>) => ({ lead: typeof s["lead"] === "string" ? (s["lead"] as string) : undefined }),
  head: () => ({ meta: [
    { title: "Property Health Reports · StormBuddy" },
    { name: "description", content: "Create customer-ready property health reports with photos, roof condition and recommended work." },
    { property: "og:title", content: "Property Health Reports · StormBuddy" },
    { property: "og:description", content: "Visual roof inspection reports linked to your leads and jobs." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: HealthReports,
});

const CONDITIONS = ["Good", "Fair", "Poor", "Needs replacement"] as const;
const DAMAGE = ["Hail impacts", "Wind-lifted shingles", "Missing shingles", "Granule loss", "Damaged flashing", "Gutter damage", "Soft spots / decking", "Leaks / interior staining"];

export interface HealthReport {
  id: string; leadId: string; customer: string; address: string; date: string; inspector: string;
  condition: (typeof CONDITIONS)[number]; damage: string[]; notes: string; measurements: string; recommended: string; photos: string[];
}

/** Shrinks a photo so reports stay small enough to save and print. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = img.width * scale; c.height = img.height * scale;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.7)); URL.revokeObjectURL(img.src);
    };
    img.onerror = reject; img.src = URL.createObjectURL(file);
  });
}

export function reportPdf(r: HealthReport, company: string, mode: "save" | "print" = "save") {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth(); let y = 50;
  const line = (label: string, text: string) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text(label, 50, y); y += 14;
    doc.setFont("helvetica", "normal"); const lines = doc.splitTextToSize(text || "—", W - 100) as string[];
    doc.text(lines, 50, y); y += lines.length * 13 + 8;
    if (y > 700) { doc.addPage(); y = 50; }
  };
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text("Property Health Report", 50, y); y += 18;
  doc.setFontSize(10); doc.setFont("helvetica", "normal"); doc.text(company, 50, y); y += 24;
  line("Customer", r.customer); line("Property", r.address); line("Inspection date", r.date); line("Inspector", r.inspector);
  line("Overall roof condition", r.condition); line("Visible damage", r.damage.join(", ") || "None observed");
  line("Inspection notes", r.notes); line("Measurements", r.measurements); line("Recommended work", r.recommended);
  for (const p of r.photos) {
    if (y > 480) { doc.addPage(); y = 50; }
    const props = doc.getImageProperties(p); const w = 300; const h = (props.height / props.width) * w;
    doc.addImage(p, "JPEG", 50, y, w, h); y += h + 12;
  }
  if (y > 680) { doc.addPage(); y = 50; }
  doc.setFontSize(8); doc.setTextColor(110);
  doc.text(doc.splitTextToSize("This report reflects a visual inspection only. It is not a certified engineering assessment, insurance determination or guarantee of roof condition.", W - 100) as string[], 50, Math.max(y + 10, 720));
  if (mode === "print") {
    const url = URL.createObjectURL(doc.output("blob"));
    const frame = document.createElement("iframe");
    frame.style.position = "fixed"; frame.style.width = "0"; frame.style.height = "0"; frame.style.border = "0";
    frame.src = url; document.body.appendChild(frame);
    frame.onload = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000); };
    return;
  }
  doc.save(`health-report-${r.address.replace(/[^a-z0-9]+/gi, "-")}.pdf`);
}

function HealthReports() {
  const { active, userId, displayName } = useCompany();
  const { leads } = useCrm();
  const perms = usePerms();
  const search = Route.useSearch();
  const [list, setList] = useState<HealthReport[]>([]);
  const blank = (leadId = ""): HealthReport => {
    const l = leads.find((x) => x.id === leadId);
    return { id: `HR-${Date.now()}`, leadId, customer: l?.name ?? "", address: l?.address ?? "", date: new Date().toISOString().slice(0, 10), inspector: displayName, condition: "Fair", damage: [], notes: "", measurements: "", recommended: "", photos: [] };
  };
  const [draft, setDraft] = useState<HealthReport | null>(null);
  const load = async () => {
    const { data } = await supabase.from("crm_records").select("data").eq("company_id", active.companyId).eq("kind", "health_reports").order("created_at", { ascending: false });
    setList((data ?? []).map((r) => r.data as unknown as HealthReport));
  };
  useEffect(() => { void load(); }, [active.companyId]);
  useEffect(() => { if (search.lead && leads.length && !draft) setDraft(blank(search.lead)); }, [search.lead, leads.length]);
  const canCreate = perms("health_reports", "create") !== "none";

  const save = async () => {
    if (!draft) return;
    if (!draft.address.trim()) { toast.error("Add the property address"); return; }
    const exists = list.some((r) => r.id === draft.id);
    const q = exists
      ? supabase.from("crm_records").update({ data: draft as unknown as Json, updated_at: new Date().toISOString() }).eq("company_id", active.companyId).eq("kind", "health_reports").eq("rec_id", draft.id).select("rec_id")
      : supabase.from("crm_records").insert({ company_id: active.companyId, kind: "health_reports", rec_id: draft.id, data: draft as unknown as Json, owner_id: userId }).select("rec_id");
    const { error, data } = await q;
    if (error || !data?.length) { toast.error("Couldn't save — your role may not allow it."); return; }
    toast.success("Report saved"); setDraft(null); void load();
  };
  const set = (p: Partial<HealthReport>) => setDraft((d) => (d ? { ...d, ...p } : d));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Property Health Reports</h2>
          <p className="mt-1 text-sm text-muted-foreground">Visual inspection reports linked to your leads. Not a certified engineering assessment.</p>
        </div>
        {canCreate && !draft && <Button onClick={() => setDraft(blank(search.lead))}>New report</Button>}
      </div>

      {draft && <Panel title="Inspection" action={<Button variant="ghost" size="sm" onClick={() => setDraft(null)}>Cancel</Button>}>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm">Lead
            <select className="mt-1 w-full rounded-md border border-input bg-background px-2 py-2 text-sm" value={draft.leadId} onChange={(e) => { const l = leads.find((x) => x.id === e.target.value); set({ leadId: e.target.value, customer: l?.name ?? draft.customer, address: l?.address ?? draft.address }); }}>
              <option value="">Not linked</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.address}</option>)}
            </select>
          </label>
          <label className="text-sm">Inspection date<Input type="date" className="mt-1" value={draft.date} onChange={(e) => set({ date: e.target.value })} /></label>
          <label className="text-sm">Customer<Input className="mt-1" value={draft.customer} onChange={(e) => set({ customer: e.target.value })} /></label>
          <label className="text-sm">Property address<Input className="mt-1" value={draft.address} onChange={(e) => set({ address: e.target.value })} /></label>
          <label className="text-sm">Inspector<Input className="mt-1" value={draft.inspector} onChange={(e) => set({ inspector: e.target.value })} /></label>
          <label className="text-sm">Roof condition
            <select className="mt-1 w-full rounded-md border border-input bg-background px-2 py-2 text-sm" value={draft.condition} onChange={(e) => set({ condition: e.target.value as HealthReport["condition"] })}>{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
        </div>
        <p className="mt-3 text-sm font-medium">Visible damage</p>
        <div className="mt-1 flex flex-wrap gap-2">{DAMAGE.map((d) => { const on = draft.damage.includes(d); return <button key={d} type="button" onClick={() => set({ damage: on ? draft.damage.filter((x) => x !== d) : [...draft.damage, d] })} className={`rounded-full border px-3 py-1 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{d}</button>; })}</div>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <label className="text-sm">Inspection notes<Textarea className="mt-1" rows={4} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
          <label className="text-sm">Measurements<Textarea className="mt-1" rows={4} placeholder="e.g. 32 squares, 6/12 pitch (from Buddy Scope)" value={draft.measurements} onChange={(e) => set({ measurements: e.target.value })} /></label>
          <label className="text-sm">Recommended work<Textarea className="mt-1" rows={4} value={draft.recommended} onChange={(e) => set({ recommended: e.target.value })} /></label>
        </div>
        <label className="mt-3 block text-sm">Property photos
          <Input type="file" accept="image/*" multiple className="mt-1" onChange={async (e) => { const files = Array.from(e.target.files ?? []); const shots = await Promise.all(files.map(shrink)); set({ photos: [...draft.photos, ...shots].slice(0, 8) }); }} />
        </label>
        {draft.photos.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{draft.photos.map((p, i) => <button key={i} type="button" title="Remove photo" onClick={() => set({ photos: draft.photos.filter((_, j) => j !== i) })}><img src={p} alt={`Inspection photo ${i + 1}`} className="h-20 w-28 rounded object-cover" /></button>)}</div>}
        <div className="mt-4 flex gap-2"><Button onClick={save}>Save report</Button><Button variant="outline" onClick={() => reportPdf(draft, active.name)}>Preview PDF</Button></div>
      </Panel>}

      <Panel title={`Saved reports (${list.length})`}>
        {list.length === 0 ? <p className="text-sm text-muted-foreground">No reports yet.</p> :
          <ul className="divide-y divide-border">{list.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div><p className="font-semibold">{r.address}</p><p className="text-xs text-muted-foreground">{r.customer} · {r.date} · {r.condition} · {r.photos.length} photo(s)</p></div>
            <div className="flex gap-2">
              {perms("health_reports", "export") !== "none" && <><Button size="sm" variant="outline" onClick={() => reportPdf(r, active.name, "print")}>Print</Button><Button size="sm" variant="outline" onClick={() => reportPdf(r, active.name)}>Download PDF</Button></>}
              {perms("health_reports", "edit") !== "none" && <Button size="sm" variant="ghost" onClick={() => setDraft(r)}>Edit</Button>}
              {r.leadId && <Button size="sm" variant="ghost" asChild><Link to="/dashboard/proposals">Proposal</Link></Button>}
            </div>
          </li>)}</ul>}
      </Panel>
    </div>
  );
}
