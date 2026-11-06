import { useState } from "react";
import { Copy, Check, ExternalLink, Radio } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { SEVERE_STREAMING, SEVERE_ACCESS_REQUEST } from "@/lib/severe-streaming";

export function SevereStreamingAccess() {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const copyRequest = async () => {
    try { await navigator.clipboard.writeText(SEVERE_ACCESS_REQUEST); setCopied(true); setCopyError(false); }
    catch { setCopyError(true); }
  };
  return <section id="severe-streaming" aria-label="Severe Studios integration" className="space-y-4 border-b border-border pb-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="flex items-center gap-2 text-xl font-bold"><Radio className="text-ink-primary" />Severe Studios · SevereStreaming API</h2><p className="mt-1 text-sm font-semibold text-warning-ink">{SEVERE_STREAMING.status}</p></div>
      <Button asChild variant="outline" size="sm"><Link to="/dashboard/storm">Storm Center</Link></Button>
    </div>
    <p className="max-w-3xl text-sm text-muted-foreground">Priority storm-chaser provider. Severe Studios advertises website/mobile integration with Live ChaseCam video, live GPS and chaser phone updates. No authorized feed is connected.</p>
    <dl className="grid gap-4 md:grid-cols-3">{SEVERE_STREAMING.requirements.map((r) => <div key={r.title}><dt className="text-sm font-bold">{r.title}</dt><dd className="mt-1 text-sm text-muted-foreground">{r.detail}</dd></div>)}</dl>
    <p className="text-xs text-muted-foreground">API address: not supplied · Authentication: not documented · Credential names: awaiting provider specification. Approved private credentials belong in Project Settings → Secrets, never chat or these forms.</p>
    <div className="flex flex-wrap gap-2">
      <Button asChild><a href={SEVERE_STREAMING.contactUrl} target="_blank" rel="noopener noreferrer">Request provider access<ExternalLink /></a></Button>
      <Button variant="outline" onClick={() => void copyRequest()}>{copied ? <Check /> : <Copy />}{copied ? "Request copied" : "Copy access request"}</Button>
      <Button asChild variant="outline"><a href={SEVERE_STREAMING.offeringUrl} target="_blank" rel="noopener noreferrer">Official API offering<ExternalLink /></a></Button>
      <Button asChild variant="ghost"><a href={SEVERE_STREAMING.termsUrl} target="_blank" rel="noopener noreferrer">Licensing terms<ExternalLink /></a></Button>
    </div>
    {copyError && <p role="status" className="text-sm text-warning-ink">Could not copy automatically. Select the request below.</p>}
    <details className="text-sm"><summary className="cursor-pointer text-ink-primary">Provider access request</summary><p className="mt-2 max-w-3xl select-text text-muted-foreground">{SEVERE_ACCESS_REQUEST}</p></details>
  </section>;
}