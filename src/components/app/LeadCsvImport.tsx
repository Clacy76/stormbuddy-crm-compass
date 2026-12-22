import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileUp, MapPin, RotateCw, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCrm } from "@/components/app/CrmContext";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { useGeocodeLead } from "@/lib/lead-geocode";
import type { Lead } from "@/lib/demo-data";
import { IMPORT_EXTENSIONS, IMPORT_FIELDS, MAX_IMPORT_ROWS, buildPreview, combineImportSources, findHeaderRow, guessMapping, isImportFileName, parseCsv, summarize, type ImportSourcePart, type Mapping } from "@/lib/lead-csv-import";
import { PROSPECT_FIELDS, PROSPECT_SOURCES, buildProspectPreview, findProspectHeaderRow, guessProspectMapping, prospectLocation, type Prospect, type ProspectMapping } from "@/lib/sales-prospects";

const SOURCES = ["Century 21", "Realtor list", "Door knock", "Referral", "Website"];
const MAX_FILE_BYTES = 5_000_000;
const ACCEPT = IMPORT_EXTENSIONS.join(",") + ",text/csv,text/comma-separated-values,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
type Result = { imported: number; pinned: number; review: number; duplicate: number; invalid: number; failed: number; batch: string };

function hasFilesPayload(e: { dataTransfer: DataTransfer | null }) {
  const types = e.dataTransfer?.types;
  return !!types && Array.from(types).includes("Files");
}

