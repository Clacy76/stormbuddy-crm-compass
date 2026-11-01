import { type LucideIcon } from "lucide-react";

export function MetricRow({ items }: { items: { label: string; value: string | number; icon: LucideIcon; tone?: string }[] }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{items.map(({ label, value, icon: Icon, tone = "text-ink-primary bg-primary/10" }) => <div key={label} className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card p-4"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="h-5 w-5" /></span><div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 font-display text-2xl font-bold text-foreground">{value}</p></div></div>)}</div>;
}
export function DemoNotice({ children = "Fictional demo data. Changes stay in this session and reset on reload." }: { children?: React.ReactNode }) {
  return <p className="flex flex-wrap items-center gap-2 border-l-2 border-primary bg-primary/5 px-3 py-2 text-xs text-muted-foreground"><span className="font-semibold text-ink-primary">DEMO</span>{children}</p>;
}