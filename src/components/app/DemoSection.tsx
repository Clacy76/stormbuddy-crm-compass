import { ExternalLink, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DemoNotice, MetricRow } from "@/components/app/CrmUi";

export type DemoRow = { title: string; detail: string; status: string; link?: { label: string; href: string } };

export function DemoSection({ title, intro, metrics, rows, action, external }: {
  external?: { label: string; href: string };
  title: string;
  intro: string;
  metrics: { label: string; value: string | number; icon: LucideIcon }[];
  rows: DemoRow[];
  action: string;
}) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{intro}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {external && (
            <Button asChild variant="outline">
              <a href={external.href} target="_blank" rel="noopener noreferrer">{external.label}<ExternalLink /></a>
            </Button>
          )}
          <Button onClick={() => toast.success(`${action} — demo only, nothing was sent.`)}>{action}</Button>
        </div>
      </div>
      <DemoNotice />
      <MetricRow items={metrics} />
      <div className="divide-y divide-border rounded-lg border border-border bg-card">
        {rows.map((r) => (
          <div key={r.title} className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div className="min-w-0">
              <p className="font-medium text-foreground">{r.title}</p>
              <p className="text-sm text-muted-foreground">{r.detail}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">{r.status}</span>
              {r.link && (
                <Button asChild size="sm" variant="outline">
                  <a href={r.link.href} target="_blank" rel="noopener noreferrer">{r.link.label}<ExternalLink /></a>
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
