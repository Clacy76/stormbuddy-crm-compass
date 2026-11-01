import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Search, ShieldCheck, MessageSquare, MapPinned, CloudHail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useCrm } from "@/components/app/CrmContext";
import crmMap from "@/assets/crm-monitoring-map.jpg";
import { DemoNotice } from "@/components/app/CrmUi";
import { demoPageMeta } from "@/lib/page-meta";
export const Route = createFileRoute("/_authenticated/dashboard/canvassing")({ head: () => demoPageMeta("Canvassing & Client Map", "Explore fictional client properties and simulated storm monitoring in StormBuddy."), component: Canvassing });
function Canvassing() {
  const { clients, setClients } = useCrm();
  const [q,setQ] = useState("");
  const [filter,setFilter] = useState("All clients");
  const [selected,setSelected] = useState(clients[0]?.id);
    const visible = clients.filter(c => `${c.name} ${c.address}`.toLowerCase().includes(q.toLowerCase()) && (filter !== "Storm affected" || c.affected) && (filter !== "HarborShield 360" || c.harbor === "Connected (demo)"));
  const client = clients.find(c => c.id === selected);
  return <div className="space-y-4">
    <DemoNotice>The map is a screenshot of the real StormBuddy CRM, where every yellow pin is a monitored client home. The client list beside it is fictional demo data.</DemoNotice>
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-1">{["All clients","Storm affected","HarborShield 360"].map(f => <Button key={f} variant={filter === f ? "default" : "outline"} size="sm" onClick={() => setFilter(f)}>{f}</Button>)}</div><Button asChild size="sm" variant="hero"><a href="https://app.stormbuddy.co/login"><CloudHail />Open live map in CRM</a></Button></div>
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <div className="relative h-[560px] overflow-hidden rounded-lg border border-border"><img src={crmMap} alt="StormBuddy CRM map with monitored client homes across Dallas–Fort Worth" className="h-full w-full object-cover" /><div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1 rounded-full border border-border bg-card p-1 text-xs font-semibold shadow-md">{["Radar","Satellite","Hail","FutureCast"].map((t,i)=><span key={t} className={`rounded-full px-3 py-1 ${i===0?"bg-primary text-primary-foreground":""}`}>{t}</span>)}</div><span className="absolute right-3 top-3 rounded-full bg-card px-2 py-1 text-[10px] font-bold text-ink-primary shadow">Screenshot of the StormBuddy CRM</span></div>
      <aside className="min-w-0 rounded-lg border border-border bg-card">
        <div className="border-b border-border p-4"><h2 className="flex items-center gap-2 font-semibold"><MapPinned className="h-4 w-4 text-ink-primary" />Client properties <Badge variant="secondary">{visible.length}</Badge></h2><Input className="mt-3" placeholder="Search clients or address" aria-label="Search map clients" value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="max-h-64 overflow-y-auto">{visible.map(c => <Button key={c.id} variant="ghost" className={`h-auto w-full justify-start whitespace-normal rounded-none border-b border-border p-3 text-left ${selected === c.id ? "bg-primary/5" : ""}`} onClick={() => setSelected(c.id)}><span className="min-w-0"><span className="block font-semibold">{c.name}</span><span className="block text-xs text-muted-foreground">{c.address}</span>{c.affected && <span className="mt-1 block text-xs text-warning-ink">Simulated storm impact</span>}</span></Button>)}{!visible.length && <p className="p-5 text-sm text-muted-foreground">No clients match.</p>}</div>
        {client && <div className="space-y-3 p-4"><h3 className="font-bold">{client.name}</h3><label className="flex items-center justify-between gap-3 text-sm">Roof monitoring<Switch checked={client.monitored} onCheckedChange={checked => setClients(p => p.map(c => c.id === client.id ? { ...c, monitored: checked } : c))} /></label><p className="text-xs text-muted-foreground">HarborShield: {client.harbor}</p><Button asChild variant="outline" className="w-full"><Link to="/dashboard/chat"><MessageSquare />Client conversations</Link></Button><Button asChild className="w-full"><Link to="/dashboard/harborshield"><ShieldCheck />HarborShield 360</Link></Button></div>}
      </aside>
    </div>
  </div>;
}