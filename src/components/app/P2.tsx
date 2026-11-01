import { useEffect, useState } from "react";

export function useStored<T>(key: string, seed: T) {
  const [value, setValue] = useState<T>(seed);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) setValue(JSON.parse(raw) as T); } catch { /* keep seed */ }
    setReady(true);
  }, [key]);
  useEffect(() => { if (ready) localStorage.setItem(key, JSON.stringify(value)); }, [key, value, ready]);
  return [value, setValue] as const;
}

export function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-extrabold text-ink">{value}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

export function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-display text-sm font-bold text-ink">{title}</p>{action}</div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function PageHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <h2 className="font-display text-xl font-bold text-ink">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{sub} <span className="font-semibold">Sample data.</span></p>
    </div>
  );
}

export const pct = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)}%`);

export function Restricted({ what }: { what: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-6 text-center">
      <p className="font-display text-lg font-bold text-ink">Restricted</p>
      <p className="mt-1 text-sm text-muted-foreground">Your role doesn't have access to {what}. Ask your company owner if you need it.</p>
    </div>
  );
}
