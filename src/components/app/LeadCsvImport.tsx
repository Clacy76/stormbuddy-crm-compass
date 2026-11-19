import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileUp, MapPin, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCrm } from "@/components/app/CrmContext";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { geocodeAddress } from "@/lib/geocode.functions";
import type { Lead } from "@/lib/demo-data";
import { IMPORT_FIELDS, MAX_IMPORT_ROWS, buildPreview, geocodeOutcome, findHeaderRow, guessMapping, parseCsv, summarize, type ImportField, type Mapping } from "@/lib/lead-csv-import";

const SOURCES = ["Century 21", "Realtor list", "Door knock", "Referral", "Website"];
type Result = { imported: number; pinned: number; review: number; duplicate: number; invalid: number; failed: number; batch: string };

function useGeocodeLead() {
  const geocode = useServerFn(geocodeAddress);
  return async (lead: Lead): Promise<Lead> => {
    let g: Awaited<ReturnType<typeof geocodeAddress>> = null;
    try { g = await geocode({ data: { address: lead.address } }); } catch { g = null; }
    const { lat, lng, ...outcome } = geocodeOutcome(g);
    const next: Lead = { ...lead, geocode: outcome };
    if (lat != null && lng != null) { next.lat = lat; next.lng = lng; } else { delete next.lat; delete next.lng; }
    return next;
  };
}

