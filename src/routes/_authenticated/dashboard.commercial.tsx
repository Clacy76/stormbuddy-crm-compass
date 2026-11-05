import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Building2, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AddressAutocomplete } from "@/components/app/AddressAutocomplete";

export const Route = createFileRoute("/_authenticated/dashboard/commercial")({
  head: () => ({ meta: [
    { title: "Commercial Roofing — StormBuddy" },
    { name: "description", content: "Commercial properties with buildings, roof sections, low-slope takeoffs and draft proposals." },
    { property: "og:title", content: "Commercial Roofing — StormBuddy" },
    { property: "og:description", content: "Track buildings and roof sections, run low-slope takeoffs and draft commercial proposals." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: CommercialList,
});

function CommercialList() {
  const { active, userId } = useCompany();
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["commercial-properties", active.companyId], queryFn: async () => {
    const { data, error } = await supabase.from("commercial_properties").select("id, name, address, created_at, commercial_sections(area_sqft)").eq("company_id", active.companyId).order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  } });

  const create = async () => {
    if (!name.trim()) { toast.error("Give the property a name."); return; }
    setBusy(true);
    const { data, error } = await supabase.from("commercial_properties").insert({ company_id: active.companyId, name: name.trim(), address, created_by: userId }).select("id").single();
    if (error || !data) { setBusy(false); { toast.error(error?.message ?? "Could not create the property."); return; } }
    await supabase.from("commercial_buildings").insert({ company_id: active.companyId, property_id: data.id, name: "Building A" });
    setBusy(false);
    nav({ to: "/dashboard/commercial/$propertyId", params: { propertyId: data.id } });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink">Commercial Roofing</h1>
        <p className="mt-1 text-sm text-muted-foreground">One property can hold several buildings, and each building several roof sections. Quantities are planning estimates — not engineering or manufacturer specifications.</p>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">Start a commercial property</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto] md:items-end">
          <div><Label htmlFor="cp-name">Property name</Label><Input id="cp-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Westfield Plaza" /></div>
          <div><Label htmlFor="cp-addr">Address</Label><AddressAutocomplete id="cp-addr" value={address} onChange={setAddress} onPick={(s) => setAddress(s.label)} /></div>
          <Button onClick={create} disabled={busy}><Plus className="mr-1 h-4 w-4" />Create</Button>
        </CardContent>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {q.data?.length === 0 && <p className="text-sm text-muted-foreground">No commercial properties yet. Create one above to add buildings and roof sections.</p>}
        {q.data?.map((p) => {
          const secs = p.commercial_sections ?? [];
          const sf = secs.reduce((a, s) => a + Number(s.area_sqft || 0), 0);
          return (
            <Link key={p.id} to="/dashboard/commercial/$propertyId" params={{ propertyId: p.id }} className="rounded-lg border border-border bg-card p-4 transition hover:border-primary">
              <div className="flex items-center gap-2"><Building2 className="h-4 w-4 text-primary" /><p className="font-semibold text-ink">{p.name}</p></div>
              <p className="mt-1 text-xs text-muted-foreground">{p.address || "No address"}</p>
              <p className="mt-2 text-sm">{secs.length} roof section{secs.length === 1 ? "" : "s"} · {sf.toLocaleString("en-US")} sf</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
