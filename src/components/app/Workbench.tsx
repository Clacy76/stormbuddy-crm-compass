import type { ComponentType, ReactNode } from "react";

/** Workbench (direction 01) dashboard pieces: tactile tool-shaped quick actions and instrument-plate KPIs. */
export type ToolKind = "lead" | "job" | "estimate" | "plan" | "measure";

const Person = () => <svg viewBox="0 0 24 24" className="wb-glyph" aria-hidden="true"><circle cx="8.5" cy="8" r="3.5" fill="currentColor" /><path d="M1.8 20c0-4 3-6.4 6.7-6.4 2.5 0 4.5.8 5.7 2.3-1.7 1.2-2.4 2.5-2.4 4.1z" fill="currentColor" /><path d="M18 13v7M14.5 16.5h7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>;
const Hardhat = () => <svg viewBox="0 0 24 24" className="wb-glyph" aria-hidden="true"><path d="M5 15.5V14a7 7 0 0 1 4.5-6.5V11h1V6.6a7 7 0 0 1 3 0V11h1V7.5A7 7 0 0 1 19 14v1.5z" fill="currentColor" /><path d="M2 16.5h20a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 16.5z" fill="currentColor" /></svg>;
const Bowstring = () => <svg viewBox="0 0 100 50" className="wb-job-bowstring" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round"><path d="M48 22C39 5 15 4 13 15 11 28 34 29 48 22ZM52 22C61 5 85 4 87 15 89 28 66 29 52 22ZM46 26C40 33 35 39 29 44M54 26C60 33 65 39 71 44" /><ellipse cx="50" cy="24" rx="6" ry="5" fill="currentColor" stroke="none" /></svg>;
const Check = () => <svg viewBox="0 0 24 24" className="wb-glyph" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="m7.5 12.5 3 3 6-7" /></svg>;
const FloorPlan = () => <svg viewBox="0 0 72 64" className="wb-floor-plan" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter"><path d="M7 6h58v50H7zM36 6v13M36 27v11M7 38h13M28 38h8M48 29h17M48 38v18" /><path className="wb-floor-plan-detail" d="M36 19a8 8 0 0 1 8 8M20 38a8 8 0 0 1 8 8M48 29a9 9 0 0 0 9 9M12 6v4M17 6v4M55 56v-4M60 56v-4M12 60h48M12 58v4M60 58v4" /></svg>;
const Roof = () => <svg viewBox="0 0 24 24" className="wb-glyph" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2 15 12 6l10 9" /></svg>;
const GLYPH: Record<ToolKind, () => ReactNode> = { lead: Person, job: Hardhat, estimate: Check, plan: FloorPlan, measure: Roof };

export function ToolFace({ kind, label, hint }: { kind: ToolKind; label: string; hint: string }) {
  const G = GLYPH[kind];
  return <>
    {kind === "lead" && <span aria-hidden="true" className="wb-lead-files"><i /><i /><b /><b /><i /></span>}
    {kind === "job" && <><span aria-hidden="true" className="wb-job-order"><b>WORK ORDER</b></span><span aria-hidden="true" className="wb-job-flap" /><span aria-hidden="true" className="wb-job-bow"><Bowstring /></span><span aria-hidden="true" className="wb-job-eyelets"><i /><i /></span><span aria-hidden="true" className="wb-job-snaps"><i /><i /></span></>}
    {kind === "estimate" && <span aria-hidden="true" className="wb-clip" />}
    {kind === "plan" && <><span aria-hidden="true" className="wb-plan-pencil"><i /></span><span aria-hidden="true" className="wb-plan-closure" /></>}
    {kind === "measure" && <span aria-hidden="true" className="wb-scale">{Array.from({ length: 12 }, (_, i) => <b key={i}>{i + 1}</b>)}</span>}
    <span className="wb-face">
      {kind === "measure" && <span aria-hidden="true" className="wb-hole" />}
      {kind === "lead" ? <span aria-hidden="true" className="wb-lead-pull"><i /></span> : kind === "plan" ? <span aria-hidden="true" className="wb-plan-paper"><span className="wb-plan-tape" /><G /></span> : <G />}
      {kind !== "plan" && <span aria-hidden="true" className="wb-divider" />}
      <span className="min-w-0"><span className="wb-label">{label}</span><span className="wb-hint">{hint}</span></span>
    </span>
  </>;
}

export const toolClass = (kind: ToolKind) => `wb-tool wb-${kind}`;

export type PlateTone = "blue" | "orange" | "green" | "yellow" | "slate";

export function PlateFace({ tone, label, value, sub, icon: Icon, extra }: { tone: PlateTone; label: string; value: ReactNode; sub?: string | undefined; icon: ComponentType<{ className?: string }>; extra?: ReactNode | undefined }) {
  return <>
    <span aria-hidden="true" className="wb-screws"><i /><i /><i /><i /></span>
    <span className="relative z-[1] min-w-0 flex-1">
      <span className="wb-plate-label">{label}</span>
      <span className="wb-plate-value">{value}</span>
      {sub && <span className="wb-plate-sub">{sub}</span>}
    </span>
    {extra}
    <span aria-hidden="true" className={`wb-seg wb-seg-${tone}`}><Icon className="h-6 w-6" /></span>
  </>;
}
