import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, Building2, Camera, CheckCircle2, Circle, Layers, Plus, Printer, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { useCompany } from "@/lib/company";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ROOF_SYSTEMS, computeTakeoff, defaultAssumptions, proposalTotals, validateSection,
  type Assumptions, type ProposalLine, type RoofSystem,
} from "@/lib/commercial-takeoff";

type Section = Tables<"commercial_sections">;
type Building = Tables<"commercial_buildings">;
type Proposal = Tables<"commercial_proposals">;
interface TakeoffState { assumptions?: Partial<Assumptions>; overrides?: Record<string, number> }
interface Warranty { manufacturer?: string; type?: string; term_years?: string; expires?: string; notes?: string }

export const Route = createFileRoute("/_authenticated/dashboard/commercial_/$propertyId")({
  head: () => ({ meta: [
    { title: "Commercial Property — StormBuddy" },
    { name: "description", content: "Buildings, roof sections, takeoff quantities and draft proposal for a commercial property." },
    { property: "og:title", content: "Commercial Property — StormBuddy" },
    { property: "og:description", content: "Buildings, roof sections, takeoff quantities and draft proposal for a commercial property." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PropertyPage,
});

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const assumptionsFor = (s: Section): Assumptions => ({ ...defaultAssumptions(s.roof_system as RoofSystem), ...((s.takeoff as TakeoffState)?.assumptions ?? {}) });
const takeoffFor = (s: Section) => computeTakeoff(
  { roof_system: s.roof_system as RoofSystem, area_sqft: Number(s.area_sqft), perimeter_lf: Number(s.perimeter_lf), penetrations: s.penetrations, drains: s.drains, cover_board: s.cover_board },
  assumptionsFor(s), (s.takeoff as TakeoffState)?.overrides ?? {},
);

function PropertyPage() {
  const { propertyId } = Route.useParams();
  const { active, userId } = useCompany();
  const qc = useQueryClient();
  const key = ["commercial-property", propertyId];
  const q = useQuery({ queryKey: key, queryFn: async () => {
    const [p, b, s, pr] = await Promise.all([
      supabase.from("commercial_properties").select("*").eq("id", propertyId).maybeSingle(),
      supabase.from("commercial_buildings").select("*").eq("property_id", propertyId).order("sort").order("created_at"),
      supabase.from("commercial_sections").select("*").eq("property_id", propertyId).order("created_at"),
      supabase.from("commercial_proposals").select("*").eq("property_id", propertyId).order("created_at", { ascending: false }).limit(1),
    ]);
    const err = p.error ?? b.error ?? s.error ?? pr.error;
    if (err) throw err;
    return { property: p.data, buildings: b.data ?? [], sections: s.data ?? [], proposal: pr.data?.[0] ?? null };
  } });
  const reload = () => qc.invalidateQueries({ queryKey: key });
  const [selected, setSelected] = useState<string | null>(null);
  const [newBuilding, setNewBuilding] = useState("");

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (q.error) return <p className="text-sm text-destructive">Could not load this property: {(q.error as Error).message}</p>;
  if (!q.data?.property) return <p className="text-sm text-muted-foreground">Property not found, or you don't have access. <Link to="/dashboard/commercial" className="underline">Back to Commercial Roofing</Link></p>;
  const { property, buildings, sections, proposal } = q.data;
  const current = sections.find((s) => s.id === selected) ?? null;
  const totalSf = sections.reduce((a, s) => a + Number(s.area_sqft), 0);

  const addBuilding = async () => {
    const name = newBuilding.trim() || `Building ${String.fromCharCode(65 + buildings.length)}`;
    const { error } = await supabase.from("commercial_buildings").insert({ company_id: active.companyId, property_id: propertyId, name, sort: buildings.length });
    if (error) { toast.error(error.message); return; }
    setNewBuilding(""); reload();
  };
  const addSection = async (b: Building) => {
    const n = sections.filter((s) => s.building_id === b.id).length + 1;
    const { data, error } = await supabase.from("commercial_sections").insert({ company_id: active.companyId, property_id: propertyId, building_id: b.id, name: `Section ${n}` }).select("id").single();
    if (error || !data) { toast.error(error?.message ?? "Could not add section."); return; }
    setSelected(data.id); reload();
  };

  const steps = [
    { done: buildings.length > 0, label: "Add a building" },
    { done: sections.length > 0, label: "Add a roof section" },
    { done: sections.some((s) => Number(s.area_sqft) > 0), label: "Enter section area & details" },
    { done: !!proposal, label: "Build the draft proposal" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/dashboard/commercial" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline"><ArrowLeft className="h-3 w-3" />Commercial Roofing</Link>
          <h1 className="font-display text-2xl font-bold text-ink">{property.name}</h1>
          <p className="text-sm text-muted-foreground">{property.address || "No address"} · {buildings.length} building(s) · {sections.length} section(s) · {totalSf.toLocaleString("en-US")} sf</p>
        </div>
      </div>

      {steps.some((s) => !s.done) && (
        <Card><CardContent className="flex flex-wrap gap-4 p-4 text-sm">
          {steps.map((s, i) => <span key={s.label} className={`inline-flex items-center gap-1 ${s.done ? "text-muted-foreground line-through" : "font-semibold text-ink"}`}>{s.done ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4" />}{i + 1}. {s.label}</span>)}
        </CardContent></Card>
      )}

      <Tabs defaultValue="sections">
        <TabsList className="flex-wrap">
          <TabsTrigger value="sections">Buildings & sections</TabsTrigger>
          <TabsTrigger value="proposal">Proposal</TabsTrigger>
          <TabsTrigger value="materials">Materials & status</TabsTrigger>
        </TabsList>

        <TabsContent value="sections" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <Card>
              <CardContent className="space-y-3 p-3">
                {buildings.map((b) => (
                  <div key={b.id}>
                    <p className="flex items-center gap-1 text-sm font-semibold text-ink"><Building2 className="h-4 w-4" />{b.name}</p>
                    <div className="mt-1 space-y-1 pl-5">
                      {sections.filter((s) => s.building_id === b.id).map((s) => (
                        <button key={s.id} onClick={() => setSelected(s.id)} className={`block w-full rounded px-2 py-1 text-left text-sm ${selected === s.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                          {s.name} <span className="opacity-70">· {s.roof_system} · {Number(s.area_sqft).toLocaleString("en-US")} sf</span>
                        </button>
                      ))}
                      <Button size="sm" variant="ghost" onClick={() => addSection(b)}><Plus className="mr-1 h-3 w-3" />Add section</Button>
                    </div>
                  </div>
                ))}
                <div className="flex gap-2 border-t border-border pt-3">
                  <Input aria-label="New building name" value={newBuilding} onChange={(e) => setNewBuilding(e.target.value)} placeholder="New building name" />
                  <Button size="sm" onClick={addBuilding}><Plus className="h-4 w-4" /></Button>
                </div>
              </CardContent>
            </Card>
            {current ? <SectionEditor key={current.id + current.updated_at} section={current} companyId={active.companyId} onSaved={reload} onDeleted={() => { setSelected(null); reload(); }} />
              : <Card><CardContent className="p-6 text-sm text-muted-foreground"><Layers className="mb-2 h-6 w-6" />Pick a roof section on the left, or add one, to enter its details and see the takeoff.</CardContent></Card>}
          </div>
        </TabsContent>

        <TabsContent value="proposal" className="mt-4">
          <ProposalPanel propertyName={property.name} address={property.address} buildings={buildings} sections={sections} proposal={proposal} companyId={active.companyId} propertyId={propertyId} userId={userId} onSaved={reload} />
        </TabsContent>

        <TabsContent value="materials" className="mt-4 space-y-4">
          <Card className="border-destructive/40">
            <CardContent className="flex gap-3 p-4 text-sm">
              <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
              <div><p className="font-semibold">QXO integration not connected — prices unverified</p>
                <p className="text-muted-foreground">You can build a draft material order and print a purchase order. Nothing is sent to QXO and no live prices or order numbers are shown until QXO access is set up and verified.</p>
                <div className="mt-2 flex flex-wrap gap-2"><Button asChild size="sm"><Link to="/dashboard/materials">Draft material order</Link></Button><Button asChild size="sm" variant="outline"><Link to="/dashboard/qxo">QXO ordering status</Link></Button></div>
              </div>
            </CardContent>
          </Card>
          <Card><CardHeader><CardTitle className="text-base">Not ready yet</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              <ul className="list-disc space-y-1 pl-5">
                <li>Change orders with e-sign approval</li><li>Progress billing (pay applications) and retainage</li><li>RFIs, daily logs and punch lists</li>
                <li>Maintenance contracts</li><li>Manufacturer warranty registration (warranty fields here are notes only)</li><li>QXO live ordering and live pricing</li>
              </ul>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1"><span className="text-xs font-medium">{label}</span>{children}</label>;
}

function SectionEditor({ section, companyId, onSaved, onDeleted }: { section: Section; companyId: string; onSaved: () => void; onDeleted: () => void }) {
  const [d, setD] = useState(section);
  const [w, setW] = useState<Warranty>((section.warranty as Warranty) ?? {});
  const [assume, setAssume] = useState<Assumptions>(assumptionsFor(section));
  const [overrides, setOverrides] = useState<Record<string, number>>((section.takeoff as TakeoffState)?.overrides ?? {});
  const [busy, setBusy] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const set = <K extends keyof Section>(k: K, v: Section[K]) => setD((x) => ({ ...x, [k]: v }));
  const num = (v: string) => (v === "" ? 0 : Number(v));

  useEffect(() => {
    if (!section.photos.length) return;
    supabase.storage.from("field-photos").createSignedUrls(section.photos, 600).then(({ data }) => {
      setUrls(Object.fromEntries((data ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path!, x.signedUrl] as [string, string])));
    });
  }, [section.photos]);

  const take = useMemo(() => computeTakeoff(
    { roof_system: d.roof_system as RoofSystem, area_sqft: Number(d.area_sqft), perimeter_lf: Number(d.perimeter_lf), penetrations: Number(d.penetrations), drains: Number(d.drains), cover_board: d.cover_board },
    assume, overrides,
  ), [d, assume, overrides]);

  const changeSystem = (v: string) => { set("roof_system", v); setAssume(defaultAssumptions(v as RoofSystem)); setOverrides({}); };

  const save = async () => {
    const errs = validateSection({ name: d.name, area_sqft: Number(d.area_sqft), perimeter_lf: Number(d.perimeter_lf), penetrations: Number(d.penetrations), drains: Number(d.drains) });
    if (errs.length) { toast.error(errs[0]!); return; }
    setBusy(true);
    const { error } = await supabase.from("commercial_sections").update({
      name: d.name.trim(), roof_system: d.roof_system, area_sqft: Number(d.area_sqft), slope: d.slope, deck: d.deck, insulation: d.insulation,
      cover_board: d.cover_board, perimeter_lf: Number(d.perimeter_lf), penetrations: Number(d.penetrations), drains: Number(d.drains),
      condition: d.condition, notes: d.notes, warranty: w as NonNullable<Json>, takeoff: { assumptions: assume, overrides } as unknown as NonNullable<Json>,
    }).eq("id", section.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Section saved"); onSaved();
  };
  const remove = async () => {
    if (!confirm(`Delete ${section.name}? This can't be undone.`)) return;
    const { error } = await supabase.from("commercial_sections").delete().eq("id", section.id);
    if (error) { toast.error(error.message.includes("policy") ? "Only owners and office managers can delete sections." : error.message); return; }
    onDeleted();
  };
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const paths: string[] = [];
    for (const f of Array.from(files)) {
      const path = `${companyId}/commercial/${section.property_id}/${section.id}/${Date.now()}-${f.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("field-photos").upload(path, f, { contentType: f.type });
      if (error) { toast.error(error.message); continue; }
      paths.push(path);
    }
    if (!paths.length) return;
    const { error } = await supabase.from("commercial_sections").update({ photos: [...section.photos, ...paths] }).eq("id", section.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`${paths.length} file(s) attached`); onSaved();
  };

  const A = (k: keyof Assumptions, label: string, unit: string) => (
    <Field label={`${label} (${unit})`}><Input type="number" min={0} step="any" value={assume[k]} onChange={(e) => setAssume({ ...assume, [k]: num(e.target.value) })} /></Field>
  );
  const sys = d.roof_system;
  const membrane = ["TPO", "PVC", "EPDM", "BUR", "Modified bitumen"].includes(sys);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2"><CardTitle className="text-base">Roof section details</CardTitle>
          <div className="flex gap-2"><Button size="sm" variant="ghost" onClick={remove} aria-label="Delete section"><Trash2 className="h-4 w-4" /></Button><Button size="sm" onClick={save} disabled={busy}>Save section</Button></div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="Section name"><Input value={d.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Roof system">
            <Select value={sys} onValueChange={changeSystem}><SelectTrigger aria-label="Roof system"><SelectValue /></SelectTrigger>
              <SelectContent>{ROOF_SYSTEMS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select>
          </Field>
          <Field label="Area (sq ft)"><Input type="number" min={0} value={d.area_sqft} onChange={(e) => set("area_sqft", num(e.target.value))} /></Field>
          <Field label="Slope"><Input value={d.slope} onChange={(e) => set("slope", e.target.value)} placeholder="1/4:12" /></Field>
          <Field label="Deck"><Input value={d.deck} onChange={(e) => set("deck", e.target.value)} placeholder="Steel, concrete, wood…" /></Field>
          <Field label="Insulation"><Input value={d.insulation} onChange={(e) => set("insulation", e.target.value)} placeholder='e.g. 2.6" polyiso' /></Field>
          <Field label="Cover board (blank = none)"><Input value={d.cover_board} onChange={(e) => set("cover_board", e.target.value)} placeholder='e.g. 1/2" HD ISO' /></Field>
          <Field label="Perimeter (LF)"><Input type="number" min={0} value={d.perimeter_lf} onChange={(e) => set("perimeter_lf", num(e.target.value))} /></Field>
          <Field label="Penetrations (count)"><Input type="number" min={0} step={1} value={d.penetrations} onChange={(e) => set("penetrations", num(e.target.value))} /></Field>
          <Field label="Drains (count)"><Input type="number" min={0} step={1} value={d.drains} onChange={(e) => set("drains", num(e.target.value))} /></Field>
          <Field label="Condition"><Input value={d.condition} onChange={(e) => set("condition", e.target.value)} placeholder="Ponding, blisters, open seams…" /></Field>
          <Field label="Notes"><Input value={d.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
          <div className="sm:col-span-2 xl:col-span-3 grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2 xl:grid-cols-4">
            <p className="text-xs font-semibold sm:col-span-2 xl:col-span-4">Existing warranty (notes only — not registered with any manufacturer)</p>
            <Field label="Manufacturer"><Input value={w.manufacturer ?? ""} onChange={(e) => setW({ ...w, manufacturer: e.target.value })} /></Field>
            <Field label="Type"><Input value={w.type ?? ""} onChange={(e) => setW({ ...w, type: e.target.value })} placeholder="NDL, system, labor…" /></Field>
            <Field label="Term (years)"><Input value={w.term_years ?? ""} onChange={(e) => setW({ ...w, term_years: e.target.value })} /></Field>
            <Field label="Expires"><Input type="date" value={w.expires ?? ""} onChange={(e) => setW({ ...w, expires: e.target.value })} /></Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Photos & documents</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"><Camera className="h-4 w-4" />Attach photos or files
            <input type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => upload(e.target.files)} /></label>
          <div className="flex flex-wrap gap-2">
            {section.photos.map((p) => urls[p] && (/\.pdf$/i.test(p)
              ? <a key={p} href={urls[p]} target="_blank" rel="noreferrer" className="rounded border border-border px-2 py-1 text-xs underline">{p.split("/").pop()}</a>
              : <a key={p} href={urls[p]} target="_blank" rel="noreferrer"><img src={urls[p]} alt="Roof section" className="h-20 w-20 rounded object-cover" /></a>))}
            {!section.photos.length && <p className="text-xs text-muted-foreground">No attachments yet.</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Takeoff — {take.squares} squares</CardTitle>
          <p className="text-xs text-muted-foreground">Planning quantities from the assumptions below. Not an engineered, wind-uplift or manufacturer-approved specification — confirm attachment patterns with the manufacturer.</p></CardHeader>
        <CardContent className="space-y-4">
          {take.warnings.length > 0 && <div className="rounded-md border border-destructive/40 p-2 text-xs text-destructive">{take.warnings.map((x) => <p key={x}>{x}</p>)}</div>}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="py-1">Item</th><th>Qty</th><th>Unit</th><th className="hidden md:table-cell">How it's figured</th><th>Override</th></tr></thead>
              <tbody>{take.lines.map((l) => (
                <tr key={l.key} className="border-b border-border/60 align-top">
                  <td className="py-1.5">{l.label}</td>
                  <td className="font-semibold">{l.qty.toLocaleString("en-US")}{l.overridden && <Badge variant="outline" className="ml-1">manual</Badge>}</td>
                  <td>{l.unit}</td>
                  <td className="hidden text-xs text-muted-foreground md:table-cell">{l.basis}</td>
                  <td><Input aria-label={`Override ${l.label}`} className="h-8 w-24" type="number" min={0} value={overrides[l.key] ?? ""} placeholder="auto"
                    onChange={(e) => { const o = { ...overrides }; if (e.target.value === "") delete o[l.key]; else o[l.key] = Number(e.target.value); setOverrides(o); }} /></td>
                </tr>))}</tbody>
            </table>
          </div>
          <details className="rounded-md border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">Assumptions ({sys}) — edit to match your spec</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {A("wastePct", "Waste", "%")}
              {membrane && <>{A("rollWidthFt", "Roll width", "ft")}{A("rollLengthFt", "Roll length", "ft")}{A("lapIn", "Side lap", "in")}</>}
              {(sys === "BUR" || sys === "Modified bitumen") && A("plies", "Plies", "count")}
              {(sys === "TPO" || sys === "PVC" || sys === "EPDM") && A("adhesiveSqftPerGal", "Adhesive coverage", "sf/gal")}
              {sys === "Coating" && <>{A("coatingDryMils", "Dry film", "mils")}{A("coatingSolidsPct", "Volume solids", "%")}</>}
              {sys === "Metal" && A("panelWidthIn", "Panel coverage", "in")}
              {sys !== "Coating" && <>{A("insulationLayers", "Insulation layers", "count")}{A("boardSqft", "Board size", "sf")}{A("fastenersPerBoard", "Fasteners per board", "ea")}</>}
              {A("edgePieceLf", "Edge metal piece", "LF")}{A("flashingLfPerPenetration", "Flashing per penetration", "LF")}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Remember to save the section to keep assumption and override changes.</p>
          </details>
        </CardContent>
      </Card>
    </div>
  );
}

function ProposalPanel({ propertyName, address, buildings, sections, proposal, companyId, propertyId, userId, onSaved }: {
  propertyName: string; address: string; buildings: Building[]; sections: Section[]; proposal: Proposal | null;
  companyId: string; propertyId: string; userId: string; onSaved: () => void;
}) {
  const [lines, setLines] = useState<ProposalLine[]>((proposal?.lines as unknown as ProposalLine[]) ?? []);
  const [title, setTitle] = useState(proposal?.title ?? "Commercial roofing proposal");
  const [scope, setScope] = useState(proposal?.scope_notes ?? "");
  const [excl, setExcl] = useState(proposal?.exclusions ?? "");
  const [busy, setBusy] = useState(false);
  const totals = proposalTotals(lines);
  const bName = (id: string) => buildings.find((b) => b.id === id)?.name ?? "Building";

  const generate = () => {
    const prev = new Map(lines.map((l) => [`${l.section}|${l.label}`, l.price]));
    const out: ProposalLine[] = [];
    for (const s of sections) {
      const sec = `${bName(s.building_id)} · ${s.name} (${s.roof_system}, ${Number(s.area_sqft).toLocaleString("en-US")} sf)`;
      for (const l of takeoffFor(s).lines) out.push({ section: sec, label: l.label, qty: l.qty, unit: l.unit, price: prev.get(`${sec}|${l.label}`) ?? null });
    }
    if (!out.length) { toast.error("Add roof sections with an area first."); return; }
    setLines(out); toast.success("Lines filled from roof sections — enter your prices.");
  };
  const save = async () => {
    setBusy(true);
    const row = { title, lines: lines as unknown as NonNullable<Json>, scope_notes: scope, exclusions: excl };
    const { error } = proposal
      ? await supabase.from("commercial_proposals").update(row).eq("id", proposal.id)
      : await supabase.from("commercial_proposals").insert({ ...row, company_id: companyId, property_id: propertyId, created_by: userId });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Draft proposal saved"); onSaved();
  };
  const print = () => {
    const rows = lines.map((l) => `<tr><td>${esc(l.section ?? "")}</td><td>${esc(l.label)}</td><td style="text-align:right">${l.qty.toLocaleString("en-US")} ${esc(l.unit)}</td><td style="text-align:right">${l.price == null ? "—" : usd(l.price)}</td><td style="text-align:right">${l.price == null ? "Not priced" : usd(l.qty * l.price)}</td></tr>`).join("");
    const html = `<!doctype html><html><head><title>${esc(title)}</title><style>body{font-family:system-ui,sans-serif;padding:32px;color:#172C47}table{width:100%;border-collapse:collapse;font-size:12px}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left}.draft{color:#b45309;font-weight:700}</style></head><body>
      <p class="draft">DRAFT — not a binding offer</p><h1>${esc(title)}</h1><p><b>${esc(propertyName)}</b><br>${esc(address)}</p>
      ${scope ? `<h3>Scope</h3><p>${esc(scope).replace(/\n/g, "<br>")}</p>` : ""}
      <table><thead><tr><th>Roof section</th><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
      <p style="text-align:right;font-size:16px"><b>Subtotal: ${usd(totals.subtotal)}</b>${totals.unpriced ? `<br><span class="draft">${totals.unpriced} line(s) not priced</span>` : ""}</p>
      ${excl ? `<h3>Exclusions</h3><p>${esc(excl).replace(/\n/g, "<br>")}</p>` : ""}
      <p style="font-size:11px;color:#666">Quantities are planning estimates from field measurements and stated assumptions; they are not engineering or manufacturer-approved specifications.</p>
      <script>window.onload=()=>window.print()</script></body></html>`;
    const w = window.open("", "_blank");
    if (!w) { toast.error("Allow pop-ups to print."); return; }
    w.document.write(html); w.document.close();
  };
  const setLine = (i: number, patch: Partial<ProposalLine>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><CardTitle className="text-base">Commercial proposal</CardTitle><Badge variant="outline">Draft</Badge></div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={generate}>Fill from roof sections</Button>
          <Button size="sm" variant="outline" onClick={print} disabled={!lines.length}><Printer className="mr-1 h-4 w-4" />Print / PDF</Button>
          <Button size="sm" onClick={save} disabled={busy}>Save draft</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Scope of work"><Textarea rows={3} value={scope} onChange={(e) => setScope(e.target.value)} placeholder="Tear-off, install…" /></Field>
        <p className="text-xs text-muted-foreground">Prices are yours to enter — StormBuddy never fills in pricing. Blank price = not priced.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="py-1">Section</th><th>Item</th><th>Qty</th><th>Unit</th><th>Unit price</th><th>Amount</th><th /></tr></thead>
            <tbody>{lines.map((l, i) => (
              <tr key={i} className="border-b border-border/60">
                <td className="py-1 text-xs text-muted-foreground">{l.section}</td>
                <td><Input aria-label="Item" className="h-8 min-w-40" value={l.label} onChange={(e) => setLine(i, { label: e.target.value })} /></td>
                <td><Input aria-label="Quantity" className="h-8 w-20" type="number" min={0} value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) || 0 })} /></td>
                <td className="text-xs">{l.unit}</td>
                <td><Input aria-label="Unit price" className="h-8 w-24" type="number" min={0} step="0.01" value={l.price ?? ""} placeholder="price" onChange={(e) => setLine(i, { price: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                <td className="text-xs">{l.price == null ? "Not priced" : usd(l.qty * l.price)}</td>
                <td><Button size="sm" variant="ghost" aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 className="h-3 w-3" /></Button></td>
              </tr>))}</tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button size="sm" variant="ghost" onClick={() => setLines([...lines, { label: "Labor / other", qty: 1, unit: "ls", price: null, section: "General" }])}><Plus className="mr-1 h-3 w-3" />Add line</Button>
          <p className="text-sm font-semibold">Subtotal {usd(totals.subtotal)}{totals.unpriced > 0 && <span className="ml-2 text-xs font-normal text-destructive">{totals.unpriced} line(s) not priced</span>}</p>
        </div>
        <Field label="Exclusions"><Textarea rows={2} value={excl} onChange={(e) => setExcl(e.target.value)} /></Field>
      </CardContent>
    </Card>
  );
}
