import type { ReactNode } from "react";

/**
 * Shared Workbench surfaces (decorative only). Every label/value passed in stays live,
 * native text; the textures are text-free bundled images styled in styles.css (.wbk-*).
 */
type P = { children?: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode };

const Head = ({ title, actions }: P) => title || actions ? (
  <div className="wbk-head"><h2 className="wbk-title">{title}</h2>{actions ? <div className="wbk-actions">{actions}</div> : null}</div>
) : null;

/** Worn blue file folder with layered cream paper insert. */
export function WbFolder({ children, className = "" }: P) {
  return <section className={`wbk-folder ${className}`}><div className="wbk-folder-back" aria-hidden="true" /><div className="wbk-folder-paper">{children}</div></section>;
}

/** Stage progression; purely a display of the real current stage. */
export function WbStages({ stages, current, label = "Lead stage" }: { stages: readonly string[]; current: string; label?: string }) {
  const idx = stages.indexOf(current);
  return <ol aria-label={label} className="wbk-stages">{stages.map((s, i) => (
    <li key={s} aria-current={i === idx ? "step" : undefined} data-state={i < idx ? "done" : i === idx ? "current" : "todo"} className="wbk-stage">{i < idx ? "✓ " : ""}{s}</li>
  ))}</ol>;
}

/** Worn file-folder tabs for switching sections. */
export function WbFileTabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; icon?: typeof import("lucide-react").FileText }[]; value: T; onChange: (id: T) => void; label: string }) {
  return <nav aria-label={label} className="wbk-tabs">{tabs.map((t, i) => (
    <button key={t.id} type="button" aria-pressed={value === t.id} onClick={() => onChange(t.id)} className={`wbk-tab wbk-tab-${i % 4}`}>{t.icon ? <t.icon className="h-4 w-4" aria-hidden="true" /> : null}{t.label}</button>
  ))}</nav>;
}

/** Graph paper sheet, optionally with a scratched yellow ruler along the top. */
export function WbGraph({ children, className = "", title, actions, ruler }: P & { ruler?: boolean }) {
  return <section className={`wbk-graph ${className}`}>{ruler && <div className="wbk-ruler" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <span key={i}>{i + 1}</span>)}</div>}<div className="wbk-pad"><Head title={title} actions={actions} />{children}</div></section>;
}

/** Scuffed green clipboard with a tarnished metal clip. */
export function WbClipboard({ children, className = "", title, actions }: P) {
  return <section className={`wbk-clip ${className}`}><span className="wbk-clip-metal" aria-hidden="true" /><div className="wbk-clip-paper"><Head title={title} actions={actions} />{children}</div></section>;
}

/** Wood-framed erased chalkboard. */
export function WbChalk({ children, className = "", title }: P) {
  return <section className={`wbk-chalk ${className}`}><div className="wbk-chalk-board">{title ? <h2 className="wbk-chalk-title">{title}</h2> : null}{children}</div></section>;
}

/** Blue-bound ring binder page. */
export function WbBinder({ children, className = "", title, actions }: P) {
  return <section className={`wbk-binder ${className}`}><span className="wbk-rings" aria-hidden="true"><i /><i /><i /><i /><i /></span><div className="wbk-binder-paper"><Head title={title} actions={actions} />{children}</div></section>;
}

/** Cream slip with a paper clip (appointments, small notes). */
export function WbSlip({ children, className = "", title, actions }: P) {
  return <section className={`wbk-slip ${className}`}><span className="wbk-paperclip" aria-hidden="true" /><Head title={title} actions={actions} />{children}</section>;
}

/** Ruled ledger / log paper. */
export function WbLedger({ children, className = "", title, actions }: P) {
  return <section className={`wbk-ledger ${className}`}><div className="wbk-pad"><Head title={title} actions={actions} />{children}</div></section>;
}
