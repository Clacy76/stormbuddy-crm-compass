import { leads } from "@/lib/demo-data";

export interface ClientProperty { id: string; name: string; address: string; lat: number; lng: number; monitored: boolean; affected: boolean; harbor: "Not connected" | "Connected (demo)"; }
export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  category: string;
  client: string;
  /** Stable company lead association; older name-only records remain readable. */
  leadId?: string;
  address?: string;
  phone?: string;
  email?: string;
  assignee?: string;
  /** IANA zone used for the entered local date/time; legacy events use the viewer's zone. */
  timeZone?: string;
}
export interface PrivateVendor { id: string; name: string; contact: string; email: string; phone: string; category: string; requests: string[]; }
export interface ClientMessage { id: string; sender: "client" | "roofer"; text: string; }
export const clientProperties: ClientProperty[] = leads.slice(0, 6).map((l, i) => ({
  id: l.id, name: l.name, address: l.address,
  lat: [33.0198, 33.1507, 33.1032, 33.1972, 33.0151, 32.9126][i] ?? 33,
  lng: [-96.6989, -96.8236, -96.6706, -96.6398, -96.5389, -96.6389][i] ?? -96.7,
  monitored: true, affected: i === 0 || i === 1, harbor: i === 1 ? "Connected (demo)" : "Not connected",
}));
export const calendarSeed: CalendarEvent[] = [
  { id: "E-1", title: "Roof inspection", date: "2026-10-27", time: "09:00", category: "Inspection", client: "Maria Delgado" },
  { id: "E-2", title: "Shingle delivery", date: "2026-10-28", time: "10:30", category: "Installation", client: "Grace Okafor" },
  { id: "E-3", title: "Proposal review", date: "2026-10-29", time: "14:00", category: "Consultation", client: "Ben Whitaker" },
];
export const vendorSeed: PrivateVendor[] = [
  { id: "V-1", name: "Cedar Fence Works", contact: "Taylor Morgan", email: "taylor@example.com", phone: "(555) 010-0124", category: "Fencing", requests: [] },
  { id: "V-2", name: "Metro Gutter Team", contact: "Chris Rivera", email: "chris@example.com", phone: "(555) 010-0182", category: "Gutters", requests: [] },
];
export function enrollHarborClient(clients: ClientProperty[], id: string) {
  return clients.map((client): ClientProperty => client.id === id ? { ...client, harbor: "Connected (demo)", monitored: true } : client);
}
export function addClientMessage(threads: Record<string, ClientMessage[]>, clientId: string, text: string, id: string) {
  if (!text.trim()) return threads;
  return { ...threads, [clientId]: [...(threads[clientId] ?? []), { id, sender: "roofer" as const, text: text.trim() }] };
}