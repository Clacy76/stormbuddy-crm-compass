import { useEffect, useState } from "react";
import { CalendarDays, ClipboardCheck, MapPin, Trash2, UserRound } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { CalendarEvent } from "@/lib/crm-demo";
import type { Lead } from "@/lib/demo-data";
import { withAppointmentLead } from "@/lib/appointments";

export const appointmentCategories = ["Inspection", "Repair", "Installation", "Replacement", "Maintenance", "Consultation", "Emergency", "Other"];

export function AppointmentEditor({
  event,
  leads,
  open,
  isNew = false,
  onOpenChange,
  onSave,
  onDelete,
}: {
  event: CalendarEvent | null;
  /** Only company leads already authorized by the CRM loader are accepted here. */
  leads: Lead[];
  open: boolean;
  isNew?: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (event: CalendarEvent) => void | Promise<void>;
  onDelete?: (id: string) => void;
}) {
  const [form, setForm] = useState<CalendarEvent | null>(event);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setForm(event ? { ...event } : null);
    setSaving(false);
  }, [event]);
  if (!form) return null;

  const set = (patch: Partial<CalendarEvent>) => setForm((current) => (current ? { ...current, ...patch } : current));
  const selectedLead = leads.find((lead) => lead.id === form.leadId);
  const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "your local timezone";
  const shownTimeZone = form.timeZone || browserTimeZone;
  const save = async () => {
    if (!selectedLead || saving) return;
    setSaving(true);
    try {
      await onSave(withAppointmentLead({ ...form, timeZone: form.timeZone || browserTimeZone }, selectedLead));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isNew ? "Schedule appointment" : "Edit appointment"}</DialogTitle>
          <DialogDescription>Choose the exact lead. The appointment stays linked by lead ID, not by name.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => { e.preventDefault(); void save(); }}
        >
          <div>
            <Label htmlFor="appt-client">Client / lead</Label>
            <select
              id="appt-client"
              aria-label="Client or lead"
              value={form.leadId ?? ""}
              required
              disabled={!leads.length || saving}
              onChange={(e) => {
                const nextLead = leads.find((lead) => lead.id === e.target.value);
                if (nextLead) setForm((current) => current ? withAppointmentLead(current, nextLead) : current);
              }}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="" disabled>{leads.length ? "Choose a client / lead" : "No authorized leads available"}</option>
              {leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.name} — {lead.address}</option>)}
            </select>
            {!leads.length && <p className="mt-1 text-xs text-muted-foreground">Add a lead first, then schedule its appointment. <Link to="/dashboard/leads" className="font-semibold text-primary underline">Open Leads</Link></p>}
            {form.client && !selectedLead && <p className="mt-1 text-xs text-warning-ink">This older appointment has no unique lead link. Choose the correct lead before saving.</p>}
          </div>

          {selectedLead ? (
            <div className="space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm" aria-live="polite">
              <p className="flex items-start gap-2 font-semibold text-ink"><UserRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>Appointment for {selectedLead.name}</span></p>
              <p className="flex items-start gap-2 text-muted-foreground"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /><span>{selectedLead.address}</span></p>
              <p className="pl-6 text-xs text-muted-foreground">{[selectedLead.phone, selectedLead.email].filter(Boolean).join(" · ") || "No phone or email on this lead"}</p>
              <p className="pl-6 text-xs text-muted-foreground">Assigned rep: {selectedLead.rep}</p>
            </div>
          ) : <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">Select a lead to confirm the client, property, contact and assigned rep.</p>}

          <div><Label htmlFor="appt-title">Event title</Label><Input id="appt-title" value={form.title} onChange={(e) => set({ title: e.target.value })} required disabled={saving} /></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><Label htmlFor="appt-date">Date</Label><Input id="appt-date" type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} required disabled={saving} /></div>
            <div><Label htmlFor="appt-time">Time</Label><Input id="appt-time" type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} required disabled={saving} /><p className="mt-1 text-[11px] text-muted-foreground">Local time · {shownTimeZone}</p></div>
          </div>
          <div><Label htmlFor="appt-category">Appointment type</Label><select id="appt-category" value={form.category} onChange={(e) => set({ category: e.target.value })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" disabled={saving}>{appointmentCategories.map((category) => <option key={category}>{category}</option>)}</select></div>
          {!isNew && form.category === "Inspection" && selectedLead && <Button type="button" variant="outline" asChild className="w-full"><Link to="/dashboard/health-reports" search={{ lead: selectedLead.id }}><ClipboardCheck className="h-4 w-4" />Open Property Inspections for {selectedLead.name}</Link></Button>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
            <Button type="submit" className="min-h-11 flex-1" disabled={!selectedLead || saving}>{saving ? "Saving…" : isNew ? "Save appointment" : "Save changes"}</Button>
            {onDelete && <Button type="button" variant="outline" className="min-h-11" disabled={saving} onClick={() => onDelete(form.id)}><Trash2 className="h-4 w-4" />Remove</Button>}
          </div>
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />Saved to this company and shown on the linked lead and Calendar. No notification is sent.</p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
