import { useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface LeadContactDetails {
  name: string;
  address: string;
  phone: string;
  email: string;
}

interface Props {
  name: string;
  address: string;
  phone?: string;
  email?: string;
  canEdit: boolean;
  canDelete: boolean;
  onSaveContact: (details: LeadContactDetails) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}

export function LeadIdentityActions({ name, address, phone = "", email = "", canEdit, canDelete, onSaveContact, onDelete }: Props) {
  const [mode, setMode] = useState<"contact" | "delete" | null>(null);
  const [draft, setDraft] = useState<LeadContactDetails>({ name, address, phone, email });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const run = async () => {
    if (pending.current || !mode) return;
    if (mode === "contact" && (!canEdit || (!draft.name.trim() || !draft.address.trim()))) return;
    if (mode === "delete" && !canDelete) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const ok = mode === "contact" ? await onSaveContact({ name: draft.name.trim(), address: draft.address.trim(), phone: draft.phone.trim(), email: draft.email.trim() }) : await onDelete();
      if (ok) setMode(null);
      else setError("The change was not saved. Check your connection and access, then try again.");
    } catch {
      setError("The change could not be confirmed. Refresh before trying again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return <>
    {canEdit && <Button size="sm" variant="outline" onClick={() => { setDraft({ name, address, phone, email }); setError(""); setMode("contact"); }}><Pencil className="h-4 w-4" />Edit contact</Button>}
    {canDelete && <Button size="sm" variant="outline" className="text-destructive" onClick={() => { setError(""); setMode("delete"); }}><Trash2 className="h-4 w-4" />Delete lead</Button>}
    <Dialog open={mode !== null} onOpenChange={(open) => { if (!open && !pending.current) setMode(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "contact" ? "Edit contact" : "Delete this lead?"}</DialogTitle>
          <DialogDescription>{mode === "contact" ? address : `${name} · ${address}. This removes the lead from your company's lead list. Related jobs, appointments, reports and documents are not deleted. This cannot be undone here.`}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); void run(); }} className="space-y-4">
          {mode === "contact" && <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="lead-customer-name">Customer name</Label><Input id="lead-customer-name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required disabled={busy} autoFocus /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="lead-contact-address">Address</Label><Input id="lead-contact-address" value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} required disabled={busy} /></div>
            <div className="space-y-2"><Label htmlFor="lead-contact-phone">Phone</Label><Input id="lead-contact-phone" type="tel" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} disabled={busy} /></div>
            <div className="space-y-2"><Label htmlFor="lead-contact-email">Email</Label><Input id="lead-contact-email" type="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} disabled={busy} /></div>
          </div>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setMode(null)}>Cancel</Button>
            <Button type="submit" variant={mode === "delete" ? "destructive" : "default"} disabled={busy || (mode === "contact" && (!draft.name.trim() || !draft.address.trim()))}>{busy ? "Saving…" : mode === "contact" ? "Save contact" : "Delete lead"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}