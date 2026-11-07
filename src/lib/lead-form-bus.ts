/** Browser-only hand-off so Stormy's voice call can open, fill and save the real Add lead form. */
export type LeadFormFields = { name?: string; street?: string; city?: string; state?: string; zip?: string; propertyType?: "Residential" | "Commercial"; source?: string; value?: number };
export type LeadFormCommand = { action: "open" | "fill" | "save" | "cancel"; fields?: LeadFormFields };

let pending: LeadFormCommand[] = [];
const listeners = new Set<(c: LeadFormCommand) => void>();

export function sendLeadForm(cmd: LeadFormCommand) {
  if (listeners.size) listeners.forEach((l) => l(cmd));
  else pending.push(cmd);
}
/** The Leads page subscribes; commands sent before it mounted are replayed. */
export function onLeadForm(fn: (c: LeadFormCommand) => void) {
  listeners.add(fn);
  const queued = pending; pending = [];
  queued.forEach(fn);
  return () => { listeners.delete(fn); };
}