/** Bulk CSV lead import: preview + column mapping, duplicate-safe save, then street-level address lookup for map pins. */
export function LeadCsvImport({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { leads, saveRecord, adoptLead, loaded } = useCrm();
  const { displayName, active } = useCompany();
  const canCreate = usePerms()("leads", "create") !== "none";
  const geocodeLead = useGeocodeLead();
  const [fileName, setFileName] = useState("");
  const [grid, setGrid] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [source, setSource] = useState("Century 21");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [batch] = useState(() => `B-${Date.now()}`);
  const [headerLine, setHeaderLine] = useState(1);

  const preview = useMemo(() => (mapping && grid.length > 1 && source.trim()
    ? buildPreview(grid, mapping, { source: source.trim(), existing: leads, rep: displayName || "You", batch, today: new Date().toISOString().slice(0, 10), headerLine })
    : []), [grid, mapping, source, leads, displayName, batch, headerLine]);
  const counts = summarize(preview);
  const hasAddress = mapping && (mapping.address >= 0 || mapping.street >= 0);

  const reset = () => { setFileName(""); setGrid([]); setMapping(null); setError(""); setResult(null); setBusy(null); };
  const onFile = async (file: File | undefined) => {
    reset(); if (!file) return;
    if (file.size > 5_000_000) { setError("File is larger than 5 MB. Split it into smaller files."); return; }
    const isBook = /\.xlsx?$/i.test(file.name);
    const { rows: all, error: e } = isBook
      ? (await import("@/lib/lead-workbook")).readWorkbookGrid(new Uint8Array(await file.arrayBuffer()))
      : parseCsv(await file.text());
    if (e) { setError(e); return; }
    const h = findHeaderRow(all);
    // CSV parsing drops blank lines, so only workbook row numbers are exact Excel rows.
    const rows = all.slice(h).filter((r, i) => i === 0 || r.some((v) => v.trim() !== ""));
    setHeaderLine(h + 1);
    if (rows.length < 2) { setError("No data rows found under the header row."); return; }
    if (rows.length - 1 > MAX_IMPORT_ROWS) { setError(`This file has ${rows.length - 1} rows; import up to ${MAX_IMPORT_ROWS} at a time.`); return; }
    setFileName(file.name); setGrid(rows); setMapping(guessMapping(rows[0]!));
  };

  const run = async () => {
    const ready = preview.filter((r) => r.state === "ready" && r.lead);
    const res: Result = { imported: 0, pinned: 0, review: 0, duplicate: counts.duplicate, invalid: counts.invalid, failed: 0, batch };
    setBusy({ done: 0, total: ready.length });
    for (const [i, row] of ready.entries()) {
      const lead = await geocodeLead(row.lead!);
      if (await saveRecord("leads", lead.id, lead)) {
        adoptLead(lead); res.imported++;
        if (lead.geocode?.status === "matched") res.pinned++; else res.review++;
      } else res.failed++;
      setBusy({ done: i + 1, total: ready.length });
    }
    setBusy(null); setResult(res);
    toast.success(`Imported ${res.imported} lead${res.imported === 1 ? "" : "s"} · ${res.pinned} on the map`);
  };

  const batchReview = leads.filter((l) => l.importBatch === batch && l.geocode?.status === "needs_review");

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!busy) { onOpenChange(v); if (!v) reset(); } }}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FileUp className="h-5 w-5" />Import leads from CSV or Excel</DialogTitle>
          <DialogDescription>Storm Buddy CSV exports or Century 21 Excel reports (.xls/.xlsx); report title rows above the header are skipped. Agent columns are ignored. Nothing is sent to customers.{active.isSandbox ? " This is your training sandbox; imported leads stay in it." : ""}</DialogDescription>
        </DialogHeader>
        {!canCreate ? <p className="rounded-md border border-border bg-muted p-3 text-sm">Your role can't add leads in this company. Ask the company owner for lead create access.</p> : result ? (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {([["Imported", result.imported], ["Pinned on map", result.pinned], ["Needs address review", result.review], ["Duplicates skipped", result.duplicate], ["Rows with errors", result.invalid], ["Not saved", result.failed]] as const).map(([k, v]) => <div key={k} className="rounded-md border border-border p-2"><p className="text-xs text-muted-foreground">{k}</p><p className="text-lg font-bold">{v}</p></div>)}
            </div>
            {result.failed > 0 && <p className="text-destructive">{result.failed} lead(s) were not saved — check your connection and permissions, then upload again (saved rows will be skipped as duplicates).</p>}
            {batchReview.length > 0 && <LeadMapReviewList leads={batchReview} />}
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={reset}>Import another file</Button>
              {result.pinned > 0 && <Button asChild><Link to="/dashboard" search={{ importBatch: result.batch } as never} onClick={() => onOpenChange(false)}><MapPin />Show on map</Link></Button>}
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label htmlFor="csv-file">CSV or Excel file (.csv, .xls, .xlsx)</Label><Input id="csv-file" type="file" accept=".csv,text/csv,.xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => void onFile(e.target.files?.[0])} /></div>
              <div><Label htmlFor="csv-source">Source</Label><Input id="csv-source" list="csv-sources" value={source} onChange={(e) => setSource(e.target.value)} /><datalist id="csv-sources">{SOURCES.map((s) => <option key={s} value={s} />)}</datalist></div>
            </div>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            {mapping && grid[0] && <>
              <p className="text-xs text-muted-foreground">{fileName} · header on row {headerLine} · {grid.length - 1} rows. Check which column feeds each field.</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {IMPORT_FIELDS.map((f) => <label key={f.key} className="text-xs font-semibold">{f.label}
                  <select aria-label={`Column for ${f.label}`} className="mt-1 h-8 w-full rounded-md border border-input bg-background px-1 text-xs font-normal" value={mapping[f.key]} onChange={(e) => setMapping({ ...mapping, [f.key as ImportField]: Number(e.target.value) })}>
                    <option value={-1}>— not used —</option>
                    {grid[0]!.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select></label>)}
              </div>
              {!hasAddress && <p className="text-destructive">Choose a Full address or Street column.</p>}
              <div className="flex flex-wrap gap-2"><Badge variant="success">{counts.ready} ready</Badge><Badge variant="secondary">{counts.duplicate} duplicate</Badge><Badge variant="danger">{counts.invalid} errors</Badge><Badge variant="warning">{counts.mappedWithNotes} with field notes</Badge></div>
              <div className="max-h-72 overflow-auto rounded-md border border-border">
                <table className="w-full text-xs"><thead className="sticky top-0 bg-muted"><tr><th className="p-1.5 text-left">Row</th><th className="p-1.5 text-left">Result</th><th className="p-1.5 text-left">Name</th><th className="p-1.5 text-left">Address</th><th className="p-1.5 text-left">Notes</th></tr></thead>
                  <tbody>{preview.map((r) => <tr key={r.line} className="border-t border-border align-top"><td className="p-1.5">{r.line}</td><td className="p-1.5"><Badge variant={r.state === "ready" ? "success" : r.state === "duplicate" ? "secondary" : "danger"}>{r.state === "ready" ? "Ready" : r.state === "duplicate" ? "Duplicate" : "Error"}</Badge></td><td className="p-1.5">{r.lead?.name ?? (mapping.name >= 0 ? grid[r.line - 1]?.[mapping.name] : "")}</td><td className="p-1.5">{r.lead?.address ?? ""}</td><td className="p-1.5 text-muted-foreground">{[...r.reasons, ...r.notes].join(" · ")}</td></tr>)}</tbody></table>
              </div>
            </>}
            <DialogFooter>
              <Button disabled={!loaded || !!busy || !counts.ready || !hasAddress} onClick={() => void run()}>{busy ? `Saving & locating ${busy.done}/${busy.total}…` : `Import ${counts.ready} lead${counts.ready === 1 ? "" : "s"}`}</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Leads whose address couldn't be matched to a house: correct the address and retry. Never places a guessed pin. */
export function LeadMapReviewList({ leads }: { leads: Lead[] }) {
  const { saveRecord, adoptLead } = useCrm();
  const geocodeLead = useGeocodeLead();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  if (!leads.length) return <p className="text-sm text-muted-foreground">Every imported lead is on the map.</p>;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Needs address review ({leads.length})</p>
      {leads.map((l) => (
        <div key={l.id} className="rounded-md border border-border p-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><Link to="/dashboard/leads/$leadId" params={{ leadId: l.id }} className="font-semibold text-ink-primary hover:underline">{l.name}</Link><span className="text-destructive">{l.geocode?.reason}</span></div>
          <div className="mt-1 flex gap-2">
            <Input aria-label={`Address for ${l.name}`} className="h-8 text-xs" value={edits[l.id] ?? l.address} onChange={(e) => setEdits({ ...edits, [l.id]: e.target.value })} />
            <Button size="sm" variant="outline" disabled={busy === l.id} onClick={async () => {
              setBusy(l.id);
              const address = (edits[l.id] ?? l.address).trim();
              const next = await geocodeLead({ ...l, address });
              if (await saveRecord("leads", l.id, next)) { adoptLead(next); toast[next.geocode?.status === "matched" ? "success" : "error"](next.geocode?.status === "matched" ? `${l.name} is on the map` : "Still not found — check the address"); }
              setBusy(null);
            }}><RotateCw />Retry</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
