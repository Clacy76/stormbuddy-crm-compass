import { useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props {
  name: string;
  address: string;
  canEdit: boolean;
  canDelete: boolean;
  onSaveName: (name: string) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}

export function LeadIdentityActions({ name, address, canEdit, canDelete, onSaveName, onDelete }: Props) {
  const [mode, setMode] = useState<"name" | "delete" | null>(null);
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const run = async () => {
    if (pending.current || !mode) return;
    if (mode === "name" && (!canEdit || !draft.trim())) return;
    if (mode === "delete" && !canDelete) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const ok = mode === "name" ? await onSaveName(draft.trim()) : await onDelete();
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
    {canEdit && <Button size="sm" variant="outline" onClick={() => { setDraft(name); setError(""); setMode("name"); }}><Pencil className="h-4 w-4" />Edit name</Button>}
    {canDelete && <Button size="sm" variant="outline" className="text-destructive" onClick={() => { setError(""); setMode("delete"); }}><Trash2 className="h-4 w-4" />Delete lead</Button>}
    <Dialog open={mode !== null} onOpenChange={(open) => { if (!open && !pending.current) setMode(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "name" ? "Edit customer name" : "Delete this lead?"}</DialogTitle>
          <DialogDescription>{mode === "name" ? address : `${name} · ${address}. This removes the lead from your company's lead list. Related jobs, appointments, reports and documents are not deleted. This cannot be undone here.`}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); void run(); }} className="space-y-4">
          {mode === "name" && <div className="space-y-2"><Label htmlFor="lead-customer-name">Customer name</Label><Input id="lead-customer-name" value={draft} onChange={(event) => setDraft(event.target.value)} required disabled={busy} autoFocus /></div>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setMode(null)}>Cancel</Button>
            <Button type="submit" variant={mode === "delete" ? "destructive" : "default"} disabled={busy || (mode === "name" && !draft.trim())}>{busy ? "Saving…" : mode === "name" ? "Save name" : "Delete lead"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}