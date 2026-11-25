import type { CalendarEvent } from "@/lib/crm-demo";
import type { Lead } from "@/lib/demo-data";

export function localDateInputValue(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Start a blank global event or a fully linked lead event. The caller supplies the id. */
export function createAppointment({
  id,
  lead,
  date,
  category = "Inspection",
  time = "09:00",
  timeZone,
}: {
  id: string;
  lead?: Lead;
  date: string;
  category?: string;
  time?: string;
  timeZone?: string;
}): CalendarEvent {
  const draft: CalendarEvent = {
    id,
    title: category === "Inspection" ? "Roof inspection" : "Appointment",
    date,
    time,
    category,
    client: "",
    ...(timeZone ? { timeZone } : {}),
  };
  return lead ? withAppointmentLead(draft, lead) : draft;
}

/** Rebind every lead-derived field together, clearing stale optional contact values. */
export function withAppointmentLead(event: CalendarEvent, lead: Lead): CalendarEvent {
  const {
    address: _oldAddress,
    phone: _oldPhone,
    email: _oldEmail,
    assignee: _oldAssignee,
    ...unchanged
  } = event;
  return {
    ...unchanged,
    leadId: lead.id,
    client: lead.name,
    address: lead.address,
    assignee: lead.rep,
    ...(lead.phone ? { phone: lead.phone } : {}),
    ...(lead.email ? { email: lead.email } : {}),
  };
}

/** IDs are authoritative. Name matching is only a display fallback for an unambiguous legacy event. */
export function appointmentsForLead(events: CalendarEvent[], lead: Lead, authorizedLeads: Lead[]): CalendarEvent[] {
  const sameNameIds = new Set(authorizedLeads.filter((candidate) => candidate.name === lead.name).map((candidate) => candidate.id));
  return events.filter((event) => {
    if (event.leadId) return event.leadId === lead.id;
    return event.client === lead.name && sameNameIds.size === 1;
  });
}
