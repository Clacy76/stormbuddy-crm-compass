import { createContext, useContext, useState, type ReactNode } from "react";
import { initialTickets, type Ticket } from "@/lib/demo-data";

interface Ctx { tickets: Ticket[]; setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>; addTicket: (t: Omit<Ticket, "id" | "updated">) => Ticket; }
// Keep one context instance across hot reloads so a mounted provider never mismatches its consumers.
const g = globalThis as { __stormbuddySupportCtx?: React.Context<Ctx | null> };
const SupportCtx = (g.__stormbuddySupportCtx ??= createContext<Ctx | null>(null));

export function SupportProvider({ children }: { children: ReactNode }) {
  const [tickets, setTickets] = useState<Ticket[]>(initialTickets);
  const addTicket: Ctx["addTicket"] = (t) => {
    const n = { ...t, id: `T-${5822 + tickets.length - initialTickets.length}`, updated: "just now" };
    setTickets((p) => [n, ...p]);
    return n;
  };
  return <SupportCtx.Provider value={{ tickets, setTickets, addTicket }}>{children}</SupportCtx.Provider>;
}
export const useSupport = () => {
  const c = useContext(SupportCtx);
  if (!c) throw new Error("useSupport outside provider");
  return c;
};
