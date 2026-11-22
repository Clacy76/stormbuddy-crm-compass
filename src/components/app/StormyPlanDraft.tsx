import { useEffect, useRef, useState } from "react";
import { createParser } from "eventsource-parser";
import { Loader2, Mic, Sparkles, Square } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { recordWav } from "@/lib/record-wav";
import { draftFloorplanIntent } from "@/lib/stormy-floorplan.functions";
import { geometryFingerprint, applyEdits, buildConceptDocument, normalizeProgram, programFromCreate, wouldReplaceManualWork, type ConceptCheck, type ConceptProgram, type EditOp } from "@/lib/stormy-floorplan";
import type { PlanDocument, PlanEdge } from "@/lib/concept-plan";
import { addFloorAtLevel, projectFloor, projectFloorByLevel, type PlanFloor, type PlanProject } from "@/lib/plan-floors";
import { labelRoomName, placeWindows, resolveFront } from "@/lib/plan-views";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Proposal = { document?: PlanDocument; project?: PlanProject; floorId: string; check: ConceptCheck | null; reply: string; applied: string[]; notes: string[]; additive?: boolean };

/** Typed model intent → deterministic per-floor geometry → explicit Apply; other floors stay untouched. */
export function StormyPlanDraft({ companyId, planId, leadRecId, project, activeFloorId, canEdit, onApply, onProjectApply }: {
  companyId: string; planId: string | null; leadRecId: string | null; project: PlanProject; activeFloorId: string; canEdit: boolean;
  onApply: (next: PlanDocument, summary: string, floorId?: string) => void;
  onProjectApply: (next: PlanProject, summary: string, floorId?: string) => void;
}) {
  const activeFloor = projectFloor(project, activeFloorId), doc = activeFloor.document;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const program = normalizeProgram(doc.concept?.program);
  const manual = wouldReplaceManualWork(doc);

  const propose = (next: ConceptProgram, reply: string, applied: string[], notes: string[], target: PlanFloor = activeFloor) => {
    try {
      const { document, check, windowNotes } = buildConceptDocument(next, target.document);
      setProposal({ document: { ...document, underlay: target.document.underlay }, floorId: target.id, check, reply, applied: [...applied, ...windowNotes], notes });
      setConfirmReplace(false);
    } catch (e) {
      setProposal(null);
      setError(`${e instanceof Error ? e.message : "That layout could not be built."} Nothing was changed.`);
    }
  };
  const localEdit = (ops: EditOp[]) => {
    if (!program) return; setError(null);
    const result = applyEdits(program, ops);
    propose(result.program, `Updated ${activeFloor.name} assumptions`, result.applied, result.problems);
  };

  const ask = async () => {
    const text = message.trim(); if (!text || busy) return;
    setBusy(true); setError(null); setProposal(null);
    try {
      const floorPrograms = project.floors.map((floor) => ({ floor: floor.level + 1, program: normalizeProgram(floor.document.concept?.program) ?? undefined }));
      const { intent } = await draftFloorplanIntent({ data: { companyId, planId, leadRecId, message: text, program: program ?? undefined, floorPrograms } });
      const unsupported = intent.unsupported.map((item) => `Not supported in this concept sketch: ${item}`);
      if (intent.kind === "unsupported") { setError([intent.reply, ...unsupported].filter(Boolean).join(" ")); return; }
      if (intent.kind === "floor") {
        const level = intent.floor ? intent.floor - 1 : Math.max(...project.floors.map((floor) => floor.level)) + 1;
        const result = addFloorAtLevel(project, level, intent.duplicate ? activeFloor.id : undefined);
        if (result.error || !result.floor) { setError(`${result.error ?? "That floor could not be added."} Nothing was changed.`); return; }
        setProposal({ project: result.project, floorId: result.floor.id, check: null, reply: intent.reply, applied: [`${intent.duplicate ? `Duplicate ${activeFloor.name} as` : "Add blank"} ${result.floor.name}`], notes: unsupported, additive: true });
        setConfirmReplace(false); return;
      }
      const target = intent.floor ? projectFloorByLevel(project, intent.floor - 1) : activeFloor;
      if (!target) { setError(`${intent.floor ? `Story ${intent.floor}` : "That floor"} does not exist yet. Add it first; no other floor was changed.`); return; }
      const targetDoc = target.document, targetProgram = normalizeProgram(targetDoc.concept?.program), targetManual = wouldReplaceManualWork(targetDoc);
      if (intent.kind === "create") { propose(programFromCreate(intent), intent.reply, [`New concept layout on ${target.name}`], unsupported, target); return; }
      if (intent.ops.length && intent.ops.every((op) => op.op === "add_windows")) {
        let working = targetDoc; const placed: string[] = [], skipped: string[] = []; let nextProgram = targetProgram;
        for (const op of intent.ops) {
          if (op.op !== "add_windows") continue;
          const result = placeWindows(working, op.side, op.style, op.count, labelRoomName(working));
          if (result.error) { setError(`${result.error} Nothing was changed.`); return; }
          working = { ...working, openings: [...working.openings, ...result.added.filter((a) => !working.openings.some((o) => o.id === a.id))] };
          placed.push(...result.placed); skipped.push(...result.skipped);
          if (nextProgram) nextProgram = applyEdits(nextProgram, [op]).program;
        }
        if (!placed.length) { setError([intent.reply, "No window fit on that side away from corners, doors and existing openings.", ...skipped, ...unsupported].filter(Boolean).join(" ")); return; }
        const concept = targetDoc.concept && nextProgram ? { ...targetDoc.concept, program: nextProgram, fingerprint: targetManual ? targetDoc.concept.fingerprint : geometryFingerprint(working) } : targetDoc.concept ?? null;
        setProposal({ document: { ...working, concept }, floorId: target.id, check: null, reply: intent.reply, applied: placed.map((item) => `${target.name}: ${item}`), notes: [...skipped.map((x) => `Skipped ${x}`), ...unsupported], additive: true });
        setConfirmReplace(false); return;
      }
      if (!targetProgram) { setError(`There is no Stormy concept on ${target.name} yet. Start a layout there first, or select another floor.`); return; }
      const result = applyEdits(targetProgram, intent.ops);
      if (!result.applied.length) { setError([intent.reply, ...result.problems, ...unsupported].filter(Boolean).join(" ") || "Nothing in that request could be applied."); return; }
      propose(result.program, intent.reply, result.applied.map((item) => `${target.name}: ${item}`), [...result.problems, ...unsupported], target);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Stormy couldn't draft that. Your sketch was not changed.");
    } finally { setBusy(false); }
  };

  const apply = () => {
    if (!proposal || (proposal.check && !proposal.check.ok)) return;
    if (proposal.project) { onProjectApply(proposal.project, proposal.applied.join(" · "), proposal.floorId); setProposal(null); setMessage(""); return; }
    if (!proposal.document) return;
    const target = projectFloor(project, proposal.floorId), targetManual = wouldReplaceManualWork(target.document);
    if (targetManual && !proposal.additive && !confirmReplace) return;
    onApply(proposal.document, proposal.applied.join(" · ") || "Stormy concept applied", proposal.floorId);
    setProposal(null); setMessage(""); setConfirmReplace(false);
  };

  const concept = doc.concept, proposalTarget = proposal ? projectFloor(project, proposal.floorId) : null, proposalManual = proposalTarget ? wouldReplaceManualWork(proposalTarget.document) : false;
  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-primary" />Draft with Stormy</h2><span className="rounded bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning-ink">Concept sketch</span></div>
    <p className="text-xs text-muted-foreground">Describe a layout or change for the selected floor, or name another story explicitly. You can also ask for a new floor or a typical-floor copy. Every result requires Apply and leaves other floors untouched.</p>
    <div className="relative">
      <Label htmlFor="stormy-plan-message" className="sr-only">What should Stormy draft?</Label>
      <textarea id="stormy-plan-message" value={message} onChange={(e) => setMessage(e.target.value)} disabled={!canEdit || busy} maxLength={600} rows={3}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(); } }}
        placeholder={program ? `Selected: ${activeFloor.name} · e.g. make the pantry bigger · add a second floor` : "e.g. Start a three-bedroom house, about 3,000 square feet"}
        className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 pr-10 text-sm" />
      <PlanMic companyId={companyId} disabled={!canEdit || busy} onText={(t) => setMessage((m) => (m ? `${m.trimEnd()} ` : "") + t)} />
    </div>
    <Button className="w-full" onClick={() => void ask()} disabled={!canEdit || busy || message.trim().length < 2}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" />Stormy is reading…</> : <><Sparkles className="h-4 w-4" />Draft it</>}</Button>
    {!canEdit && <p className="text-xs text-muted-foreground">You can view this plan but not change it.</p>}
    {error && <p role="alert" className="rounded border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">{error}</p>}

    <FrontPicker doc={doc} canEdit={canEdit} onPick={(edge) => onApply({ ...doc, front: edge }, `${activeFloor.name} front set to the ${edge} edge`, activeFloor.id)} />
    {proposal && <div className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-3 text-xs" aria-label="Stormy proposal">
      <p className="font-semibold text-foreground">{proposal.reply}</p><p className="text-muted-foreground">Target: {proposalTarget?.name ?? "New floor"}</p>
      {proposal.applied.length > 0 && <ul className="list-disc pl-4">{proposal.applied.map((a) => <li key={a}>{a}</li>)}</ul>}
      {proposal.check && <dl className="grid grid-cols-2 gap-1"><dt className="text-muted-foreground">Living area</dt><dd className="font-semibold">{proposal.check.livingSqft.toLocaleString()} sq ft</dd><dt className="text-muted-foreground">Target</dt><dd>{proposal.check.targetSqft.toLocaleString()} sq ft ({proposal.check.differencePct >= 0 ? "+" : ""}{proposal.check.differencePct}%)</dd><dt className="text-muted-foreground">Garage (separate)</dt><dd>{proposal.check.garageSqft ? `${proposal.check.garageSqft} sq ft` : "none"}</dd><dt className="text-muted-foreground">Rooms · doors</dt><dd>{proposal.check.rooms} · {proposal.check.doors}</dd></dl>}
      {proposal.notes.map((n) => <p key={n} className="text-warning-ink">{n}</p>)}
      {!proposal.check ? <p className="text-success">This changes only the named target; all other floors stay as they are.</p> : proposal.check.ok ? <p className="text-success">Checked: no overlapping rooms, every door sits on a wall, every room is reachable.</p> : <div className="text-destructive"><p className="font-semibold">This layout failed its checks and can't be applied:</p><ul className="list-disc pl-4">{proposal.check.errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
      {proposalManual && !proposal.additive && <label className="flex items-start gap-2 rounded bg-warning/15 p-2 text-warning-ink"><input type="checkbox" checked={confirmReplace} onChange={(e) => setConfirmReplace(e.target.checked)} className="mt-0.5" /><span>Replace the current drawing on {proposalTarget?.name}, including hand edits. Other floors are not replaced. Undo or saved revisions can bring it back.</span></label>}
      <div className="flex gap-2"><Button size="sm" onClick={apply} disabled={(proposal.check ? !proposal.check.ok : false) || (proposalManual && !proposal.additive && !confirmReplace)}>Apply to {proposalTarget?.name ?? "floor"}</Button><Button size="sm" variant="outline" onClick={() => setProposal(null)}>Discard</Button></div>
    </div>}

    {concept && program && <div className="space-y-2 border-t border-border pt-3 text-xs">
      <p className="font-semibold">{activeFloor.name} assumptions (correct them here)</p>
      <div className="grid grid-cols-2 gap-2"><div><Label htmlFor="stormy-target" className="text-xs">Target living sq ft</Label><Input id="stormy-target" type="number" min={600} max={6000} step={50} defaultValue={program.targetLivingSqft} key={`t${activeFloor.id}${program.targetLivingSqft}`} disabled={!canEdit} onBlur={(e) => { const v = Number(e.target.value); if (v && v !== program.targetLivingSqft) localEdit([{ op: "set_target", sqft: v }]); }} /></div><div><Label htmlFor="stormy-garage" className="text-xs">Garage (not living area)</Label><select id="stormy-garage" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={program.garageCars} disabled={!canEdit} onChange={(e) => localEdit([{ op: "set_garage", cars: Number(e.target.value) as 0 | 1 | 2 | 3 }])}><option value={0}>None</option><option value={1}>1-car</option><option value={2}>2-car</option><option value={3}>3-car</option></select></div></div>
      <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">{concept.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
      {manual && <p className="text-warning-ink">This floor was edited by hand after Stormy drafted it. Room labels stay where Stormy put them, and a new Stormy change will ask before replacing this floor's edits.</p>}
    </div>}
  </div>;
}

function PlanMic({ companyId, disabled, onText }: { companyId: string; disabled: boolean; onText: (text: string) => void }) {
  const [state, setState] = useState<"idle" | "recording" | "working">("idle");
  const rec = useRef<Awaited<ReturnType<typeof recordWav>> | null>(null);
  useEffect(() => () => rec.current?.cancel(), []);
  const toggle = async () => {
    if (state === "working") return;
    if (state === "idle") { try { rec.current = await recordWav(); setState("recording"); } catch { toast.error("Allow microphone access in your browser to talk to Stormy, or type instead."); } return; }
    setState("working");
    try {
      const file = await rec.current!.stop(); rec.current = null;
      const { data } = await supabase.auth.getSession();
      const form = new FormData(); form.append("file", file);
      const res = await fetch("/api/transcribe", { method: "POST", headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}`, "X-Company-Id": companyId }, body: form });
      if (!res.ok || !res.body) throw new Error("Couldn't turn that recording into text. You can type instead.");
      let text = "";
      const parser = createParser({ onEvent: (ev) => { if (ev.data === "[DONE]") return; try { const d = JSON.parse(ev.data) as { type?: string; delta?: string; text?: string }; if (d.type === "transcript.text.delta" && d.delta) text += d.delta; else if (d.type === "transcript.text.done" && typeof d.text === "string") text += d.text; } catch { /* keep-alive */ } } });
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; parser.feed(value); }
      if (text.trim()) onText(text.trim()); else toast.message("I didn't catch any words — try again or type it.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Voice failed"); }
    finally { setState("idle"); }
  };
  const label = state === "recording" ? "Stop and turn speech into text" : state === "working" ? "Writing out what you said…" : "Speak your request";
  return <button type="button" aria-label={label} title={label} disabled={disabled && state === "idle"} onClick={() => void toggle()} className={`absolute right-2 top-2 rounded p-1 ${state === "recording" ? "animate-pulse bg-destructive text-destructive-foreground" : "text-muted-foreground hover:text-foreground"}`}>{state === "recording" ? <Square className="h-4 w-4" /> : state === "working" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}</button>;
}

const EDGE_LABEL: Record<PlanEdge, string> = { bottom: "Bottom edge", top: "Top edge", left: "Left edge", right: "Right edge" };
function FrontPicker({ doc, canEdit, onPick }: { doc: PlanDocument; canEdit: boolean; onPick: (edge: PlanEdge) => void }) {
  const front = resolveFront(doc);
  if (!doc.walls.length) return null;
  return <div className="rounded border border-border p-2 text-xs"><Label htmlFor="plan-front" className="text-xs">Front of house (street side)</Label><select id="plan-front" className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 text-sm" disabled={!canEdit} value={doc.front ?? ""} onChange={(e) => e.target.value && onPick(e.target.value as PlanEdge)}><option value="">{front.source === "entry" ? `${EDGE_LABEL[front.edge!]} (from the entry door)` : "Choose the front…"}</option>{(Object.keys(EDGE_LABEL) as PlanEdge[]).map((edge) => <option key={edge} value={edge}>{EDGE_LABEL[edge]} of the drawing</option>)}</select>{front.source === "unknown" && <p className="mt-1 text-warning-ink">{front.reason} Choose the front before asking for front windows or views.</p>}</div>;
}
