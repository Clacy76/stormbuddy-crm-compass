import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Briefcase } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Super Admin entrance to the one internal sales workspace. Opening never creates it; creating needs a second, explicit confirmation. */
export function InternalSalesEntrance() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const open = async (create: boolean) => {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("open_internal_sales_crm", { _create: create });
      if (error) throw error;
      if (!data) { setConfirm(true); return; }
      localStorage.setItem("sb-company", data);
      setConfirm(false);
      await navigate({ to: "/dashboard/leads" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The Internal Sales CRM could not be opened");
    } finally { setBusy(false); }
  };
  return <>
    <Button variant="outline" disabled={busy} onClick={() => void open(false)}><Briefcase />{busy && !confirm ? "Opening…" : "Internal Sales CRM"}</Button>
    <Dialog open={confirm} onOpenChange={(v) => { if (!busy) setConfirm(v); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create the Internal Sales workspace?</DialogTitle>
          <DialogDescription>No Internal Sales workspace exists yet. This creates one private workspace for Storm Buddy's own business prospects and adds you as its owner. It is separate from every roofing company, is never billed and starts empty. The creation is recorded in the admin history.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void open(true)}>{busy ? "Creating…" : "Create and open"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
