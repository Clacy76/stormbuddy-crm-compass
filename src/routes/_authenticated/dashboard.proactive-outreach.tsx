import { useEffect, useRef, useState } from "react";
import { ClientOnly, Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Bot, Download, FolderOpen, ImagePlus, Loader2, MapPin, Palette, Plus, RotateCcw, Save, Send, Square, Trash2, Type } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { CollapseSection } from "@/components/app/CollapseSection";
import { OutreachProof, useProofImages } from "@/components/app/OutreachProof";
import { useCompany } from "@/lib/company";
import { getMarketingState } from "@/lib/marketing.functions";
import { invoiceLogoBytesMatchType, invoiceLogoFileError } from "@/lib/invoice-branding";
import { REVIEW_CHECKS, REVIEW_CHECK_LABELS } from "@/lib/stormy-marketing";
import { shareDocument } from "@/lib/mobile";
import { supabase } from "@/integrations/supabase/client";
import { canvasMeasure, prepareImage, proofPdf } from "@/lib/outreach-render";
import {
  BLANK, MAX_DRAFTS, RATES, SIZES, TEMPLATES, applyTemplate, areaName, artworkFileError, dollars, elementName, estimateCost, newMailer, parseOutreachSearch, readStore, suggestCopy, templateFor, territoryFromSearch, validateMailer, writeStore,
  type Copy, type El, type Mailer, type OutreachDraft, type Side, type SizeId, type TemplateId, type Territory,
} from "@/lib/outreach";

