import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Clock, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCrm } from "@/components/app/CrmContext";
import { DemoNotice, MetricRow } from "@/components/app/CrmUi";
import { demoPageMeta } from "@/lib/page-meta";
import { AppointmentEditor, appointmentCategories } from "@/components/app/AppointmentEditor";
import type { CalendarEvent } from "@/lib/crm-demo";
import { createAppointment, localDateInputValue } from "@/lib/appointments";

export const Route = createFileRoute("/_authenticated/dashboard/calendar")({
  validateSearch: (search: Record<string, unknown>): { new?: boolean; lead?: string; category?: string } => ({
    ...(search["new"] === true || search["new"] === "true" ? { new: true } : {}),
    ...(typeof search["lead"] === "string" && search["lead"] ? { lead: search["lead"] } : {}),
    ...(typeof search["category"] === "string" && search["category"] ? { category: search["category"] } : {}),
  }),
  head: () => demoPageMeta("Schedule Manager", "Manage fictional inspections, appointments and installation schedules in StormBuddy."),
  component: Schedule,
});

const categories = appointmentCategories;
type EditorState = { event: CalendarEvent; isNew: boolean };

function Schedule() {
  const { events, setEvents, leads, loaded, saveRecord } = useCrm();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = localDateInputValue();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [view, setView] = useState("Month");
  const [filters, setFilters] = useState(categories);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const handledRequest = useRef("");

  const openNew = (date = today, leadId?: string, requestedCategory?: string) => {
    const lead = leadId ? leads.find((item) => item.id === leadId) : undefined;
    const category = requestedCategory && categories.includes(requestedCategory) ? requestedCategory : "Inspection";
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    setEditor({ event: createAppointment({ id: crypto.randomUUID(), date, category, ...(lead ? { lead } : {}), ...(timeZone ? { timeZone } : {}) }), isNew: true });
  };

  useEffect(() => {
    const requestKey = `${search.new ? "new" : ""}|${search.lead ?? ""}|${search.category ?? ""}`;
    if (!requestKey.replace(/[|]/g, "")) {
      handledRequest.current = "";
      return;
    }
    if (!loaded || handledRequest.current === requestKey) return;
    handledRequest.current = requestKey;
    if (search.lead && !leads.some((lead) => lead.id === search.lead)) {
      toast.error("That lead is not available in your company access. Choose a lead from Calendar instead.");
    } else {
      openNew(today, search.lead, search.category);
    }
    void navigate({ to: "/dashboard/calendar", search: {}, replace: true });
  }, [loaded, search.new, search.lead, search.category, leads, navigate, today]);

  const year = month.getFullYear(), m = month.getMonth();
  const first = new Date(year, m, 1).getDay();
  const days = new Date(year, m + 1, 0).getDate();
  const dateString = (day: number) => `${year}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const filtered = events.filter((event) => filters.includes(event.category));
  const shown = filtered.filter((event) => event.date.startsWith(`${year}-${String(m + 1).padStart(2, "0")}`)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const save = async (event: CalendarEvent) => {
    if (!await saveRecord("appointments", event.id, event)) return;
    setEvents((current) => current.some((item) => item.id === event.id) ? current.map((item) => item.id === event.id ? event : item) : [...current, event]);
    setEditor(null);
    toast.success(editor?.isNew ? `Appointment saved for ${event.client}` : "Appointment changes saved");
  };

  return <div className="space-y-4"><DemoNotice />
    <MetricRow items={[{ label: "Appointments", value: events.length, icon: CalendarDays }, { label: "Inspections", value: events.filter((event) => event.category === "Inspection").length, icon: Check }, { label: "Upcoming", value: events.filter((event) => event.date >= today).length, icon: Clock }, { label: `Today · ${today}`, value: events.filter((event) => event.date === today).length, icon: CalendarPlus }]} />
    <p className="text-xs text-muted-foreground">Select an appointment to change its time, date, type or exact linked lead.</p>
    <div className="grid gap-4 rounded-lg border border-border bg-card lg:grid-cols-[190px_1fr]">
      <aside className="space-y-4 border-b border-border p-4 lg:border-b-0 lg:border-r"><Button className="min-h-11 w-full" onClick={() => openNew()}><CalendarPlus />Add event</Button><h2 className="text-sm font-semibold">Event filters</h2><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.length === categories.length} onChange={(e) => setFilters(e.target.checked ? categories : [])} />View all</label>{categories.map((category) => <label key={category} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.includes(category)} onChange={(e) => setFilters((current) => e.target.checked ? [...current, category] : current.filter((item) => item !== category))} />{category}</label>)}</aside>
      <div className="min-w-0 p-4"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Button size="icon" variant="ghost" aria-label="Previous month" onClick={() => setMonth(new Date(year, m - 1, 1))}><ChevronLeft /></Button><Button size="icon" variant="ghost" aria-label="Next month" onClick={() => setMonth(new Date(year, m + 1, 1))}><ChevronRight /></Button><h2 className="font-bold">{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2></div><div className="flex gap-1">{["Month", "List"].map((item) => <Button size="sm" key={item} variant={view === item ? "default" : "ghost"} onClick={() => setView(item)}>{item}</Button>)}</div></div>
        {view === "Month" ? <div className="overflow-x-auto"><div className="min-w-[570px]"><div className="grid grid-cols-7 border-b border-border">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <p key={day} className="p-2 text-center text-xs text-muted-foreground">{day}</p>)}</div><div className="grid grid-cols-7">{Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => { const day = i - first + 1; const valid = day > 0 && day <= days; return <div key={i} className={`min-h-[100px] border-b border-r border-border p-1 ${valid && dateString(day) === today ? "bg-primary/5" : ""}`}>{valid && <><Button variant="ghost" size="sm" className="h-6 w-7 p-0 text-xs" aria-label={`Add event on ${dateString(day)}`} onClick={() => openNew(dateString(day))}>{day}</Button>{filtered.filter((event) => event.date === dateString(day)).map((event) => <button key={event.id} onClick={() => setEditor({ event, isNew: false })} className="mt-1 block w-full truncate rounded border-l-2 border-primary bg-primary/10 p-1 text-left text-[10px] text-ink-primary transition hover:bg-primary/20"><span className="font-semibold">{event.time}</span> {event.title}</button>)}</>}</div>; })}</div></div></div> : <div className="divide-y divide-border">{shown.map((event) => <button key={event.id} onClick={() => setEditor({ event, isNew: false })} className="flex w-full items-center justify-between gap-4 rounded-md px-2 py-4 text-left transition hover:bg-muted"><div><p className="font-semibold">{event.title}</p><p className="text-sm text-muted-foreground">{event.client} · {event.category}</p></div><p className="text-sm">{event.date} · {event.time}</p></button>)}{!shown.length && <p className="py-8 text-center text-muted-foreground">No appointments this month.</p>}</div>}
      </div>
    </div>
    <AppointmentEditor event={editor?.event ?? null} leads={leads} isNew={editor?.isNew ?? false} open={!!editor} onOpenChange={(open) => { if (!open) setEditor(null); }} onSave={save} {...(editor && !editor.isNew ? { onDelete: (id: string) => { setEvents((current) => current.filter((event) => event.id !== id)); setEditor(null); } } : {})} />
  </div>;
}
