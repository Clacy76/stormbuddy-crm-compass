export const SUPPORT_STATUSES = ["Open", "Pending", "Resolved"] as const;
export const SUPPORT_PRIORITIES = ["Low", "Normal", "High", "Urgent"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

export interface SupportTicket {
  id: string;
  company_id: string;
  requester_id: string;
  subject: string;
  category: string;
  priority: SupportPriority;
  status: SupportStatus;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  company_name?: string;
  requester_label?: string;
}

export interface SupportMessage {
  id: string;
  ticket_id: string;
  author_id: string;
  body: string;
  internal: boolean;
  created_at: string;
}

export function validateSupportRequest(subject: string, details: string) {
  const errors: string[] = [];
  if (subject.trim().length < 3 || subject.length > 160) errors.push("Enter a subject from 3 to 160 characters.");
  if (!details.trim() || details.length > 8000) errors.push("Enter details up to 8,000 characters.");
  return errors;
}

export function validateSupportReply(body: string) {
  return body.trim().length > 0 && body.length <= 8000;
}

/** Requesters never see another author's internal note; staff may see their own and other staff notes. */
export function visibleSupportMessage(message: SupportMessage, userId: string, staff: boolean) {
  return !message.internal || message.author_id === userId || staff;
}