export const Route = createFileRoute("/_authenticated/dashboard/proactive-outreach")({
  head: () => ({ meta: [
    { title: "Proactive Outreach | StormBuddy CRM" },
    { name: "description", content: "Pick a territory, design a two-sided roofing postcard and download a sample proof." },
    { property: "og:title", content: "Proactive Outreach | StormBuddy CRM" },
    { property: "og:description", content: "Territory-first postcard planning for roofing companies." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: parseOutreachSearch,
  component: ProactiveOutreach,
});

function ProactiveOutreach() {
  const { active, userId } = useCompany();
  return <ClientOnly fallback={<p className="text-sm text-muted-foreground">Loading Proactive Outreach…</p>}><Workspace key={`${active.companyId}:${userId}`} /></ClientOnly>;
}

/** Colors and logo the company already saved in Marketing Center and invoice branding. Read only. */
async function savedBrand(companyId: string): Promise<Partial<Mailer["brand"]>> {
  const out: Partial<Mailer["brand"]> = {};
  const [marketing, branding] = await Promise.all([
    getMarketingState({ data: { companyId } }).catch(() => null),
    supabase.from("company_branding").select("logo_path").eq("company_id", companyId).maybeSingle(),
  ]);
  if (/^#[0-9a-f]{6}$/i.test(marketing?.brand?.brand_color ?? "")) out.primary = marketing!.brand.brand_color;
  if (branding.data?.logo_path) {
    try {
      const { data } = await supabase.storage.from("company-branding").createSignedUrl(branding.data.logo_path, 300);
      if (data) out.logo = (await prepareImage(await (await fetch(data.signedUrl)).blob(), 700, "image/png")).url;
    } catch { /* The company name is shown until a logo is uploaded here. */ }
  }
  return out;
}

const FROM: Record<Territory["source"], string> = { knock: "Selected storm area", saved: "Saved canvassing list", search: "City, ZIP or state search", map: "Map selection" };
const PROMPTS = ["Inspection postcard for this neighborhood", "Commercial roof survey for property managers", "Introduce our crew to new neighbors", "Seasonal checkup reminder"];
const sampleBrand = (companyName: string, brand: Partial<Mailer["brand"]> = {}): OutreachDraft => ({ id: crypto.randomUUID(), name: "Untitled mailer", status: "working", updatedAt: new Date().toISOString(), territory: null, quantity: "1000", checks: [], mailer: newMailer(companyName, brand) });

function Workspace() {
  const { active, userId } = useCompany();
  const brand = useQuery({ queryKey: ["outreach-brand", active.companyId], queryFn: () => savedBrand(active.companyId), staleTime: 10 * 60_000, retry: false });
  const [stored] = useState(() => readStore(localStorage, active.companyId, userId));
  if (!stored.working && brand.isPending) return <p className="text-sm text-muted-foreground">Loading your company brand…</p>;
  return <Studio initial={stored.working ?? sampleBrand(active.name, brand.data ?? {})} saved={stored.drafts} brand={brand.data ?? {}} />;
}

function Studio({ initial, saved, brand }: { initial: OutreachDraft; saved: OutreachDraft[]; brand: Partial<Mailer["brand"]> }) {
  const { active, userId } = useCompany();
  const search = Route.useSearch(), navigate = Route.useNavigate();
  const review = search.view === "review";
  const go = (next: "design" | "review") => { void navigate({ to: ".", search: next === "review" ? { view: "review" } : {}, resetScroll: true }); };
  const [draft, setDraft] = useState<OutreachDraft>(() => { const t = territoryFromSearch(search); return t ? { ...initial, territory: t } : initial; });
  const [drafts, setDrafts] = useState(saved);
  const [side, setSide] = useState<Side>("front");
  const [tab, setTab] = useState<"templates" | "own" | "stormy">(initial.mailer.template === "blank" ? "own" : "templates");
  const [selected, setSelected] = useState<string | null>(null);
  const [guides, setGuides] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const m = draft.mailer, images = useProofImages(m);
  const patch = (p: Partial<OutreachDraft>) => setDraft((d) => ({ ...d, status: "working", ...p }));
  const mail = (fn: (m: Mailer) => Mailer) => setDraft((d) => ({ ...d, status: "working", mailer: fn(d.mailer) }));
  const setCopy = (k: keyof Copy, v: string) => mail((x) => ({ ...x, copy: { ...x.copy, [k]: v } }));
  const setBrand = (p: Partial<Mailer["brand"]>) => mail((x) => ({ ...x, brand: { ...x.brand, ...p } }));
  const setEl = (next: El) => mail((x) => ({ ...x, elements: x.elements.map((e) => (e.id === next.id ? next : e)) }));

  // The handed-over area is now in the draft, so drop it from the address: a reload must not undo a later choice.
  useEffect(() => { if (search.lat != null) void navigate({ to: ".", search: review ? { view: "review" } : {}, replace: true, resetScroll: false }); }, [search.lat, navigate, review]);
  const warned = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => {
      if (writeStore(localStorage, active.companyId, userId, { working: draft, drafts })) { warned.current = false; return; }
      if (!warned.current) { warned.current = true; toast.error("This device is out of room for drafts. Remove a saved draft or use smaller artwork."); }
    }, 500);
    return () => clearTimeout(t);
  }, [draft, drafts, active.companyId, userId]);

  const pickTemplate = (id: TemplateId) => { mail((x) => applyTemplate(x, id)); setSelected(null); };
  const ask = (value: string) => {
    if (value.trim().length < 3) { toast.error("Tell Stormy what the postcard is for."); return; }
    const s = suggestCopy(value, draft.territory?.place ?? null);
    mail((x) => ({ ...applyTemplate(x, s.template), copy: s.copy, base: s.copy })); setTab("stormy"); setSide("front"); setSelected(null);
    setNote(`${s.matched ? `Used the ${templateFor(s.template).name} layout` : "No close match, so the Storm inspection layout was used"}${draft.territory && areaName(draft.territory.place) ? ` and added ${areaName(draft.territory.place)}` : ""}.`);
  };
  const upload = async (file: File | undefined, kind: "art" | "logo") => {
    if (!file) return;
    const error = kind === "art" ? artworkFileError(file) : file.type === "image/webp" ? "Choose a PNG or JPEG image." : invoiceLogoFileError(file);
    if (error) { toast.error(error); return; }
    if (!invoiceLogoBytesMatchType(new Uint8Array(await file.slice(0, 12).arrayBuffer()), file.type)) { toast.error("That file isn't really a PNG or JPEG image."); return; }
    try {
      if (kind === "art") { const a = await prepareImage(file, 2000, "image/jpeg"); mail((x) => ({ ...x, art: a.url, artPx: a.px, elements: x.elements.some((e) => e.type === "photo") ? x.elements : [...x.elements.slice(0, 1), { id: "photo", side: "front", type: "photo", x: 3.4, y: 0, w: 2.6, h: 2.8 }, ...x.elements.slice(1)] })); toast.success("Artwork added to your preview. It stays on this device."); }
      else { setBrand({ logo: (await prepareImage(file, 700, "image/png")).url }); toast.success("Logo added to your preview. It stays on this device."); }
    } catch { toast.error("That image could not be opened. Try another file."); }
  };
  const issues = images.ready ? validateMailer(m, canvasMeasure) : [];
  const blocks = issues.filter((i) => i.level === "block"), cost = draft.allEligible ? null : estimateCost(draft.quantity);
  const missing = [...(draft.territory ? [] : ["Choose an area in Storm Intelligence & Canvassing."]), ...(cost && !cost.ok ? [cost.error] : []), ...blocks.map((b) => b.message)];
  const saveForReview = () => {
    const others = drafts.filter((d) => d.id !== draft.id);
    if (others.length >= MAX_DRAFTS) { toast.error(`This device keeps ${MAX_DRAFTS} drafts. Delete one first.`); return; }
    const next: OutreachDraft = { ...draft, status: "needs_review", updatedAt: new Date().toISOString(), name: draft.name.trim() || "Untitled mailer" };
    if (!writeStore(localStorage, active.companyId, userId, { working: next, drafts: [next, ...others] })) { toast.error("This device is out of room for drafts. Remove a saved draft or use smaller artwork."); return; }
    setDraft(next); setDrafts([next, ...others]);
    toast.success("Draft saved for review on this device", { description: "Nothing was sent, ordered or charged." });
  };
  const download = async () => {
    setBusy(true);
    try { await shareDocument(await proofPdf(m, images), `outreach-sample-proof-${m.size}.pdf`); toast.success("Sample proof ready", { description: "Marked SAMPLE on both sides. Not for production." }); }
    catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) toast.error("The proof could not be made. Try again."); }
    setBusy(false);
  };

  return <div className="space-y-6 pb-28">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0"><h2 className="text-3xl font-extrabold">Proactive Outreach</h2><p className="text-muted-foreground">Design a postcard for the area you selected. Nothing is sent, ordered or charged.</p></div>
      <Button asChild variant="outline" className="h-auto min-h-9 whitespace-normal"><Link to="/dashboard/storm"><ArrowLeft />Back to Storm Intelligence & Canvassing</Link></Button>
    </div>
    <Card>
      <CardHeader className="pb-2"><CardTitle className="flex flex-wrap items-center gap-2 text-base"><MapPin className="h-5 w-5 text-ink-primary" />{draft.territory ? <>Selected area: {draft.territory.place}</> : "No area selected"}
        <Button asChild size="sm" variant="outline" className="ml-auto"><Link to="/dashboard/storm">{draft.territory ? "Change area" : "Choose an area"}</Link></Button></CardTitle></CardHeader>
      <CardContent className="grid gap-4 text-sm md:grid-cols-2">
        <div className="space-y-2"><p className="text-xs text-muted-foreground">{draft.territory ? `${FROM[draft.territory.source]}. ` : "Pick a storm area or saved list, or search a city, ZIP or state. "}No address count is available yet.</p>
          <RadioGroup aria-label="How many postcards" value={draft.allEligible ? "all" : "max"} onValueChange={(v) => patch({ allEligible: v === "all" })}>
            <div className="flex flex-wrap items-center gap-2"><RadioGroupItem id="o-max" value="max" /><Label htmlFor="o-max">Up to</Label><Input aria-label="Requested pieces" aria-invalid={cost ? !cost.ok : undefined} inputMode="numeric" className="h-8 w-24" maxLength={9} disabled={!!draft.allEligible} value={draft.quantity} onChange={(e) => patch({ quantity: e.target.value })} /><span>pieces</span></div>
            <div className="flex items-center gap-2"><RadioGroupItem id="o-all" value="all" /><Label htmlFor="o-all">All eligible addresses</Label></div>
          </RadioGroup></div>
        <div className="space-y-1">{cost && !cost.ok ? <p role="alert" className="font-semibold text-destructive">{cost.error}</p> : <p className="text-lg font-extrabold">{cost ? `${dollars(cost.totalCents)} estimated total` : "Total not known yet"}</p>}
          <p>Illustrative print + postage $0.{RATES.printCents} each, Storm Buddy $0.{RATES.softwareCents} each.</p>
          <p className="text-xs text-muted-foreground">Requested quantity is an estimate; provider verification required. Not a quote or charge.</p></div>
      </CardContent>
    </Card>

    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {!review && <Card role="region" aria-label="Edit mailer" className="order-2 flex min-w-0 flex-col gap-3 p-4 lg:order-1">
        <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">Card size</span>{(Object.keys(SIZES) as SizeId[]).map((s) => <Button key={s} size="sm" aria-pressed={m.size === s} variant={m.size === s ? "default" : "outline"}  onClick={() => mail((x) => ({ ...x, size: s }))}>{SIZES[s].label}</Button>)}</div>
        <CollapseSection title="Wording"><div className="grid gap-3">
          {(side === "front" ? [["headline", "Headline", 120], ["cta", "Call to action", 60], ["eyebrow", "Small heading", 60]] as const : [["backHeadline", "Back headline", 100], ["fine", "Fine print", 160]] as const).map(([k, label, max]) => <div key={k}><Label htmlFor={`o-${k}`}>{label}</Label><Input id={`o-${k}`} value={m.copy[k]} maxLength={max} onChange={(e) => setCopy(k, e.target.value)} /></div>)}
          {side === "front" ? <div><Label htmlFor="o-points">Service list, one per line</Label><Textarea id="o-points" rows={3} maxLength={200} value={m.copy.points} onChange={(e) => setCopy("points", e.target.value)} /></div>
            : <div><Label htmlFor="o-body">Message</Label><Textarea id="o-body" rows={5} maxLength={400} value={m.copy.body} onChange={(e) => setCopy("body", e.target.value)} /></div>}
          <p className="text-xs text-muted-foreground">Showing the {side} wording. Switch sides above the card to edit the {side === "front" ? "back" : "front"}.</p>
        </div></CollapseSection>
        <CollapseSection title="Company brand"><div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="o-company">Company name</Label><Input id="o-company" maxLength={80} value={m.brand.company} onChange={(e) => setBrand({ company: e.target.value })} /></div>
          <div><Label htmlFor="o-phone">Phone on the card</Label><Input id="o-phone" type="tel" maxLength={30} placeholder="Your phone number" value={m.brand.phone} onChange={(e) => setBrand({ phone: e.target.value })} /></div>
          {([["primary", "Main color"], ["accent", "Highlight color"]] as const).map(([k, label]) => <div key={k}><Label htmlFor={`o-${k}`}>{label}</Label><Input id={`o-${k}`} type="color" className="h-10 p-1" value={m.brand[k]} onChange={(e) => setBrand({ [k]: e.target.value })} /></div>)}
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2"><FileButton label={m.brand.logo ? "Replace logo" : "Upload logo"} onFile={(f) => void upload(f, "logo")} />{brand.logo && m.brand.logo !== brand.logo && <Button size="sm" variant="outline" onClick={() => setBrand({ logo: brand.logo ?? null })}>Use saved company logo</Button>}{m.brand.logo && <Button size="sm" variant="ghost" onClick={() => setBrand({ logo: null })}>Remove logo</Button>}
            {!m.brand.logo && <p className="w-full text-xs text-muted-foreground">No logo yet, so your company name is shown in its place.</p>}</div>
        </div></CollapseSection>
        <CollapseSection title="Artwork and pieces"><div className="space-y-3">
          <div className="flex flex-wrap gap-2"><FileButton label={m.art ? "Replace artwork" : "Upload artwork"} onFile={(f) => void upload(f, "art")} />{m.art && <Button size="sm" variant="outline" onClick={() => mail((x) => ({ ...x, art: null, artPx: 0 }))}>Use sample photo</Button>}
            <Button size="sm" variant="outline" onClick={() => { const id = `t-${Date.now()}`; mail((x) => ({ ...x, elements: [...x.elements, { id, side, type: "text", text: "New text", size: 16, color: "ink", weight: 700, x: 0.5, y: 0.6, w: 2, h: 0.4 }] })); setSelected(id); }}><Type />Add text</Button>
            <Button size="sm" variant="outline" onClick={() => { const id = `s-${Date.now()}`; mail((x) => { const at = Math.max(0, x.elements.findIndex((e) => e.side === side && e.type !== "shape" && e.type !== "photo")); return { ...x, elements: [...x.elements.slice(0, at), { id, side, type: "shape", fill: "accent", x: 0.5, y: 0.5, w: 1.6, h: 0.5 }, ...x.elements.slice(at)] }; }); setSelected(id); }}><Square />Add color block</Button></div>
          <p className="text-xs text-muted-foreground">PNG or JPEG, up to 10 MB. Files stay on this device and are not uploaded.</p>
          <Selected m={m} id={selected} onChange={setEl} onDelete={(id) => { mail((x) => ({ ...x, elements: x.elements.filter((e) => e.id !== id) })); setSelected(null); }} />
          <Button size="sm" variant="ghost" onClick={() => { mail((x) => ({ ...x, elements: templateFor(x.template).elements.map((e) => ({ ...e })) })); setSelected(null); }}><RotateCcw />Reset layout</Button>
        </div></CollapseSection>
      </Card>}
      {review && <Card role="region" aria-label="Review" className="order-2 flex min-w-0 flex-col gap-3 p-4 lg:order-1">
        <h3 className="text-base font-semibold">Review before you save</h3>
        <div><Label htmlFor="o-name">Draft name</Label><Input id="o-name" maxLength={120} value={draft.name} onChange={(e) => patch({ name: e.target.value })} /></div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Territory</dt><dd className="font-semibold">{draft.territory ? draft.territory.place : "Not chosen"}</dd>
          <dt className="text-muted-foreground">Card</dt><dd className="font-semibold">{SIZES[m.size].label}, two sides, ⅛ in bleed</dd>
          <dt className="text-muted-foreground">Requested</dt><dd className="font-semibold">{!cost ? "All eligible addresses" : cost.ok ? `Up to ${cost.quantity.toLocaleString("en-US")} pieces` : "Enter a quantity"}</dd>
          <dt className="text-muted-foreground">Print and postage</dt><dd>{cost?.ok ? `${cost.quantity.toLocaleString("en-US")} × $0.${RATES.printCents} = ${dollars(cost.quantity * RATES.printCents)}` : `$0.${RATES.printCents} each`}</dd>
          <dt className="text-muted-foreground">Storm Buddy</dt><dd>{cost?.ok ? `${cost.quantity.toLocaleString("en-US")} × $0.${RATES.softwareCents} = ${dollars(cost.quantity * RATES.softwareCents)}` : `$0.${RATES.softwareCents} each`}</dd>
          <dt className="font-semibold">Estimated total</dt><dd className="text-lg font-extrabold">{cost?.ok ? dollars(cost.totalCents) : "Not known yet"}</dd>
        </dl>
        <p className="text-xs text-muted-foreground">Illustrative rates only. This is not a quote and nothing is charged. Quantity is a request, not a verified address count; provider verification required.</p>
        <fieldset className="space-y-2 border-t border-border pt-3"><legend className="sr-only">Review checks</legend><p className="text-sm font-semibold">Marketing Center review checks</p>{REVIEW_CHECKS.map((c) => <label key={c} className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={draft.checks.includes(c)} onCheckedChange={(v) => patch({ checks: v ? [...draft.checks, c] : draft.checks.filter((x) => x !== c) })} />{REVIEW_CHECK_LABELS[c]}</label>)}</fieldset>
        {missing.length > 0 && <ul role="alert" className="list-disc space-y-1 rounded-md border border-destructive/50 bg-destructive/5 py-2 pl-7 pr-3 text-sm">{missing.map((x) => <li key={x}>{x}</li>)}</ul>}
        <Button size="lg" className="h-auto min-h-11 whitespace-normal" disabled={missing.length > 0 || !images.ready} onClick={saveForReview}><Save />Save draft for review</Button>
        <Button size="lg" variant="outline" disabled={busy || !images.ready || blocks.length > 0} onClick={() => void download()}>{busy ? <Loader2 className="animate-spin" /> : <Download />}Download sample proof (PDF)</Button>
        <p className="text-xs text-muted-foreground">{draft.status === "needs_review" ? "Saved. Waiting for review. " : ""}Drafts stay on this device for your login in {active.name}. Printing and mailing come later, once a print provider is connected. <Link to="/dashboard/marketing" className="font-medium text-ink-primary underline">Open Marketing Center</Link></p>
      </Card>}

      <Card role="region" aria-label="Mailer preview" className="order-1 flex min-w-0 flex-col gap-3 p-4 lg:order-2">
        {!review && <>
          <Tabs value={tab} onValueChange={(v) => { const id = v as typeof tab; setTab(id); if (id === "own" && m.template !== "blank") { pickTemplate("blank"); setSide("front"); } if (id === "templates" && m.template === "blank") pickTemplate("inspection"); }}><TabsList className="grid h-auto w-full grid-cols-3">{([["templates", "Templates"], ["own", "Design your own"], ["stormy", "Ask Stormy"]] as const).map(([id, label]) => <TabsTrigger key={id} value={id} className="whitespace-normal">{label}</TabsTrigger>)}</TabsList></Tabs>
          {tab !== "own" && <form className="flex items-center gap-1 rounded-md border border-input bg-background p-1" onSubmit={(e) => { e.preventDefault(); ask(prompt); }}><Bot aria-hidden className="ml-2 h-5 w-5 shrink-0 text-muted-foreground" /><Input aria-label="Ask Stormy for a postcard" className="min-w-0 border-0 bg-transparent shadow-none" maxLength={200} placeholder="Stormy, create an inspection postcard for this neighborhood" value={prompt} onChange={(e) => setPrompt(e.target.value)} /><Button type="submit" size="icon" aria-label="Suggest a postcard" className="shrink-0"><Send /></Button></form>}
          {tab === "templates" && <div className="grid grid-cols-3 gap-2 xl:grid-cols-6">{TEMPLATES.map((t) => <TemplateThumb key={t.id} id={t.id} name={t.name} mailer={m} active={m.template === t.id} onPick={() => { pickTemplate(t.id); setSide("front"); }} />)}</div>}
          {tab === "own" && <p className="flex items-start gap-2 text-sm text-muted-foreground"><Palette className="mt-0.5 h-4 w-4 shrink-0" />{BLANK.use} Tap a piece on the card, then drag it or pull its corner. Add text, blocks and your own artwork in the edit panel.</p>}
          {tab === "stormy" && <div className="space-y-2"><div className="flex flex-wrap gap-1.5">{PROMPTS.map((p) => <Button key={p} size="sm" variant="outline" className="h-auto min-h-8 whitespace-normal text-left" onClick={() => { setPrompt(p); ask(p); }}>{p}</Button>)}</div><p role="status" className="text-xs text-muted-foreground"><strong className="text-foreground">Suggested wording from built-in rules, not AI.</strong> {note || "Pick a prompt or type your own."} Check every line before using it.</p></div>}
        </>}
        <div className="flex flex-wrap items-center gap-2">
          {!review ? <div role="group" aria-label="Card side" className="flex gap-1">{(["front", "back"] as const).map((s) => <Button key={s} size="sm" variant={side === s ? "default" : "outline"} aria-pressed={side === s}  onClick={() => { setSide(s); setSelected(null); }}>{s === "front" ? "Front" : "Back"}</Button>)}</div> : <h3 className="text-base font-semibold">{SIZES[m.size].label} proof</h3>}
          <label className="ml-auto flex items-center gap-2 text-sm"><Checkbox checked={guides} onCheckedChange={(v) => setGuides(v === true)} />Show trim and safe area</label>
        </div>
        {!review ? <OutreachProof mailer={m} side={side} images={images} guides={guides} label={`${templateFor(m.template).name} postcard, ${side}`} selected={selected} onSelect={setSelected} onChange={setEl} />
          : <div className="grid gap-4">{(["front", "back"] as const).map((s) => <figure key={s}><figcaption className="mb-1 text-sm font-semibold">{s === "front" ? "Front" : "Back"}</figcaption><OutreachProof mailer={m} side={s} images={images} guides={guides} watermark label={`Sample proof, ${s}`} /></figure>)}</div>}
        <p className="text-xs text-muted-foreground">{m.art ? "Your artwork, on this device only." : m.elements.some((e) => e.type === "photo") ? "Sample photo, replace it with your own." : "No photo in this layout."} The QR code is a demo that opens nothing.{guides ? " Red line: trim. Dashed green line: safe area." : ""}</p>
        {issues.length > 0 && <ul aria-label="Design checks" className="space-y-1 text-sm">{issues.map((i) => <li key={i.message} className={i.level === "block" ? "font-semibold text-destructive" : "text-muted-foreground"}>{i.level === "block" ? "Fix: " : "Note: "}{i.message}</li>)}</ul>}
        <Button size="lg" variant={review ? "outline" : "default"} className="h-auto min-h-11 whitespace-normal" onClick={() => go(review ? "design" : "review")}>{review ? <><ArrowLeft />Back to design</> : <>Review artwork & pricing<ArrowRight /></>}</Button>
      </Card>
    </div>

    {drafts.length > 0 && <CollapseSection title={`Drafts on this device (${drafts.length})`}><ul className="divide-y divide-border">{drafts.map((d) => <li key={d.id} className="flex flex-wrap items-center gap-2 py-2 text-sm"><div className="min-w-0 flex-1 basis-48"><p className="truncate font-semibold">{d.name}</p><p className="text-xs text-muted-foreground">Needs review · {templateFor(d.mailer.template).name} · {d.territory?.place ?? "No territory"} · {new Date(d.updatedAt).toLocaleString()}</p></div>
      <Button size="sm" variant="outline" onClick={() => { setDraft(d); setTab(d.mailer.template === "blank" ? "own" : "templates"); setSelected(null); go("design"); }}><FolderOpen />Open</Button><Button size="icon" variant="ghost" aria-label={`Delete ${d.name}`} onClick={() => { setDrafts((p) => p.filter((x) => x.id !== d.id)); toast.success("Draft deleted from this device"); }}><Trash2 /></Button></li>)}</ul>
      <Button size="sm" variant="outline" className="mt-2" onClick={() => { setDraft({ ...sampleBrand(active.name, { ...brand, phone: m.brand.phone }), territory: draft.territory }); setTab("templates"); setSelected(null); go("design"); }}><Plus />Start a new mailer</Button></CollapseSection>}
  </div>;
}

