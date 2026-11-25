import { useMemo, useState } from "react";
import { Ban, ExternalLink, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AVAILABILITY_LABELS, FEATURE_CATALOG, FEATURE_CATEGORY_NAMES, FEATURE_INVENTORY_REVIEWED, KNOWN_LIMITS, RELEASE_LABELS, type FeatureAvailability } from "@/lib/feature-catalog";

const badgeVariant: Record<FeatureAvailability, "success" | "secondary" | "warning" | "outline"> = {
  built: "success",
  review: "secondary",
  setup: "warning",
  limited: "outline",
};

export function FeatureInventory() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All areas");
  const [availability, setAvailability] = useState("all");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return FEATURE_CATALOG.filter((feature) =>
      (category === "All areas" || feature.category === category)
      && (availability === "all" || feature.availability === availability)
      && (!needle || `${feature.name} ${feature.description} ${feature.category} ${feature.note ?? ""}`.toLowerCase().includes(needle)),
    );
  }, [availability, category, query]);
  const grouped = useMemo(() => FEATURE_CATEGORY_NAMES.map((name) => ({ name, features: filtered.filter((feature) => feature.category === name) })).filter((group) => group.features.length), [filtered]);

  return (
    <Card id="feature-inventory">
      <CardHeader>
        <CardTitle className="text-base">Current feature inventory</CardTitle>
        <p className="text-sm text-muted-foreground">
          {FEATURE_CATALOG.length} implemented or visible capabilities reviewed {FEATURE_INVENTORY_REVIEWED}. Built in means the CRM path exists; it does not mean an outside provider is connected. Preview-code items need an authorized publish before they appear on the live site.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_220px_210px]">
          <label className="relative">
            <span className="sr-only">Search all features</span>
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search features, tools or limitations…" className="pl-9" />
          </label>
          <label>
            <span className="sr-only">Filter by feature area</span>
            <select aria-label="Filter by feature area" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option>All areas</option>
              {FEATURE_CATEGORY_NAMES.map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by availability</span>
            <select aria-label="Filter by availability" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={availability} onChange={(event) => setAvailability(event.target.value)}>
              <option value="all">All availability states</option>
              {Object.entries(AVAILABILITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs text-muted-foreground" aria-live="polite">Showing {filtered.length} of {FEATURE_CATALOG.length} capabilities.</p>
        {grouped.map((group, index) => (
          <details key={group.name} className="rounded-lg border border-border" open={Boolean(query) || category !== "All areas" || index === 0}>
            <summary className="cursor-pointer list-none bg-muted/40 px-4 py-3 font-semibold text-ink">
              {group.name} <span className="ml-2 text-xs font-normal text-muted-foreground">{group.features.length}</span>
            </summary>
            <div className="grid gap-3 p-3 lg:grid-cols-2">
              {group.features.map((feature) => (
                <article key={`${feature.category}-${feature.name}`} className="rounded-md border border-border bg-card p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-semibold text-ink">{feature.name}</h3>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant={badgeVariant[feature.availability]}>{AVAILABILITY_LABELS[feature.availability]}</Badge>
                      <Badge variant={feature.release === "preview" ? "info" : "outline"}>{RELEASE_LABELS[feature.release]}</Badge>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{feature.description}</p>
                  <p className="mt-2 text-xs"><span className="font-semibold">Access:</span> {feature.access}</p>
                  {feature.note && <p className="mt-1 text-xs text-warning-ink"><span className="font-semibold">Limit / next step:</span> {feature.note}</p>}
                  {feature.to?.startsWith("/dashboard/plan-builder") ? <span role="link" aria-disabled="true" title="Plan Builder is coming soon" className="mt-2 inline-flex cursor-not-allowed items-center gap-1 text-xs font-semibold text-muted-foreground"><Ban className="h-3 w-3" aria-hidden="true" />Coming Soon</span> : feature.to && <a href={feature.to} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-ink-primary underline underline-offset-2">Open related screen<ExternalLink className="h-3 w-3" /></a>}
                </article>
              ))}
            </div>
          </details>
        ))}
        {!filtered.length && <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No capabilities match those filters. Clear the search or choose another area.</p>}
        <details className="rounded-lg border border-warning/40 bg-warning/5 p-4">
          <summary className="cursor-pointer font-semibold text-warning-ink">Important boundaries and unfinished external handoffs</summary>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            {KNOWN_LIMITS.map((limit) => <li key={limit} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-warning" />{limit}</li>)}
          </ul>
        </details>
      </CardContent>
    </Card>
  );
}
