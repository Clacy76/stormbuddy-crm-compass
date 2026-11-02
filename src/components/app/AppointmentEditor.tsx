import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { CalendarEvent } from "@/lib/crm-demo";

export const appointmentCategories = ["Inspection", "Repair", "Installation", "Replacement", "Maintenance", "Consultation", "Emergency", "Other"];

export function AppointmentEditor({
  event,
  clients,
  open,
  onOpenChange,
  onSave,
  onDelete,
}: {
  event: CalendarEvent | null;
  clients: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (event: CalendarEvent) => void;
  onDelete?: (id: string) => void;
}) {
  const [form, setForm] = useState<CalendarEvent | null>(event);
  useEffect(() => { if (event) setForm(event); }, [event]);
  if (!form) return null;

  const set = (patch: Partial<CalendarEvent>) => setForm((f) => (f ? { ...f, ...patch } : f));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit appointment</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => { e.preventDefault(); onSave(form); }}
        >
          <div><Label htmlFor="appt-title">Event title</Label><Input id="appt-title" value={form.title} onChange={(e) => set({ title: e.target.value })} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="appt-date">Date</Label><Input id="appt-date" type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} required /></div>
            <div><Label htmlFor="appt-time">Time</Label><Input id="appt-time" type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} required /></div>
          </div>
          <div><Label htmlFor="appt-category">Category</Label><select id="appt-category" value={form.category} onChange={(e) => set({ category: e.target.value })} className="h-9 w-full rounded-md border border-input bg-background px-3">{appointmentCategories.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><Label htmlFor="appt-client">Client</Label><select id="appt-client" value={form.client} onChange={(e) => set({ client: e.target.value })} className="h-9 w-full rounded-md border border-input bg-background px-3">{[form.client, ...clients.filter((c) => c !== form.client)].map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="flex gap-2 pt-1">
            <Button type="submit" className="flex-1">Save changes</Button>
            {onDelete && <Button type="button" variant="outline" onClick={() => onDelete(form.id)}><Trash2 className="h-4 w-4" />Remove</Button>}
          </div>
          <p className="text-[11px] text-muted-foreground">Demo workspace — appointments are sample data.</p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
