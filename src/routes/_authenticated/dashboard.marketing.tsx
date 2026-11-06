import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone, Globe, Mail, Palette, Send, Ban, CalendarClock, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { demoPageMeta } from "@/lib/page-meta";
import { Kpi, PageHead, Panel } from "@/components/app/P2";
import { useCompany } from "@/lib/company";
import { WEBSITE_PACKAGES, packagePriceLabel } from "@/lib/marketing";
import {
  audiencePreview, cancelCampaign, confirmAndSendCampaign, createWebsiteRequest,
  getMarketingState, importContacts, quoteCampaignPrice, saveBrand, saveCampaign,
  saveContentDraft, scheduleCampaign, startCampaignCheckout,
} from "@/lib/marketing.functions";

export const Route = createFileRoute("/_authenticated/dashboard/marketing")({
  head: () => demoPageMeta("Marketing Center", "Brand profile, content drafts, paid email campaigns and website service requests."),
  component: MarketingCenter,
});

const TABS = [
  { id: "brand", label: "Brand profile", icon: Palette },
  { id: "content", label: "Content & calendar", icon: Megaphone },
  { id: "campaigns", label: "Email campaigns", icon: Mail },
  { id: "website", label: "Website service", icon: Globe },
] as const;

function MarketingCenter() {
  const { active } = useCompany();
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("campaigns");
  const key = ["marketing", active.companyId];
  const { data, isPending, error } = useQuery({
    queryKey: key,
    queryFn: () => getMarketingState({ data: { companyId: active.companyId } }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const canEdit = active.role === "owner" || active.role === "admin" || active.role === "sales_manager" || active.role === "office";

  if (isPending) return <p className="p-6 text-sm text-muted-foreground">Loading Marketing Center…</p>;
  if (error || !data) return <p className="p-6 text-sm text-destructive">Marketing Center is limited to the owner and authorized marketing roles.</p>;

  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Marketing Center" sub="Brand, content, paid email campaigns and website service — Stormy drafts, you approve and send." />

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Credit balance" value={`${data.creditBalance} recipients`} {...(data.credits.some((c: any) => c.environment === "sandbox") ? { note: "includes test credits" } : {})} />
        <Kpi label="Campaign pricing" value={data.pricingConfigured ? "Configured" : "Setup required"} {...(data.pricingConfigured ? {} : { note: "platform admin sets rates" })} />
        <Kpi label="Bulk email provider" value={data.providerConfigured ? "Connected" : "Setup required"} {...(data.providerConfigured ? {} : { note: "no campaign can send yet" })} />
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Button key={t.id} variant={tab === t.id ? "default" : "outline"} size="sm" onClick={() => setTab(t.id)}>
            <t.icon className="mr-1 h-4 w-4" />{t.label}
          </Button>
        ))}
      </div>

      {tab === "brand" && <BrandTab companyId={active.companyId} brand={data.brand} canEdit={canEdit} onSaved={refresh} />}
      {tab === "content" && <ContentTab companyId={active.companyId} content={data.content} canEdit={canEdit} onSaved={refresh} />}
      {tab === "campaigns" && <CampaignsTab companyId={active.companyId} data={data} canEdit={canEdit} onChanged={refresh} />}
      {tab === "website" && <WebsiteTab companyId={active.companyId} requests={data.websiteRequests} canEdit={canEdit} onSaved={refresh} />}
    </div>
  );
}

