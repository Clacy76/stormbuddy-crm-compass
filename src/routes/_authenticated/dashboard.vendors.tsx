import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Globe, HardHat, Mail, Pencil, Phone, Plus, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useCompany } from "@/lib/company";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { VENDOR_CLASSES, type MarketplaceVendor } from "@/lib/vendors";
import { usePerms } from "@/lib/dash-role";
import { canManageVendors } from "@/lib/permissions";
import { Restricted } from "@/components/app/P2";

export const Route = createFileRoute("/_authenticated/dashboard/vendors")({
  head: () => ({ meta: [
    { title: "My Vendors — Manage Vendors · StormBuddy" },
    { name: "description", content: "Your company's private directory of crews, subcontractors, suppliers and service providers." },
    { property: "og:title", content: "My Vendors — Manage Vendors · StormBuddy" },
    { property: "og:description", content: "Your company's private directory of crews, subcontractors, suppliers and service providers." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Vendors,
});

type Vendor = Tables<"crews">;
const blank = { name: "", leader: "", email: "", phone: "", trade: "", service_area: "", website: "", crew_size: 1, notes: "", license_info: "", insurance_info: "", categories: ["Labor crew"] as string[], preferred: false, active: true };

function Vendors() {
  const { active, userId } = useCompany();
  const canManage = canManageVendors(usePerms());
  const [list, setList] = useState<Vendor[]>([]); const [jobs, setJobs] = useState<Record<string, number>>({});
  const [q, setQ] = useState(""); const [cls, setCls] = useState(""); const [showInactive, setShowInactive] = useState(false);
  const [edit, setEdit] = useState<Vendor | "new" | null>(null);

  const load = useCallback(async () => {
    if (!canManage) return;
    const [{ data }, { data: a }] = await Promise.all([
      supabase.from("crews").select("*").eq("company_id", active.companyId).order("preferred", { ascending: false }).order("name"),
      supabase.from("crew_assignments").select("crew_id").eq("company_id", active.companyId),
    ]);
    setList(data ?? []);
    const n: Record<string, number> = {}; (a ?? []).forEach((r) => (n[r.crew_id] = (n[r.crew_id] ?? 0) + 1)); setJobs(n);
  }, [active.companyId, canManage]);
  useEffect(() => { void load(); }, [load]);

  const shown = list.filter((v) => (showInactive || v.active) && (!cls || v.categories.includes(cls)) && `${v.name} ${v.trade} ${v.leader} ${v.service_area} ${v.categories.join(" ")}`.toLowerCase().includes(q.toLowerCase()));

  if (!canManage) return <Restricted what="crew and vendor management (company owner only)" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-display text-xl font-bold">My Vendors — Manage Vendors</h2><p className="text-sm text-muted-foreground">Owner-only vetting, approval and payment details for {active.name}. Other companies never see your notes, status or job history.</p></div>
        <div className="flex gap-2"><Button variant="outline" asChild><Link to="/dashboard/trade-connect"><Search />Find more vendors</Link></Button><Button onClick={() => setEdit("new")}><Plus />Add vendor</Button></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-xs" placeholder="Search name, trade, area…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search vendors" />
        <select aria-label="Vendor type" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={cls} onChange={(e) => setCls(e.target.value)}><option value="">All types</option>{VENDOR_CLASSES.map((c) => <option key={c}>{c}</option>)}</select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />Show inactive</label>
      </div>
      {!shown.length && <p className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">No vendors yet. Add one, or find one in Trade Connect.</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((v) => { const m = v.marketplace as Partial<MarketplaceVendor>; const fromTc = v.source.startsWith("tc-");
          return <article key={v.id} className={`rounded-lg border bg-card p-4 ${v.active ? "border-border" : "border-dashed opacity-70"}`}>
            <div className="flex items-start justify-between gap-2"><div><h3 className="font-semibold" translate="no">{v.name}</h3><p className="text-xs text-muted-foreground">{v.trade || "—"}{v.service_area && ` · ${v.service_area}`}</p></div>
              <div className="flex gap-1">{v.preferred && <Badge><Star className="h-3 w-3" />Preferred</Badge>}{!v.active && <Badge variant="outline">Inactive</Badge>}</div></div>
            <div className="mt-2 flex flex-wrap gap-1">{v.categories.map((c) => <Badge key={c} variant="secondary">{c}</Badge>)}</div>
            <div className="mt-2 space-y-0.5 text-sm">{v.leader && <p>{v.leader}</p>}{v.phone && <p className="flex items-center gap-1"><Phone className="h-3 w-3" />{v.phone}</p>}{v.email && <p className="flex items-center gap-1"><Mail className="h-3 w-3" />{v.email}</p>}{v.website && <a className="flex items-center gap-1 text-primary underline" href={v.website} target="_blank" rel="noopener noreferrer"><Globe className="h-3 w-3" />Website</a>}</div>
            {fromTc && <div className="mt-2 rounded-md bg-muted/60 p-2 text-xs"><p className="font-semibold">From Trade Connect{m.partner && <span className="ml-1 inline-flex items-center gap-0.5"><BadgeCheck className="h-3 w-3" />StormBuddy partner</span>}</p>{m.address && <p>{m.address}</p>}{m.rating != null && <p>Marketplace rating {m.rating} (as listed, not verified by you)</p>}</div>}
            <p className="mt-2 text-xs">{v.credentials_verified ? <span className="text-success">License/insurance verified by your office</span> : <span className="text-muted-foreground">License/insurance not verified</span>}</p>
            {v.notes && <p className="mt-1 text-xs text-muted-foreground">Private note: {v.notes}</p>}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs"><span>{jobs[v.id] ?? 0} job{jobs[v.id] === 1 ? "" : "s"}</span>
              <span className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setEdit(v)}><Pencil />Edit</Button><Button size="sm" variant="outline" asChild><Link to="/dashboard/crews"><HardHat />Assign / portal</Link></Button></span></div>
          </article>; })}
      </div>
      <VendorDialog v={edit} onClose={() => setEdit(null)} save={async (row, id) => {
        const { error } = id ? await supabase.from("crews").update(row).eq("id", id) : await supabase.from("crews").insert({ ...row, company_id: active.companyId, created_by: userId });
        if (error) { toast.error(error.code === "23505" ? "A vendor with that email is already saved" : "Your role can't change vendors"); return false; }
        toast.success("Vendor saved"); load(); return true;
      }} />
    </div>
  );
}

