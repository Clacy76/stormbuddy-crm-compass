import { useState } from "react";
import { LifeBuoy, X } from "lucide-react";
import { toast } from "sonner";
import { AskStormBuddy } from "./AskStormBuddy";
import { useSupport } from "./SupportContext";

export function SupportWidget() {
  const [open, setOpen] = useState(false);
  const { addTicket } = useSupport();
  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open && (
        <div className="mb-3 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-border bg-card shadow-elevated animate-rise">
          <div className="flex items-center justify-between bg-storm px-4 py-3 text-navy-foreground">
            <div><p className="font-display font-bold">Ask StormBuddy</p><p className="text-xs text-navy-foreground/70">Simulated assistant · demo</p></div>
            <button onClick={() => setOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
          </div>
          <AskStormBuddy compact onEscalate={(q) => {
            const t = addTicket({ subject: q || "Help requested from chat widget", customer: "You (demo user)", company: "Demo Roofing Co.", channel: "Chat", priority: "High", status: "Open", assignee: "Unassigned", category: "General", messages: [{ from: "customer", author: "You", text: q || "I'd like to talk to a person.", time: "now" }] });
            toast.success(`Escalated as ${t.id}`, { description: "Added to the demo support inbox. No real agent is notified." });
            setOpen(false);
          }} />
        </div>
      )}
      <button onClick={() => setOpen(!open)} className="relative ml-auto grid h-14 w-14 place-items-center rounded-full bg-electric text-primary-foreground shadow-glow" aria-label="Open support chat">
        <span className="absolute inset-0 rounded-full bg-primary/40 animate-pulse-ring" />
        <LifeBuoy className="relative h-6 w-6" />
      </button>
    </div>
  );
}
