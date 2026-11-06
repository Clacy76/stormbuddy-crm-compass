import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Globe, Hammer, Link2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { demoPageMeta } from "@/lib/page-meta";
import { Kpi, PageHead, Panel } from "@/components/app/P2";
import { useCompany } from "@/lib/company";
import { BUDDY_BUILD_PUBLIC_URL, WEBSITE_PACKAGES, packagePriceLabel } from "@/lib/marketing";
import { cancelWebsiteRequest, createWebsiteRequest, getWebsiteRequests } from "@/lib/marketing.functions";

export const Route = createFileRoute("/_authenticated/dashboard/buddy-build")({
  head: () => demoPageMeta("Buddy Build", "Request a new roofing website, a rebuild, a connection for your existing site, or updates — fulfilled by the Buddy Build team."),
  component: BuddyBuild,
});

const KIND_ICONS: Record<string, typeof Globe> = { new_site: Sparkles, rebuild: Hammer, connect_existing: Link2, update: RefreshCw };
const KIND_LABELS: Record<string, string> = {
  new_site: "New site", rebuild: "Rebuild", connect_existing: "Connect existing", update: "Update",
  connect: "Connect existing", build: "Build / rebuild", website_review: "Website review",
};
const STATUS_LABELS: Record<string, string> = { new: "Requested", quoted: "Quoted", in_progress: "In progress", delivered: "Delivered", canceled: "Withdrawn" };

