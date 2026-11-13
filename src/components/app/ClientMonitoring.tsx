import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { MapPinned, MessageSquare, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useCrm } from "@/components/app/CrmContext";

/** Client homes under roof monitoring (moved here from the old Canvassing page). */
export function ClientMonitoring() {
  const { clients, setClients } = useCrm();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("All clients");
  const [selected, setSelected] = useState(clients[0]?.id);
  const visible = clients.filter((c) => `${c.name} ${c.address}`.toLowerCase().includes(q.toLowerCase()) && (filter !== "Storm affected" || c.affected) && (filter !== "HarborShield 360" || c.harbor.toLowerCase().includes("connected")));
  const client = clients.find((c) => c.id === selected);
  return (
    <section className="rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
        <h3 className="flex items-center gap-2 font-semibold"><MapPinned className="h-4 w-4 text-ink-primary" />Monitored client homes <Badge variant="secondary">{visible.length}</Badge></h3>
        <div className="flex flex-wrap gap-1">{["All clients", "Storm affected", "HarborShield 360"].map((f) => <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>{f}</Button>)}</div>
      </div>
      <div className="grid md:grid-cols-[1fr_300px]">
        <div className="border-b border-border md:border-b-0 md:border-r">
          <div className="p-3"><Input placeholder="Search clients or address" aria-label="Search monitored clients" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="max-h-72 overflow-y-auto">{visible.map((c) => (
            <button key={c.id} className={`block w-full border-t border-border p-3 text-left ${selected === c.id ? "bg-primary/5" : ""}`} onClick={() => setSelected(c.id)}>
              <span className="block font-semibold">{c.name}</span><span className="block text-xs text-muted-foreground">{c.address}</span>
              {c.affected && <span className="mt-1 block text-xs text-warning-ink">Storm impact flagged</span>}
            </button>))}
            {!visible.length && <p className="p-5 text-sm text-muted-foreground">No clients match.</p>}
          </div>
        </div>
        {client && <div className="space-y-3 p-4"><h4 className="font-bold">{client.name}</h4>
          <label className="flex items-center justify-between gap-3 text-sm">Roof monitoring<Switch checked={client.monitored} onCheckedChange={(checked) => setClients((p) => p.map((c) => (c.id === client.id ? { ...c, monitored: checked } : c)))} /></label>
          <p className="text-xs text-muted-foreground">HarborShield: {client.harbor}</p>
          <Button asChild variant="outline" className="w-full"><Link to="/dashboard/chat"><MessageSquare />Client conversations</Link></Button>
          <Button asChild className="w-full"><Link to="/dashboard/harborshield"><ShieldCheck />HarborShield 360</Link></Button>
        </div>}
      </div>
      <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Client homes and monitoring choices are saved to this company.</p>
    </section>
  );
}
