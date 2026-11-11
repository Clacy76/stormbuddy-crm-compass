import type { ComponentType, ReactNode } from "react";

/** Workbench (direction 01) dashboard pieces: tactile tool-shaped quick actions and instrument-plate KPIs. */
export type ToolKind = "lead" | "job" | "estimate" | "measure";

const Person = () => <svg viewBox="0 0 24 24" className="wb-glyph" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="currentColor" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" fill="currentColor" /></svg>;
const Hardhat = () => <svg viewBox="0 0 24 24" className="wb-glyph" aria-hidden="true"><path d="M4 16a8 8 0 0 1 16 0z" fill="currentColor" /><rect x="10.5" y="5" width="3" height="6" rx="1" fill="currentColor" opacity=".75" /><rect x="2" y="16" width="20" height="3" rx="1.5" fill="currentColor" /></svg>;
const Check = () => <svg viewBox="0 0 24 24" className="wb-glyph" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="m7.5 12.5 3 3 6-7" /></svg>;
const Roof = () => <svg viewBox="0 0 24 24" className="wb-glyph" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2 15 12 6l10 9" /></svg>;
const GLYPH: Record<ToolKind, () => ReactNode> = { lead: Person, job: Hardhat, estimate: Check, measure: Roof };

export function ToolFace({ kind, label, hint }: { kind: ToolKind; label: string; hint: string }) {
  const G = GLYPH[kind];
  return <>
    {kind === "lead" && <span aria-hidden="true" className="wb-rings"><i /><i /><i /></span>}
    {kind === "job" && <><span aria-hidden="true" className="wb-paper" /><span aria-hidden="true" className="wb-tab">Jobs</span></>}
    {kind === "estimate" && <span aria-hidden="true" className="wb-clip" />}
    {kind === "measure" && <span aria-hidden="true" className="wb-scale">{Array.from({ length: 12 }, (_, i) => <b key={i}>{i + 1}</b>)}</span>}
    <span className="wb-face">
      {kind === "measure" && <span aria-hidden="true" className="wb-hole" />}
      <G />
      <span aria-hidden="true" className="wb-divider" />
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
