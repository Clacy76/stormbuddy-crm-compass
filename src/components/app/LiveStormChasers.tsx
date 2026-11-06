import { ChevronDown, ExternalLink, Radio, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHASER_PROVIDERS } from "@/lib/chaser-providers";
import { Link } from "@tanstack/react-router";
import { usePerms } from "@/lib/dash-role";
import { SEVERE_STREAMING } from "@/lib/severe-streaming";

export function LiveStormChasers() {
  const canSeeIntegrations = usePerms()("integrations") !== "none";
  return <section aria-label="Live Storm Chasers" className="border-t border-border py-4">
    <details className="group">
    <summary className="mb-3 flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden"><h3 className="flex items-center gap-2 text-lg font-bold"><Radio className="h-5 w-5 text-ink-primary" />Live Storm Chasers</h3><span className="flex items-center gap-1 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4" /><span className="rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold text-ink-primary"><span className="group-open:hidden">Click here to view chaser providers</span><span className="hidden group-open:inline">Click to hide</span></span><ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden /></span></summary>
    <p className="mb-3 text-sm text-muted-foreground">Chaser availability and broadcast times are shown by each provider. No verified chaser video or GPS feed is connected to StormBuddy.</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {CHASER_PROVIDERS.map((p) => <article key={p.id} className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-4">
        <h4 className="font-bold">{p.name}</h4>
        {p.id === SEVERE_STREAMING.providerId && <p className="mt-1 text-xs font-bold text-ink-primary">Priority provider · SevereStreaming API</p>}
        <p className="mt-2 flex-1 text-xs text-muted-foreground">{p.note}</p>
        <dl className="my-3 space-y-1 text-xs"><div><dt className="inline font-semibold">In-app video: </dt><dd className="inline">Awaiting provider approval</dd></div><div><dt className="inline font-semibold">Chaser GPS: </dt><dd className="inline">Not connected</dd></div></dl>
        <Button asChild variant="outline" size="sm"><a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.name}`}>Open provider<ExternalLink /></a></Button>
        <a className="mt-2 text-xs text-ink-primary underline underline-offset-2" href={p.termsUrl} target="_blank" rel="noopener noreferrer">Provider terms / access</a>
        {p.id === SEVERE_STREAMING.providerId && <>
          <p className="mt-2 text-xs font-semibold text-warning-ink">{SEVERE_STREAMING.status}</p>
          {canSeeIntegrations ? <Button asChild className="mt-2" size="sm" variant="outline"><Link to="/dashboard/integrations" hash="severe-streaming">Access requirements</Link></Button> : <a className="mt-2 text-xs text-ink-primary underline" href={SEVERE_STREAMING.contactUrl} target="_blank" rel="noopener noreferrer">Contact provider</a>}
        </>}
      </article>)}
    </div>
    </details>
  </section>;
}