function TemplateThumb({ id, name, mailer, active, onPick }: { id: TemplateId; name: string; mailer: Mailer; active: boolean; onPick: () => void }) {
  const base = mailer.template === "blank" ? { ...mailer, copy: templateFor("blank").copy } : mailer;
  const m = active ? mailer : { ...applyTemplate(base, id), copy: templateFor(id).copy }, images = useProofImages(m);
  return <button type="button" aria-pressed={active} aria-label={`${name} layout`} onClick={onPick} className={`min-w-0 rounded-md p-1 text-left focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-secondary text-secondary-foreground ring-2 ring-ring" : "hover:bg-muted"}`}><OutreachProof mailer={m} side="front" images={images} width={330} label="" /><span className="mt-1 block text-xs font-semibold leading-tight">{name}</span></button>;
}

function FileButton({ label, onFile }: { label: string; onFile: (f: File | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return <><input ref={input} type="file" accept="image/png,image/jpeg" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} /><Button size="sm" variant="outline" onClick={() => input.current?.click()}><ImagePlus />{label}</Button></>;
}

function Selected({ m, id, onChange, onDelete }: { m: Mailer; id: string | null; onChange: (e: El) => void; onDelete: (id: string) => void }) {
  const e = m.elements.find((x) => x.id === id);
  if (!e) return <p className="text-sm">Tap a piece on the card to move, resize or remove it.</p>;
  const sized = e.type === "text" || e.type === "points";
  return <div className="space-y-2 rounded-md border border-border p-3"><p className="text-sm font-semibold">{elementName(e)}</p>
    {e.type === "text" && !e.field && <div><Label htmlFor="o-text">Text</Label><Input id="o-text" maxLength={400} value={e.text ?? ""} onChange={(ev) => onChange({ ...e, text: ev.target.value })} /></div>}
    {sized && <div><Label htmlFor="o-size">Largest text size</Label><Input id="o-size" type="range" min={6} max={60} value={e.size ?? 12} onChange={(ev) => onChange({ ...e, size: Number(ev.target.value) })} /></div>}
    {(sized || e.type === "shape") && <div role="group" aria-label="Color" className="flex flex-wrap gap-1">{(e.type === "shape" ? [["primary", "Main"], ["accent", "Highlight"], ["paper", "Paper"], ["white", "White"]] as const : [["ink", "Black"], ["white", "White"], ["primary", "Main"], ["accent", "Highlight"]] as const).map(([t, label]) => { const on = (e.type === "shape" ? e.fill : e.color) === t; return <Button key={t} size="sm" variant={on ? "default" : "outline"} aria-pressed={on}  onClick={() => onChange(e.type === "shape" ? { ...e, fill: t } : { ...e, color: t })}>{label}</Button>; })}</div>}
    <Button size="sm" variant="outline" onClick={() => onDelete(e.id)}><Trash2 />Remove</Button></div>;
}