/** Bulk lead import: drop or pick CSV/Excel files, preview + column mapping, duplicate-safe save, then street-level address lookup for map pins. */
export function LeadCsvImport({ open, onOpenChange, mode = "property" }: { open: boolean; onOpenChange: (v: boolean) => void; mode?: "property" | "business" }) {
  // Business mode (internal sales workspace) shares the parser, file merge, preview and save loop, but never requires an address or looks one up.
  const business = mode === "business";
  const fields: { key: string; label: string }[] = business ? PROSPECT_FIELDS : IMPORT_FIELDS;
  const { leads, saveRecord, adoptLead, loaded } = useCrm();
  const { displayName, active } = useCompany();
  const canCreate = usePerms()("leads", "create") !== "none";
  const geocodeLead = useGeocodeLead();
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [grid, setGrid] = useState<string[][]>([]);
  const [lines, setLines] = useState<number[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, number> | null>(null);
  const [source, setSource] = useState(business ? "Apollo" : "Century 21");
  const [campaign, setCampaign] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [batch] = useState(() => `B-${Date.now()}`);
  const [headerLine, setHeaderLine] = useState(1);
  const fileInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  // A file dropped anywhere but on the picker would otherwise replace the page; keep the dialog alive.
  useEffect(() => {
    if (!open) return;
    const guard = (e: DragEvent) => { if (hasFilesPayload(e)) e.preventDefault(); };
    window.addEventListener("dragover", guard);
    window.addEventListener("drop", guard);
    return () => { window.removeEventListener("dragover", guard); window.removeEventListener("drop", guard); };
  }, [open]);

  const preview = useMemo(() => (mapping && grid.length > 1 && source.trim()
    ? business
      ? buildProspectPreview(grid, mapping as ProspectMapping, { source: source.trim(), existing: leads as Prospect[], rep: displayName || "You", batch, today: new Date().toISOString().slice(0, 10), headerLine, lines, labels, campaign: campaign.trim() })
      : buildPreview(grid, mapping as Mapping, { source: source.trim(), existing: leads, rep: displayName || "You", batch, today: new Date().toISOString().slice(0, 10), headerLine, lines, labels })
    : []), [grid, lines, labels, mapping, source, leads, displayName, batch, headerLine, business, campaign]);
  const counts = summarize(preview);
  const hasAddress = !!mapping && (business ? (mapping["company"] ?? -1) >= 0 : (mapping["address"] ?? -1) >= 0 || (mapping["street"] ?? -1) >= 0);

  const reset = () => { setFileNames([]); setGrid([]); setLines([]); setLabels([]); setMapping(null); setError(""); setNotice(""); setResult(null); setBusy(null); setReading(false); };

  const onFiles = async (files: File[]) => {
    reset();
    if (!files.length) return;
    const tooBig = files.find((f) => f.size > MAX_FILE_BYTES);
    if (tooBig) { setError(`${tooBig.name} is larger than 5 MB. Split it into smaller files.`); return; }
    const unwanted = files.filter((f) => !isImportFileName(f.name) && f.type !== "text/csv");
    const wanted = files.filter((f) => isImportFileName(f.name) || f.type === "text/csv");
    if (!wanted.length) { setError(`Drop a ${IMPORT_EXTENSIONS.join(", ")} file. ${unwanted.map((f) => f.name).join(", ")} can't be read.`); return; }
    setReading(true);
    const parts: ImportSourcePart[] = [];
    const unreadable: { name: string; reason: string }[] = [];
    for (const f of wanted) {
      try {
        const raw = /\.xlsx?$/i.test(f.name)
          ? (await import("@/lib/lead-workbook")).readWorkbookGrid(new Uint8Array(await f.arrayBuffer()))
          : parseCsv(await f.text());
        if (raw.error) { unreadable.push({ name: f.name, reason: raw.error }); continue; }
        const h = business ? findProspectHeaderRow(raw.rows) : findHeaderRow(raw.rows);
        parts.push({ name: f.name, rows: raw.rows.slice(h), headerLine: h + 1 });
      } catch {
        unreadable.push({ name: f.name, reason: "The file couldn't be read — save it again from Excel and try once more" });
      }
    }
    const combined = combineImportSources(parts);
    const skippedFiles = [...combined.skipped, ...unreadable];
    if (!combined.grid.length) {
      setReading(false);
      const why = skippedFiles.map((s) => `${s.name}: ${s.reason}`).join(" · ");
      setError(combined.error || why || "No data rows found under the header row.");
      return;
    }
    if (combined.lines.length > MAX_IMPORT_ROWS) {
      setReading(false);
      setError(`These files have ${combined.lines.length} rows; import up to ${MAX_IMPORT_ROWS} at a time.`);
      return;
    }
    setHeaderLine(combined.headerLine);
    setFileNames(combined.names); setGrid(combined.grid); setLines(combined.lines); setLabels(combined.labels); setMapping(business ? guessProspectMapping(combined.grid[0]!) : guessMapping(combined.grid[0]!));
    setReading(false);
    const notes: string[] = [];
    if (skippedFiles.length) notes.push(`Not imported: ${skippedFiles.map((s) => `${s.name} (${s.reason})`).join("; ")}.`);
    if (unwanted.length) notes.push(`${unwanted.map((f) => f.name).join(", ")} ${unwanted.length === 1 ? "isn't" : "aren't"} a CSV or Excel file, so ${unwanted.length === 1 ? "it was" : "they were"} left out.`);
    if (notes.length) setNotice(notes.join(" "));
  };

  const run = async () => {
    const ready = preview.filter((r) => r.state === "ready" && r.lead);
    const res: Result = { imported: 0, pinned: 0, review: 0, duplicate: counts.duplicate, invalid: counts.invalid, failed: 0, batch };
    setBusy({ done: 0, total: ready.length });
    for (const [i, row] of ready.entries()) {
      // Business prospects are saved exactly as listed: no address lookup, no map pin, nothing sent.
      const lead = business ? row.lead! : await geocodeLead(row.lead!);
      if (await saveRecord("leads", lead.id, lead)) {
        adoptLead(lead); res.imported++;
        if (business) { /* no map step */ } else if (lead.geocode?.status === "matched") res.pinned++; else res.review++;
      } else res.failed++;
      setBusy({ done: i + 1, total: ready.length });
    }
    setBusy(null); setResult(res);
    toast.success(business ? `Imported ${res.imported} prospect${res.imported === 1 ? "" : "s"}` : `Imported ${res.imported} lead${res.imported === 1 ? "" : "s"} · ${res.pinned} on the map`);
  };

  const batchReview = leads.filter((l) => l.importBatch === batch && l.geocode?.status === "needs_review");

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!busy) { onOpenChange(v); if (!v) reset(); } }}>
      <DialogContent
        className="max-h-[90vh] max-w-4xl overflow-y-auto"
        onDragEnter={(e) => { if (!hasFilesPayload(e) || busy) return; e.preventDefault(); dragDepth.current += 1; setDragging(true); }}
        onDragOver={(e) => { if (!hasFilesPayload(e) || busy) return; e.preventDefault(); e.dataTransfer!.dropEffect = "copy"; }}
        onDragLeave={(e) => { if (!hasFilesPayload(e) || busy) return; dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
        onDrop={(e) => { if (!hasFilesPayload(e) || busy) return; e.preventDefault(); dragDepth.current = 0; setDragging(false); void onFiles(Array.from(e.dataTransfer?.files ?? [])); }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FileUp className="h-5 w-5" />{business ? "Import business prospects from CSV or Excel" : "Import leads from CSV or Excel"}</DialogTitle>
          <DialogDescription>{business ? "Apollo account or contact exports and other business lists (.csv, .xls, .xlsx). Only the company name is required. Rows are saved as listed: no address lookup, no guessed contacts, and nothing is emailed or sent." : <>Storm Buddy CSV exports or Century 21 Excel reports (.xls/.xlsx); report title rows above the header are skipped. Agent columns are ignored. Nothing is sent to customers.{active.isSandbox ? " This is your training sandbox; imported leads stay in it." : ""}</>}</DialogDescription>
        </DialogHeader>
        {!canCreate ? <p className="rounded-md border border-border bg-muted p-3 text-sm">Your role can't add leads in this company. Ask the company owner for lead create access.</p> : result ? (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {([["Imported", result.imported], ...(business ? [] : [["Pinned on map", result.pinned], ["Needs address review", result.review]] as const), ["Duplicates skipped", result.duplicate], ["Rows with errors", result.invalid], ["Not saved", result.failed]] as const).map(([k, v]) => <div key={k} className="rounded-md border border-border p-2"><p className="text-xs text-muted-foreground">{k}</p><p className="text-lg font-bold">{v}</p></div>)}
            </div>
            {result.failed > 0 && <p className="text-destructive">{result.failed} lead(s) were not saved — check your connection and permissions, then upload again (saved rows will be skipped as duplicates).</p>}
            {!business && batchReview.length > 0 && <LeadMapReviewList leads={batchReview} />}
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={reset}>Import another file</Button>
              {!business && result.pinned > 0 && <Button asChild><Link to="/dashboard" search={{ importBatch: result.batch } as never} onClick={() => onOpenChange(false)}><MapPin />Show on map</Link></Button>}
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="csv-file">CSV or Excel file (.csv, .xls, .xlsx)</Label>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  aria-label="Drop CSV or Excel files here, or click to choose files"
                  className={`mt-1 flex w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed px-3 py-6 text-center transition-colors ${dragging ? "border-primary bg-primary/10 text-primary" : "border-border bg-muted/40 hover:border-primary/60 hover:bg-muted"}`}
                >
                  <UploadCloud className={`h-6 w-6 ${dragging ? "text-primary" : "text-muted-foreground"}`} />
                  <span className="text-sm font-semibold">{dragging ? "Drop the files to load them" : "Drop files here, or click to choose"}</span>
                  <span className="text-xs text-muted-foreground">{IMPORT_EXTENSIONS.join(", ")} · several at once if their columns match</span>
                </button>
                <input ref={fileInput} id="csv-file" type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => { void onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
              </div>
              <div><Label htmlFor="csv-source">Source</Label><Input id="csv-source" list="csv-sources" value={source} onChange={(e) => setSource(e.target.value)} /><datalist id="csv-sources">{(business ? PROSPECT_SOURCES : SOURCES).map((s) => <option key={s} value={s} />)}</datalist></div>
            </div>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            {reading && <p className="text-muted-foreground">Reading file…</p>}
            {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
            {mapping && grid[0] && <>
              <p className="text-xs text-muted-foreground">{fileNames.join(" + ")} · header on row {headerLine} · {lines.length} rows. Check which column feeds each field.</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {fields.map((f) => <label key={f.key} className="text-xs font-semibold">{f.label}
                  <select aria-label={`Column for ${f.label}`} className="mt-1 h-8 w-full rounded-md border border-input bg-background px-1 text-xs font-normal" value={mapping[f.key] ?? -1} onChange={(e) => setMapping({ ...mapping, [f.key]: Number(e.target.value) })}>
                    <option value={-1}>— not used —</option>
                    {grid[0]!.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select></label>)}
              </div>
              {!hasAddress && <p className="text-destructive">{business ? "Choose the Company name column." : "Choose a Full address or Street column."}</p>}
              {business && <div className="max-w-xs"><Label htmlFor="csv-campaign">Campaign tag for this list (optional)</Label><Input id="csv-campaign" value={campaign} onChange={(e) => setCampaign(e.target.value)} maxLength={60} /></div>}
              <div className="flex flex-wrap gap-2"><Badge variant="success">{counts.ready} ready</Badge><Badge variant="secondary">{counts.duplicate} duplicate</Badge><Badge variant="danger">{counts.invalid} errors</Badge><Badge variant="warning">{counts.mappedWithNotes} with field notes</Badge></div>
              <div className="max-h-72 overflow-auto rounded-md border border-border">
                <table className="w-full text-xs"><thead className="sticky top-0 bg-muted"><tr><th className="p-1.5 text-left">Row</th><th className="p-1.5 text-left">Result</th><th className="p-1.5 text-left">{business ? "Company" : "Name"}</th><th className="p-1.5 text-left">{business ? "Contact · location" : "Address"}</th><th className="p-1.5 text-left">Notes</th></tr></thead>
                  <tbody>{preview.map((r, i) => <tr key={`${r.line}-${i}`} className="border-t border-border align-top"><td className="p-1.5">{r.label ?? r.line}</td><td className="p-1.5"><Badge variant={r.state === "ready" ? "success" : r.state === "duplicate" ? "secondary" : "danger"}>{r.state === "ready" ? "Ready" : r.state === "duplicate" ? "Duplicate" : "Error"}</Badge></td><td className="p-1.5">{r.lead?.name ?? ((mapping["name"] ?? -1) >= 0 ? grid[i + 1]?.[mapping["name"]!] ?? "" : "")}</td><td className="p-1.5">{business && r.lead ? [r.lead.contactName, r.lead.email, prospectLocation(r.lead)].filter(Boolean).join(" · ") : r.lead?.address ?? ""}</td><td className="p-1.5 text-muted-foreground">{[...r.reasons, ...r.notes].join(" · ")}</td></tr>)}</tbody></table>
              </div>
            </>}
            <DialogFooter>
              <Button disabled={!loaded || !!busy || reading || !counts.ready || !hasAddress} onClick={() => void run()}>{busy ? `${business ? "Saving" : "Saving & locating"} ${busy.done}/${busy.total}…` : `Import ${counts.ready} ${business ? "prospect" : "lead"}${counts.ready === 1 ? "" : "s"}`}</Button>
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