function BrandTab({ companyId, brand, canEdit, onSaved }: { companyId: string; brand: any; canEdit: boolean; onSaved: () => void }) {
  const [form, setForm] = useState({
    from_name: brand?.from_name ?? "", reply_to: brand?.reply_to ?? "", postal_address: brand?.postal_address ?? "",
    website_url: brand?.website_url ?? "", brand_color: brand?.brand_color ?? "", tone: brand?.tone ?? "",
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const save = async () => {
    try {
      await saveBrand({ data: { companyId, brand: form } });
      toast.success("Brand profile saved");
      onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Save failed"); }
  };
  return (
    <Panel title="Brand profile" >
      <p className="mb-3 text-xs text-muted-foreground">Used for campaign templates and sender identity. A postal address is required on all marketing email by law (CAN-SPAM).</p>
      <div className="grid gap-3 md:grid-cols-2">
        <div><Label htmlFor="mk-from">Sender name</Label><Input id="mk-from" value={form.from_name} onChange={set("from_name")} disabled={!canEdit} /></div>
        <div><Label htmlFor="mk-reply">Reply-to email</Label><Input id="mk-reply" type="email" value={form.reply_to} onChange={set("reply_to")} disabled={!canEdit} /></div>
        <div><Label htmlFor="mk-web">Website</Label><Input id="mk-web" value={form.website_url} onChange={set("website_url")} disabled={!canEdit} /></div>
        <div><Label htmlFor="mk-color">Brand color</Label><Input id="mk-color" placeholder="#172C47" value={form.brand_color} onChange={set("brand_color")} disabled={!canEdit} /></div>
        <div className="md:col-span-2"><Label htmlFor="mk-postal">Postal address (shown in every marketing email)</Label><Textarea id="mk-postal" rows={2} value={form.postal_address} onChange={set("postal_address")} disabled={!canEdit} /></div>
        <div className="md:col-span-2"><Label htmlFor="mk-tone">Brand voice / tone notes</Label><Textarea id="mk-tone" rows={2} value={form.tone} onChange={set("tone")} disabled={!canEdit} placeholder="e.g. friendly, local, no pushy sales language" /></div>
      </div>
      <Button className="mt-3" onClick={save} disabled={!canEdit}>Save brand profile</Button>
    </Panel>
  );
}

function ContentTab({ companyId, content, canEdit, onSaved }: { companyId: string; content: any[]; canEdit: boolean; onSaved: () => void }) {
  const [kind, setKind] = useState("social_post");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");
  const save = async () => {
    if (!title.trim()) { toast.error("Title is required"); return; }
    try {
      await saveContentDraft({ data: { companyId, kind, title, body, scheduledFor: date || null } });
      setTitle(""); setBody(""); setDate("");
      toast.success("Draft saved — nothing is published automatically");
      onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Save failed"); }
  };
  return (
    <>
      <Panel title="New content draft">
        <p className="mb-3 text-xs text-muted-foreground">Social posts, blog articles and service pages are drafts you copy and publish yourself — no social accounts or website are connected, so nothing auto-publishes. Ask Stormy to draft any of these for you.</p>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Content type" className="h-9 rounded-md border border-input bg-background px-3" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="social_post">Social post</option>
            <option value="blog">Blog / local SEO article</option>
            <option value="service_page">Service page</option>
            <option value="email_template">Email template</option>
          </select>
          <Input aria-label="Title" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-64" />
          <Input aria-label="Scheduled date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-40" />
        </div>
        <Textarea aria-label="Content" className="mt-2" rows={5} placeholder="Write or paste content — or ask Stormy for a draft" value={body} onChange={(e) => setBody(e.target.value)} />
        <Button className="mt-2" onClick={save} disabled={!canEdit}>Save draft</Button>
      </Panel>
      <Panel title={`Drafts (${content.length})`}>
        {content.length === 0 && <p className="text-sm text-muted-foreground">No drafts yet.</p>}
        <ul className="space-y-2">
          {content.map((c) => (
            <li key={c.id} className="rounded-md border border-border p-3 text-sm">
              <span className="font-medium">{c.title}</span>
              <span className="ml-2 text-xs text-muted-foreground">{c.kind.replace("_", " ")} · {c.status}{c.scheduled_for ? ` · ${c.scheduled_for}` : ""}{c.source === "stormy" ? " · drafted by Stormy" : ""}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function CampaignsTab({ companyId, data, canEdit, onChanged }: { companyId: string; data: any; canEdit: boolean; onChanged: () => void }) {
  const [segment, setSegment] = useState("all_clients");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState<{ count: number; excludedCounts: Record<string, number> } | null>(null);
  const [quote, setQuote] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const runPreview = async () => {
    setBusy(true);
    try {
      const p = await audiencePreview({ data: { companyId, segment } });
      setPreview(p);
      const q = await quoteCampaignPrice({ data: { companyId, recipientCount: p.count } });
      setQuote(q);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Preview failed"); }
    setBusy(false);
  };

  const createAndCheckout = async () => {
    if (!name.trim() || !subject.trim() || !body.trim()) { toast.error("Name, subject and body are required"); return; }
    if (!preview || preview.count === 0) { toast.error("Run the audience preview first"); return; }
    setBusy(true);
    try {
      const { id } = await saveCampaign({ data: { companyId, name, subject, body, segment, recipientCount: preview.count } });
      const r = await startCampaignCheckout({ data: { companyId, campaignId: id, recipientCount: preview.count, env: "sandbox" } });
      if (r.error) { toast.error(r.error); onChanged(); return; }
      if (r.url) window.location.href = r.url;
    } catch (e) { toast.error(e instanceof Error ? e.message : "Checkout failed"); }
    setBusy(false);
  };

  const act = async (fn: () => Promise<any>, msg: string) => {
    setBusy(true);
    try {
      const r = await fn();
      if (r?.error) toast.error(r.error); else toast.success(msg);
      onChanged();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Action failed"); }
    setBusy(false);
  };

  return (
    <>
      {!data.providerConfigured && (
        <Panel title="Setup required before any campaign can send">
          <p className="text-sm text-muted-foreground">
            Bulk marketing email uses a dedicated sending provider (separate from your sign-in and notice emails, so marketing never damages their delivery).
            The provider connection and a verified sending domain are not configured yet — you can build audiences, drafts and quotes now, but checkout and sending stay blocked until the platform admin completes setup. No emails can be sent and no charges can occur in the meantime.
          </p>
        </Panel>
      )}
      <Panel title="New email campaign">
        <div className="grid gap-3 md:grid-cols-2">
          <div><Label htmlFor="mc-name">Campaign name</Label><Input id="mc-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} /></div>
          <div>
            <Label htmlFor="mc-segment">Audience</Label>
            <select id="mc-segment" className="h-9 w-full rounded-md border border-input bg-background px-3" value={segment} onChange={(e) => { setSegment(e.target.value); setPreview(null); setQuote(null); }} disabled={!canEdit}>
              <option value="all_clients">All clients & leads</option>
              <option value="customers">Customers only</option>
              <option value="leads">Leads only</option>
            </select>
          </div>
          <div className="md:col-span-2"><Label htmlFor="mc-subject">Subject line</Label><Input id="mc-subject" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!canEdit} /></div>
          <div className="md:col-span-2"><Label htmlFor="mc-body">Email body</Label><Textarea id="mc-body" rows={6} value={body} onChange={(e) => setBody(e.target.value)} disabled={!canEdit} placeholder="Write your email — or ask Stormy to draft it" /></div>
        </div>
        <ContactImport companyId={companyId} canEdit={canEdit} onDone={onChanged} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={runPreview} disabled={busy || !canEdit}>Preview audience & price</Button>
          {preview && (
            <span className="text-sm">
              <strong>{preview.count}</strong> eligible recipients
              {Object.entries(preview.excludedCounts).map(([r, n]) => (
                <span key={r} className="ml-2 text-xs text-muted-foreground">{n} {r.replace(/_/g, " ")}</span>
              ))}
            </span>
          )}
          {quote && (quote.ok
            ? <span className="text-sm font-semibold">Exact price: ${(quote.priceCents / 100).toFixed(2)}</span>
            : <span className="text-sm text-destructive">{quote.reason === "unconfigured" ? "Pricing not configured — checkout blocked" : quote.reason === "no_recipients" ? "No eligible recipients" : "Over monthly cap"}</span>)}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={createAndCheckout} disabled={busy || !canEdit || !quote?.ok || !data.providerConfigured}>
            <CreditCard className="mr-1 h-4 w-4" />Review & pay for campaign credit
          </Button>
          <p className="w-full text-xs text-muted-foreground">
            Paid add-on, separate from your subscription. You see the exact price for the deduplicated recipient list before checkout. Credits activate only after a verified payment; unused recipients stay on your balance. Stormy can draft this email but can never send it.
          </p>
        </div>
      </Panel>

      <Panel title={`Campaigns (${data.campaigns.length})`}>
        {data.campaigns.length === 0 && <p className="text-sm text-muted-foreground">No campaigns yet.</p>}
        <ul className="space-y-2">
          {data.campaigns.map((c: any) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3 text-sm">
              <span className="font-medium">{c.name}</span>
              <span className="rounded bg-muted px-2 py-0.5 text-xs">{c.status}</span>
              <span className="text-xs text-muted-foreground">{c.recipient_count} recipients{c.price_cents != null ? ` · $${(c.price_cents / 100).toFixed(2)}` : ""}{c.scheduled_at ? ` · scheduled ${new Date(c.scheduled_at).toLocaleString()}` : ""}</span>
              <span className="ml-auto flex gap-2">
                {c.status === "paid" && (
                  <>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => {
                      const when = prompt("Schedule for (YYYY-MM-DD HH:MM, your local time):");
                      if (when) void act(() => scheduleCampaign({ data: { companyId, campaignId: c.id, scheduledAt: new Date(when).toISOString() } }), "Campaign scheduled");
                    }}><CalendarClock className="mr-1 h-3 w-3" />Schedule</Button>
                    <Button size="sm" disabled={busy || !data.providerConfigured} onClick={() => {
                      if (confirm(`Final review: send "${c.name}" to ${c.recipient_count} recipients now? This cannot be undone.`)) {
                        void act(() => confirmAndSendCampaign({ data: { companyId, campaignId: c.id, confirm: true } }), "Campaign sent");
                      }
                    }}><Send className="mr-1 h-3 w-3" />Final review & send</Button>
                  </>
                )}
                {["draft", "quoted", "paid", "scheduled"].includes(c.status) && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(() => cancelCampaign({ data: { companyId, campaignId: c.id } }), "Campaign canceled — unsent deliveries stopped")}>
                    <Ban className="mr-1 h-3 w-3" />Cancel
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function ContactImport({ companyId, canEdit, onDone }: { companyId: string; canEdit: boolean; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [attested, setAttested] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!open) {
    return <div className="mt-3"><Button variant="ghost" size="sm" onClick={() => setOpen(true)} disabled={!canEdit}>Import contacts (with permission)</Button></div>;
  }
  const submit = async () => {
    const contacts = text.split("\n").map((line) => {
      const [email, ...rest] = line.split(",");
      return { email: (email ?? "").trim(), name: rest.join(",").trim() || undefined };
    }).filter((c) => c.email);
    if (contacts.length === 0) { toast.error("Paste at least one email"); return; }
    setBusy(true);
    try {
      const r = await importContacts({ data: { companyId, contacts, attested } });
      toast.success(`Imported ${r.imported} contacts (${r.skipped} skipped as invalid or duplicate)`);
      setText(""); setAttested(false); setOpen(false);
      onDone();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Import failed"); }
    setBusy(false);
  };
  return (
    <div className="mt-3 rounded-md border border-border p-3">
      <p className="mb-2 text-xs text-muted-foreground">
        One per line: <code>email, name</code>. Purchased or scraped lists are not allowed — only people who gave you permission.
      </p>
      <Textarea aria-label="Contacts to import" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={"jane@example.com, Jane Smith\nbob@example.com, Bob Jones"} />
      <label className="mt-2 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} className="mt-1" />
        I confirm every person on this list gave permission to receive marketing emails from my company.
      </label>
      <div className="mt-2 flex gap-2">
        <Button size="sm" onClick={submit} disabled={busy || !attested}>Import</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Close</Button>
      </div>
    </div>
  );
}

function WebsiteTab({ companyId, requests, canEdit, onSaved }: { companyId: string; requests: any[]; canEdit: boolean; onSaved: () => void }) {
  const [kind, setKind] = useState<"connect" | "build">("connect");
  const [domain, setDomain] = useState("");
  const [services, setServices] = useState("");
  const [areas, setAreas] = useState("");
  const [routing, setRouting] = useState("");
  const [migration, setMigration] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await createWebsiteRequest({ data: { companyId, kind, domain, services, serviceAreas: areas, leadRouting: routing, migrationNotes: migration, packageId: kind } });
      toast.success("Request submitted — our team will follow up. This is a real fulfillment workflow, not an automatic site builder.");
      setDomain(""); setServices(""); setAreas(""); setRouting(""); setMigration("");
      onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Request failed"); }
    setBusy(false);
  };

  return (
    <>
      <Panel title="Website service">
        <p className="mb-3 text-xs text-muted-foreground">
          Your domain stays yours. A connected or new site routes its quote forms into your StormBuddy leads with attribution and duplicate protection, and can offer Stormy lead capture and appointment requests. SEO redirects and migration needs are recorded below so existing rankings are preserved.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          {WEBSITE_PACKAGES.map((p) => (
            <button key={p.id} type="button" onClick={() => setKind(p.id as "connect" | "build")}
              className={`rounded-md border p-3 text-left text-sm ${kind === p.id ? "border-primary bg-accent" : "border-border"}`}>
              <span className="font-medium">{p.label}</span>
              <span className="ml-2 text-xs text-muted-foreground">{packagePriceLabel(p)}</span>
              <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
            </button>
          ))}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div><Label htmlFor="wr-domain">{kind === "connect" ? "Your current domain" : "Desired domain"}</Label><Input id="wr-domain" placeholder="yourroofing.com" value={domain} onChange={(e) => setDomain(e.target.value)} disabled={!canEdit} /></div>
          <div><Label htmlFor="wr-areas">Service areas</Label><Input id="wr-areas" placeholder="Dallas, Fort Worth, Plano…" value={areas} onChange={(e) => setAreas(e.target.value)} disabled={!canEdit} /></div>
          <div className="md:col-span-2"><Label htmlFor="wr-services">Services to feature</Label><Textarea id="wr-services" rows={2} value={services} onChange={(e) => setServices(e.target.value)} disabled={!canEdit} placeholder="Roof replacement, storm restoration, gutters…" /></div>
          <div className="md:col-span-2"><Label htmlFor="wr-routing">Lead routing</Label><Textarea id="wr-routing" rows={2} value={routing} onChange={(e) => setRouting(e.target.value)} disabled={!canEdit} placeholder="Who should website leads go to? Any phone/email notifications?" /></div>
          <div className="md:col-span-2"><Label htmlFor="wr-migration">Migration / SEO notes</Label><Textarea id="wr-migration" rows={2} value={migration} onChange={(e) => setMigration(e.target.value)} disabled={!canEdit} placeholder="Existing pages that must redirect, current provider, content to keep…" /></div>
        </div>
        <Button className="mt-3" onClick={submit} disabled={busy || !canEdit}>Submit request</Button>
      </Panel>
      <Panel title={`Your requests (${requests.length})`}>
        {requests.length === 0 && <p className="text-sm text-muted-foreground">No website requests yet.</p>}
        <ul className="space-y-2">
          {requests.map((r) => (
            <li key={r.id} className="rounded-md border border-border p-3 text-sm">
              <span className="font-medium">{r.kind === "connect" ? "Connect existing site" : "Build / rebuild site"}</span>
              {r.domain && <span className="ml-2 text-muted-foreground">{r.domain}</span>}
              <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs">{r.status.replace("_", " ")}</span>
              <span className="ml-2 text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</span>
              {r.quoted_price_cents != null && <span className="ml-2 text-xs font-medium">Quoted ${(r.quoted_price_cents / 100).toFixed(2)}</span>}
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
