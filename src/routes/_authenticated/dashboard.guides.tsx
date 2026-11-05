import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Download, ExternalLink, FileText, Image } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

/** Fetch the PDF same-origin (works inside the preview frame and on the live site), then save or open it. */
async function getPdf(file: string, open: boolean) {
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
      { name: "description", content: "Download the StormBuddy manual, feature list, diagnostic report and the illustrated screen guide." },
      { property: "og:title", content: "Guides & Downloads — StormBuddy" },
      { property: "og:description", content: "Download the StormBuddy manual, feature list, diagnostic report and the illustrated screen guide." },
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
    file: "StormBuddy_Commercial_Roofing_Guide.pdf",
    title: "Commercial Roofing Guide",
    blurb: "New Nov 5, 2026: step-by-step screenshots of properties, buildings, roof sections, takeoff and draft proposals.",
    bullets: ["Property > buildings > roof sections", "Takeoff math, assumptions and overrides", "Draft proposal, QXO status and what isn't ready yet"],
    pages: "6 pages",
    size: "3.2 MB",
    icon: Image,
  },
  {
    file: "StormBuddy_Sales_Rep_Manual.pdf",
    title: "Sales Rep Manual",
    blurb: "How a salesperson works StormBuddy day to day, with screenshots.",
    bullets: ["Daily workflow: find storm homes → lead → inspect → measure → propose → get paid", "Every sales screen explained step by step", "My Pay, goals and quick answers", "New: Commercial Roofing chapter with screenshots"],
    pages: "16 pages",
    size: "4.5 MB",
    icon: BookOpen,
  },
  {
    file: "StormBuddy_Owner_Manual.pdf",
    title: "Owner Manual",
    blurb: "How a roofing company owner sets up and runs the business in StormBuddy.",
    bullets: ["Team, roles and permissions", "Sales, documents, jobs, supplements, money and customers", "New: Commercial Roofing chapter with screenshots", "What isn't finished yet"],
    pages: "30 pages",
    size: "7.0 MB",
    icon: BookOpen,
  },
  {
    file: "StormBuddy_Super_Admin_Manual.pdf",
    title: "Super Admin Manual",
    blurb: "For StormBuddy founders and partners: platform map, access rules, money flows and go-live checklist.",
    bullets: ["How company data is kept separate", "Connected systems and roles", "Workflows, governance and open items"],
    pages: "6 pages",
    size: "0.4 MB",
    icon: BookOpen,
  },
  {
    file: "StormBuddy_Manual_and_Diagnostic.pdf",
    title: "Manual, Feature List & Diagnostic",
    blurb: "The short how-to-use guide, every feature by area, and a health check of the whole app.",
    bullets: [
      "Part 1 — Getting started: signing in, roles, where things live",
      "Part 2 — Full feature list by area, from Command Center to Admin",
      "Part 3 — Diagnostic: automatic checks, pages opened, what still isn't finished",
    ],
    pages: "5 pages",
    size: "62 KB",
    icon: FileText,
  },
  {
    file: "StormBuddy_Screen_Guide_and_Glossary.pdf",
    title: "Complete Screen Guide & Feature Breakdown",
    blurb: "Updated Nov 4, 2026 with fresh screenshots of every screen, plus the color themes and Spanish switch explained.",
    bullets: [
      "36 fresh screenshots, including 14 color themes and Spanish mode",
      "Grouped by area: getting around, sales, jobs, communications, business management, homeowner side",
      "Ends with what is still open and a glossary",
      "New Nov 5: Commercial Roofing chapter with screenshots",
    ],
    pages: "43 pages",
    size: "7.5 MB",
    icon: Image,
  },
];

function Guides() {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <h1 className="flex items-center gap-2 font-display text-lg font-bold text-ink"><BookOpen className="h-5 w-5 text-ink-primary" />StormBuddy guides</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Everything here is a plain PDF — download it once and it is yours to keep, print or hand to someone else.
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

      <Card>
        <CardHeader><CardTitle className="text-base">Handing these to someone else</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>The screen guide is the bigger one at 3.7 MB, so on a slow connection give it a moment. If your browser asks whether to keep the file, choose keep.</p>
          <p>Both guides say plainly which screens still show practice data, and which features are waiting on something — nothing here pretends to be finished that isn't.</p>
        </CardContent>
      </Card>
    </div>
  );
}