function BuddyBuild() {
  const { active } = useCompany();
  const qc = useQueryClient();
  const key = ["buddy-build", active.companyId];
  const { data, isPending, error } = useQuery({
    queryKey: key,
    queryFn: () => getWebsiteRequests({ data: { companyId: active.companyId } }),
  });
  const canEdit = active.role === "owner" || active.role === "admin" || active.role === "sales_manager" || active.role === "office";

  const [kind, setKind] = useState("new_site");
  const [domain, setDomain] = useState("");
  const [services, setServices] = useState("");
  const [areas, setAreas] = useState("");
  const [gallery, setGallery] = useState("");
  const [routing, setRouting] = useState("");
  const [migration, setMigration] = useState("");
  const [updateDetails, setUpdateDetails] = useState("");
  const [busy, setBusy] = useState(false);

  if (isPending) return <p className="p-6 text-sm text-muted-foreground">Loading Buddy Build…</p>;
  if (error || !data) return <p className="p-6 text-sm text-destructive">Buddy Build is limited to the owner and authorized roles.</p>;

  const requests = data.requests as any[];
  const live = requests.find((r) => r.live_url);
  const preview = requests.find((r) => r.preview_url && !r.live_url);
  const activeRequest = requests.find((r) => r.status === "in_progress" || r.status === "quoted");

  const submit = async () => {
    if (kind === "update" && !updateDetails.trim()) { toast.error("Describe the update you need"); return; }
    setBusy(true);
    try {
      await createWebsiteRequest({
        data: {
          companyId: active.companyId, kind, domain, services, serviceAreas: areas,
          leadRouting: routing, migrationNotes: migration,
          updateDetails: kind === "update" ? updateDetails : undefined,
          galleryUrls: gallery.split("\n").map((u) => u.trim()).filter(Boolean),
          packageId: kind,
        },
      });
      toast.success("Request sent to the Buddy Build team — you'll get a written quote before any work or charge.");
      setDomain(""); setServices(""); setAreas(""); setGallery(""); setRouting(""); setMigration(""); setUpdateDetails("");
      qc.invalidateQueries({ queryKey: key });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Request failed"); }
    setBusy(false);
  };

  const withdraw = async (id: string) => {
    setBusy(true);
    try {
      await cancelWebsiteRequest({ data: { companyId: active.companyId, requestId: id } });
      toast.success("Request withdrawn");
      qc.invalidateQueries({ queryKey: key });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not withdraw"); }
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Buddy Build" sub="Your roofing website — built, rebuilt, connected and cared for by the Buddy Build team. Every project starts with a quote." />

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Your website" value={live ? "Live" : activeRequest ? "In progress" : "No site yet"} {...(live ? { note: live.domain ?? undefined } : {})} />
        <Kpi label="Open requests" value={String(requests.filter((r) => r.status === "new" || r.status === "quoted" || r.status === "in_progress").length)} />
        <Kpi label="Pricing" value="Quote required" note="platform admin sets package prices" />
      </div>

      {(live || preview) && (
        <Panel title="Your site">
          <div className="flex flex-wrap gap-3 text-sm">
            {live && <a href={live.live_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Globe className="h-4 w-4" />Visit live site <ExternalLink className="h-3 w-3" /></a>}
            {preview && <a href={preview.preview_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Sparkles className="h-4 w-4" />View preview <ExternalLink className="h-3 w-3" /></a>}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Need a change? Choose "Update my site" below — updates are made by the Buddy Build team, not an instant editor.</p>
        </Panel>
      )}

      <Panel title="Start a request">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {WEBSITE_PACKAGES.map((p) => {
            const Icon = KIND_ICONS[p.id] ?? Globe;
            return (
              <button key={p.id} type="button" onClick={() => setKind(p.id)}
                className={`rounded-md border p-3 text-left text-sm ${kind === p.id ? "border-primary bg-accent" : "border-border"}`}>
                <Icon className="h-5 w-5 text-primary" />
                <span className="mt-1 block font-medium">{p.label}</span>
                <span className="text-xs text-muted-foreground">{packagePriceLabel(p)}</span>
                <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {kind !== "update" && (
            <>
              <div><Label htmlFor="bb-domain">{kind === "new_site" ? "Desired domain" : "Your current domain"}</Label><Input id="bb-domain" placeholder="yourroofing.com" value={domain} onChange={(e) => setDomain(e.target.value)} disabled={!canEdit} /></div>
              <div><Label htmlFor="bb-areas">Service areas</Label><Input id="bb-areas" placeholder="Dallas, Fort Worth, Plano…" value={areas} onChange={(e) => setAreas(e.target.value)} disabled={!canEdit} /></div>
              <div className="md:col-span-2"><Label htmlFor="bb-services">Services to feature</Label><Textarea id="bb-services" rows={2} value={services} onChange={(e) => setServices(e.target.value)} disabled={!canEdit} placeholder="Roof replacement, storm restoration, gutters…" /></div>
              <div className="md:col-span-2"><Label htmlFor="bb-gallery">Gallery photo links (one per line — only photos you approve are used)</Label><Textarea id="bb-gallery" rows={2} value={gallery} onChange={(e) => setGallery(e.target.value)} disabled={!canEdit} /></div>
              <div className="md:col-span-2"><Label htmlFor="bb-routing">Lead routing</Label><Textarea id="bb-routing" rows={2} value={routing} onChange={(e) => setRouting(e.target.value)} disabled={!canEdit} placeholder="Who should website leads go to? Form leads arrive in your StormBuddy leads with source attribution and duplicate protection where the connection is available." /></div>
              <div className="md:col-span-2"><Label htmlFor="bb-migration">Migration / SEO notes</Label><Textarea id="bb-migration" rows={2} value={migration} onChange={(e) => setMigration(e.target.value)} disabled={!canEdit} placeholder="Existing pages that must redirect, current provider, content to keep… Your domain stays owned by your business." /></div>
            </>
          )}
          {kind === "update" && (
            <div className="md:col-span-2"><Label htmlFor="bb-update">What should change?</Label><Textarea id="bb-update" rows={4} value={updateDetails} onChange={(e) => setUpdateDetails(e.target.value)} disabled={!canEdit} placeholder="e.g. Add gutter services page, swap the homepage photo, update our service area to include McKinney…" /></div>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={submit} disabled={busy || !canEdit}>Send request</Button>
          <a href={BUDDY_BUILD_PUBLIC_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
            See the public Buddy Build offering <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Buddy Build is a real fulfillment service: the team reviews your request and sends a written quote before any work or charge. There is no instant site builder — and no fake one.
        </p>
      </Panel>

      <Panel title={`Request history (${requests.length})`}>
        {requests.length === 0 && <p className="text-sm text-muted-foreground">No requests yet. Pick a path above to get started.</p>}
        <ul className="space-y-2">
          {requests.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3 text-sm">
              <span className="font-medium">{KIND_LABELS[r.kind] ?? r.kind}</span>
              {r.domain && <span className="text-muted-foreground">{r.domain}</span>}
              <span className="rounded bg-muted px-2 py-0.5 text-xs">{STATUS_LABELS[r.status] ?? r.status}</span>
              <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</span>
              {r.quoted_price_cents != null && <span className="text-xs font-medium">Quoted ${(r.quoted_price_cents / 100).toFixed(2)}</span>}
              {r.preview_url && <a href={r.preview_url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">Preview</a>}
              {r.live_url && <a href={r.live_url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">Live site</a>}
              {r.status === "new" && canEdit && (
                <Button size="sm" variant="ghost" className="ml-auto" disabled={busy} onClick={() => void withdraw(r.id)}>Withdraw</Button>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <p className="text-xs text-muted-foreground">
        Also in <Link to="/dashboard/marketing" className="text-primary hover:underline">Marketing Center</Link>: brand profile, content drafts and paid email campaigns.
      </p>
    </div>
  );
}
