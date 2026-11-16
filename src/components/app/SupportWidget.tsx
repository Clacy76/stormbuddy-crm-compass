import { useState } from "react";
import { LifeBuoy, X } from "lucide-react";
import { toast } from "sonner";
import { AskStormBuddy } from "./AskStormBuddy";
import { useSupport } from "./SupportContext";
import { useCompany } from "@/lib/company";
import { useServerFn } from "@tanstack/react-start";
import { createSupportTicket } from "@/lib/support.functions";

export function SupportWidget() {
  const [open, setOpen] = useState(false);
  const { addTicket } = useSupport();
  const { active } = useCompany();
  const createTicket = useServerFn(createSupportTicket);
  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open && (
        <div className="mb-3 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-border bg-card shadow-elevated animate-rise">
          <div className="flex items-center justify-between bg-storm px-4 py-3 text-navy-foreground">
            <div><p className="font-display font-bold">Ask StormBuddy</p><p className="text-xs text-navy-foreground/70">Help assistant</p></div>
            <button onClick={() => setOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
          </div>
          <AskStormBuddy compact onEscalate={(q) => {
            if (!active.isSandbox) {
              void createTicket({ data: { companyId: active.companyId, subject: q.trim().length >= 3 ? q.trim().slice(0, 160) : "Help requested from Ask StormBuddy", details: q.trim() || "I'd like to talk to a person.", category: "General", priority: "High" } })
                .then(async () => { toast.success("Support request saved for Super Admin review. No email was sent."); setOpen(false); })
                .catch((error) => toast.error(error instanceof Error ? error.message : "Support request could not be saved"));
              return;
            }
            const t = addTicket({ subject: q || "Help requested from chat widget", customer: "You (demo user)", company: "Demo Roofing Co.", channel: "Chat", priority: "High", status: "Open", assignee: "Unassigned", category: "General", messages: [{ from: "customer", author: "You", text: q || "I'd like to talk to a person.", time: "now" }] });
            toast.success(`Escalated as ${t.id}`, { description: "Added to the demo support inbox. No real agent is notified." });
            setOpen(false);
          }} />
        </div>
      )}
      <button onClick={() => setOpen(!open)} className="ml-auto flex items-center gap-1.5 rounded-full border border-border bg-storm px-3 py-1.5 text-xs font-semibold text-navy-foreground shadow-lg transition hover:brightness-110" aria-label="Open support chat">
        <LifeBuoy className="h-3.5 w-3.5" />
        Help
      </button>
    </div>
  );
}
