import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Download, ExternalLink, FileText, Image } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {isNative,shareDocument} from '@/lib/mobile';
import {toast} from 'sonner';
import { FeatureInventory } from "@/components/app/FeatureInventory";

/** Fetch the PDF same-origin (works inside the preview frame and on the live site), then save or open it. */
async function getPdf(file: string, open: boolean) {
  if(isNative()){try{const r=await fetch(`/docs/${file}`);if(!r.ok)throw new Error();await shareDocument(await r.blob(),file);}catch{toast.error('Document unavailable. Reconnect and try again.');}return;}
  const w = open ? window.open("", "_blank") : null;
  try {
    const res = await fetch(`/docs/${file}`);
    if (!res.ok) throw new Error(String(res.status));
    const url = URL.createObjectURL(new Blob([await res.blob()], { type: "application/pdf" }));
    if (w) w.location.href = url;
    else { const a = document.createElement("a"); a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch {
    if (w) w.close();
    window.location.href = `https://newlook.stormbuddy.co/docs/${file}`;
  }
}

export const Route = createFileRoute("/_authenticated/dashboard/guides")({
  head: () => ({
    meta: [
      { title: "Guides & Downloads — StormBuddy" },
      { name: "description", content: "Download current StormBuddy manuals and search the complete reviewed feature inventory with access and connection notes." },
      { property: "og:title", content: "Guides & Downloads — StormBuddy" },
      { property: "og:description", content: "Download current StormBuddy manuals and search the complete reviewed feature inventory with access and connection notes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Guides,
});

type Doc = {
  file: string;
  title: string;
  blurb: string;
  bullets: string[];
  pages: string;
  size: string;
  icon: typeof BookOpen;
};

const DOCS: Doc[] = [
  {
    file: "StormBuddy_Color_Themes_Guide.pdf",
    title: "Customization & Color Themes",
    blurb: "Updated Nov 20, 2026: all 15 palettes, three dark-mode examples and Workbench captured on the current Command Center.",
    bullets: ["Fresh fictional-sandbox screenshots for every palette", "Modern, Workbench, light and dark appearances", "Per-device settings, Spanish and rearrangeable dashboard panels"],
    pages: "22 pages",
    size: "4.3 MB",
    icon: Image,
  },
  {
    file: "StormBuddy_Commercial_Roofing_Guide.pdf",
    title: "Commercial Roofing Guide",
    blurb: "Updated Nov 20, 2026: properties, buildings, roof sections, auditable takeoffs, proposals and supplier boundaries.",
    bullets: ["Property → buildings → roof sections", "Takeoff assumptions and saved overrides", "Current screenshots and a precise not-included list"],
    pages: "6 pages",
    size: "417 KB",
    icon: Image,
  },
  {
    file: "StormBuddy_Sales_Rep_Manual.pdf",
    title: "Sales Rep Manual",
    blurb: "Updated Nov 20, 2026: the complete day-to-day sales workflow with fresh fictional-data screenshots.",
    bullets: ["Storm homes → lead → inspect → measure → estimate → propose → follow up", "CSV/Excel imports, lead workspace, Plan Builder and Stormy", "Daily Plan, routes, My Pay, goals and support"],
    pages: "14 pages",
    size: "2.8 MB",
    icon: BookOpen,
  },
  {
    file: "StormBuddy_Owner_Manual.pdf",
    title: "Owner Manual",
    blurb: "Updated Nov 20, 2026: 23 owner chapters covering the current CRM, governance, connections and Plan Builder.",
    bullets: ["Command Center, Daily Team Plan, Stormy and weather provenance", "Imports, measurements, estimates, proposals, documents and concept plans", "Jobs, owner-only vendors, money, customers and System Status"],
    pages: "24 pages",
    size: "4.2 MB",
    icon: BookOpen,
  },
  {
    file: "StormBuddy_Super_Admin_Manual.pdf",
    title: "Super Admin Manual",
    blurb: "Updated Nov 20, 2026: platform authority, named administrators, tenant boundaries, sandboxes and release governance.",
    bullets: ["Platform owner versus company-owner authority", "Invitations, lockout protection, phone/support and WishBox administration", "Read-only diagnostics and the go-live checklist"],
    pages: "7 pages",
    size: "329 KB",
    icon: BookOpen,
  },
  {
    file: "StormBuddy_Manual_and_Diagnostic.pdf",
    title: "Manual, Complete Feature List & Diagnostic",
    blurb: "Updated Nov 20, 2026: quick start plus the same 97-capability inventory shown in the searchable list below.",
    bullets: ["Every implemented or visible capability by area", "Access, availability, limitation and live/preview labels", "Current boundaries and how to verify real connection status"],
    pages: "17 pages",
    size: "79 KB",
    icon: FileText,
  },
  {
    file: "StormBuddy_Screen_Guide_and_Glossary.pdf",
    title: "Complete Screen Guide & Feature Breakdown",
    blurb: "Updated Nov 20, 2026: 48 illustrated workflows with current screenshots, access notes and plain-language limits.",
    bullets: ["Command Center, sales, field, operations, money, communications and administration", "Populated lead and Plan Builder examples, plus customer and crew access", "Ends with a glossary and the current unfinished external handoffs"],
    pages: "52 pages",
    size: "9.6 MB",
    icon: Image,
  },
];

function Guides() {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <h1 className="flex items-center gap-2 font-display text-lg font-bold text-ink"><BookOpen className="h-5 w-5 text-ink-primary" />StormBuddy guides</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Download the current PDF manuals, then use the searchable inventory below to find any of the 97 reviewed capabilities.
          If a download does not start, use <span className="font-semibold">Open in a new tab</span> and save from that page.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {DOCS.map((d) => {
          const Icon = d.icon;
          return (
            <Card key={d.file} className="overflow-hidden">
              <CardHeader className="bg-storm text-navy-foreground">
                <CardTitle className="flex items-center gap-2"><Icon className="h-5 w-5" />{d.title}</CardTitle>
                <p className="text-xs text-navy-foreground/75">{d.blurb}</p>
              </CardHeader>
              <CardContent className="space-y-3 p-4">
                <ul className="space-y-1.5 text-sm text-muted-foreground">
                  {d.bullets.map((b) => <li key={b} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{b}</li>)}
                </ul>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{d.pages}</Badge>
                  <Badge variant="secondary">{d.size}</Badge>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="hero" asChild>
                    <a href={`/docs/${d.file}`} download onClick={(e) => { e.preventDefault(); void getPdf(d.file, false); }}><Download className="h-4 w-4" />Download</a>
                  </Button>
                  <Button variant="outline" asChild>
                    <a href={`/docs/${d.file}`} target="_blank" rel="noreferrer" onClick={(e) => { e.preventDefault(); void getPdf(d.file, true); }}><ExternalLink className="h-4 w-4" />Open in a new tab</a>
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <FeatureInventory />

      <Card>
        <CardHeader><CardTitle className="text-base">Handing these to someone else</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>The illustrated screen guide is the largest download at 9.6 MB, so on a slow connection give it a moment. If your browser asks whether to keep the file, choose keep.</p>
          <p>Every guide labels fictional practice screens, preview-only code, review handoffs and outside connections plainly. Static PDFs are a snapshot; use System Status for current account evidence.</p>
        </CardContent>
      </Card>
    </div>
  );
}
