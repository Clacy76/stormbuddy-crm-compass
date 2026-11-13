import { z } from "zod";

export const timezoneSchema = z.string().max(100).refine((value) => {
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }); return true; } catch { return false; }
}, "Choose a valid timezone");

export const handoffInputSchema = z.object({
  companyId: z.string().uuid(),
  jobId: z.string().trim().min(1).max(100),
  leadId: z.string().trim().max(100).default(""),
  requestId: z.string().uuid(),
  installDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startWindow: z.string().trim().min(1, "Enter the customer-agreed start time or window").max(80),
  timezone: timezoneSchema,
  customerAgreed: z.literal(true, { message: "Confirm that the customer agreed to this date and time" }),
  notes: z.string().max(4000),
  context: z.object({
    documents: z.array(z.object({ title: z.string().max(240), status: z.string().max(80) })).max(30),
    checklist: z.array(z.object({ label: z.string().max(240), status: z.string().max(80) })).max(30),
  }),
});

export const reviewInputSchema = z.object({
  handoffId: z.string().uuid(),
  installDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startWindow: z.string().trim().min(1).max(80),
  timezone: timezoneSchema,
  customerReconfirmed: z.boolean(),
  note: z.string().max(4000),
});

export type HandoffContext = z.infer<typeof handoffInputSchema>["context"];
export type ProductionHandoff = {
  id: string; company_id: string; job_rec_id: string; lead_rec_id: string | null;
  customer: string; address: string; salesperson_name: string; install_date: string;
  start_window: string; timezone: string; customer_agreed: boolean; notes: string;
  job_context: HandoffContext; status: "pending_owner" | "approved";
  reviewed_by: string | null; reviewed_at: string | null; review_note: string;
  customer_reconfirmed: boolean; created_at: string; updated_at: string;
};

export function scheduleChanged(handoff: Pick<ProductionHandoff, "install_date" | "start_window" | "timezone">, next: { installDate: string; startWindow: string; timezone: string }) {
  return handoff.install_date !== next.installDate || handoff.start_window !== next.startWindow.trim() || handoff.timezone !== next.timezone;
}

export function reviewBlocker(changed: boolean, customerReconfirmed: boolean) {
  return changed && !customerReconfirmed ? "Customer reconfirmation is required for the revised schedule." : null;
}
