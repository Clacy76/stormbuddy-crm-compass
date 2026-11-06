import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AddressAutocomplete } from "@/components/app/AddressAutocomplete";
import { RoofMeasure } from "@/components/app/RoofMeasure";

/** Address-only roof measurement from the command center — no lead required. */
export function QuickMeasure({ companyId, open, onOpenChange }: { companyId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [address, setAddress] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle>Measure a roof</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Type any address to get its roof measurement — no customer or lead needed. You can attach it to a lead later.</p>
        <AddressAutocomplete id="quick-measure-address" value={address} onChange={setAddress} onPick={(s) => setAddress(s.label)} placeholder="Street address, city, state" />
        <RoofMeasure companyId={companyId} address={address} canEdit />
      </DialogContent>
    </Dialog>
  );
}