function VendorDialog({ v, onClose, save }: { v: Vendor | "new" | null; onClose: () => void; save: (row: typeof blank, id?: string) => Promise<boolean> }) {
  const [f, setF] = useState(blank); const [verified, setVerified] = useState(false);
  useEffect(() => { if (v && v !== "new") { setF({ name: v.name, leader: v.leader, email: v.email, phone: v.phone, trade: v.trade, service_area: v.service_area, website: v.website, crew_size: v.crew_size, notes: v.notes, license_info: v.license_info, insurance_info: v.insurance_info, categories: v.categories, preferred: v.preferred, active: v.active }); setVerified(v.credentials_verified); } else { setF(blank); setVerified(false); } }, [v]);
  const text = (k: keyof typeof blank, l: string, type = "text") => <div><Label htmlFor={`v-${k}`}>{l}</Label><Input id={`v-${k}`} type={type} value={String(f[k])} onChange={(e) => setF({ ...f, [k]: type === "number" ? Number(e.target.value) : e.target.value })} required={k === "name"} /></div>;
  return <Dialog open={!!v} onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{v === "new" ? "Add vendor" : "Edit vendor"}</DialogTitle></DialogHeader>
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); if (await save({ ...f, email: f.email.trim().toLowerCase(), ...({ credentials_verified: verified } as object) } as typeof blank, v && v !== "new" ? v.id : undefined)) onClose(); }}>
      {text("name", "Company name")}{text("leader", "Main contact / crew leader")}{text("email", "Email", "email")}{text("phone", "Phone")}{text("trade", "Trade specialty")}{text("service_area", "Service area")}{text("website", "Website")}{text("crew_size", "Crew size", "number")}
      <div className="sm:col-span-2"><p className="mb-1 text-sm font-medium">Vendor types</p><div className="flex flex-wrap gap-2 text-sm">{VENDOR_CLASSES.map((c) => <label key={c} className="flex items-center gap-1"><input type="checkbox" checked={f.categories.includes(c)} onChange={(e) => setF({ ...f, categories: e.target.checked ? [...f.categories, c] : f.categories.filter((x) => x !== c) })} />{c}</label>)}</div></div>
      {text("license_info", "License number / notes")}{text("insurance_info", "Insurance carrier / expiry")}
      <label className="flex items-center gap-1 text-sm sm:col-span-2"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />I checked their license and insurance documents</label>
      <div className="sm:col-span-2"><Label htmlFor="v-notes">Private notes (never shown to the vendor)</Label><Textarea id="v-notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
      <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={f.preferred} onChange={(e) => setF({ ...f, preferred: e.target.checked })} />Preferred vendor</label>
      <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Active</label>
      <Button className="sm:col-span-2">Save vendor</Button>
    </form></DialogContent></Dialog>;
}
