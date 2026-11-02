import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Clock, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCrm } from "@/components/app/CrmContext";
import { DemoNotice, MetricRow } from "@/components/app/CrmUi";
import { demoPageMeta } from "@/lib/page-meta";
import { AppointmentEditor, appointmentCategories } from "@/components/app/AppointmentEditor";
import type { CalendarEvent } from "@/lib/crm-demo";
export const Route = createFileRoute("/_authenticated/dashboard/calendar")({ head: () => demoPageMeta("Schedule Manager", "Manage fictional inspections, appointments and installation schedules in StormBuddy."), component: Schedule });
const categories = appointmentCategories;
function Schedule() {
  const { events,setEvents,clients } = useCrm();
  const [month,setMonth] = useState(new Date(2026,9,1));
  const [view,setView] = useState("Month");
  const [filters,setFilters] = useState(categories);
  const [open,setOpen] = useState(false);
  const [editing,setEditing] = useState<CalendarEvent | null>(null);
  const [selectedDate,setSelectedDate] = useState("2026-10-27");
  const year=month.getFullYear(), m=month.getMonth();
  const first = new Date(year,m,1).getDay();
  const days = new Date(year,m+1,0).getDate();
  const dateString = (day:number) => `${year}-${String(m+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
  const filtered = events.filter(e => filters.includes(e.category));
  const shown = filtered.filter(e => e.date.startsWith(`${year}-${String(m+1).padStart(2,"0")}`)).sort((a,b) => (a.date+a.time).localeCompare(b.date+b.time));
  return <div className="space-y-4"><DemoNotice />
    <MetricRow items={[{label:"Appointments",value:events.length,icon:CalendarDays},{label:"Inspections",value:events.filter(e => e.category === "Inspection").length,icon:Check},{label:"Upcoming (demo)",value:events.filter(e => e.date >= "2026-10-26").length,icon:Clock},{label:"Today · Oct 26",value:events.filter(e => e.date === "2026-10-26").length,icon:CalendarPlus}]} />
    <p className="text-xs text-muted-foreground">Select an appointment to change its time, date, category or client.</p>
    <div className="grid gap-4 rounded-lg border border-border bg-card lg:grid-cols-[190px_1fr]">
      <aside className="space-y-4 border-b border-border p-4 lg:border-b-0 lg:border-r"><Button className="w-full" onClick={() => setOpen(true)}><CalendarPlus />Add event</Button><h2 className="text-sm font-semibold">Event filters</h2><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.length === categories.length} onChange={e => setFilters(e.target.checked ? categories : [])} />View all</label>{categories.map(c => <label key={c} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.includes(c)} onChange={e => setFilters(p => e.target.checked ? [...p,c] : p.filter(x => x !== c))} />{c}</label>)}</aside>
      <div className="min-w-0 p-4"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Button size="icon" variant="ghost" aria-label="Previous month" onClick={() => setMonth(new Date(year,m-1,1))}><ChevronLeft /></Button><Button size="icon" variant="ghost" aria-label="Next month" onClick={() => setMonth(new Date(year,m+1,1))}><ChevronRight /></Button><h2 className="font-bold">{month.toLocaleDateString("en-US",{month:"long",year:"numeric"})}</h2></div><div className="flex gap-1">{["Month","List"].map(v => <Button size="sm" key={v} variant={view===v?"default":"ghost"} onClick={() => setView(v)}>{v}</Button>)}</div></div>
        {view === "Month" ? <div className="overflow-x-auto"><div className="min-w-[570px]"><div className="grid grid-cols-7 border-b border-border">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => <p key={d} className="p-2 text-center text-xs text-muted-foreground">{d}</p>)}</div><div className="grid grid-cols-7">{Array.from({length:Math.ceil((first+days)/7)*7},(_,i) => {const d=i-first+1;const valid=d>0 && d<=days;return <div key={i} className={`min-h-[100px] border-b border-r border-border p-1 ${valid&&d===26&&m===9?"bg-primary/5":""}`}>{valid && <><Button variant="ghost" size="sm" className="h-6 w-7 p-0 text-xs" aria-label={`Add event on ${dateString(d)}`} onClick={() => {setSelectedDate(dateString(d));setOpen(true);}}>{d}</Button>{filtered.filter(e => e.date === dateString(d)).map(e => <button key={e.id} onClick={() => setEditing(e)} className="mt-1 block w-full truncate rounded border-l-2 border-primary bg-primary/10 p-1 text-left text-[10px] text-ink-primary transition hover:bg-primary/20"><span className="font-semibold">{e.time}</span> {e.title}</button>)}</>}</div>;})}</div></div></div> : <div className="divide-y divide-border">{shown.map(e => <button key={e.id} onClick={() => setEditing(e)} className="flex w-full items-center justify-between gap-4 rounded-md px-2 py-4 text-left transition hover:bg-muted"><div><p className="font-semibold">{e.title}</p><p className="text-sm text-muted-foreground">{e.client} · {e.category}</p></div><p className="text-sm">{e.date} · {e.time}</p></button>)}{!shown.length && <p className="py-8 text-center text-muted-foreground">No appointments this month.</p>}</div>}
      </div>
    </div>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Add event</DialogTitle></DialogHeader><form className="space-y-3" onSubmit={e => {e.preventDefault();const f=new FormData(e.currentTarget);setEvents(p => [...p,{id:crypto.randomUUID(),title:String(f.get("title")),date:String(f.get("date")),time:String(f.get("time")),category:String(f.get("category")),client:String(f.get("client"))}]);setOpen(false);}}><div><Label htmlFor="event-title">Event title</Label><Input id="event-title" name="title" required /></div><div className="grid grid-cols-2 gap-3"><div><Label htmlFor="event-date">Date</Label><Input id="event-date" name="date" type="date" defaultValue={selectedDate} required /></div><div><Label htmlFor="event-time">Time</Label><Input id="event-time" name="time" type="time" defaultValue="09:00" required /></div></div><div><Label htmlFor="event-category">Category</Label><select id="event-category" name="category" className="h-9 w-full rounded-md border border-input bg-background px-3">{categories.map(c => <option key={c}>{c}</option>)}</select></div><div><Label htmlFor="event-client">Client</Label><select id="event-client" name="client" className="h-9 w-full rounded-md border border-input bg-background px-3">{clients.map(c => <option key={c.id}>{c.name}</option>)}</select></div><Button type="submit" className="w-full">Save event (demo)</Button></form></DialogContent></Dialog>
    <AppointmentEditor event={editing} clients={clients.map(c => c.name)} open={!!editing} onOpenChange={o => { if (!o) setEditing(null); }} onSave={ev => { setEvents(p => p.map(x => x.id === ev.id ? ev : x)); setEditing(null); }} onDelete={id => { setEvents(p => p.filter(x => x.id !== id)); setEditing(null); }} />
  </div>;
}
