import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AddressAutocomplete } from "@/components/app/AddressAutocomplete";
import { RoofMeasure } from "@/components/app/RoofMeasure";

/** Address-only roof measurement from the command center — no lead required. */
export function QuickMeasure({ companyId, open, onOpenChange }: { companyId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [address, setAddress] = useState("");
  const [signal, setSignal] = useState(0);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} modal={false}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle>Measure a roof</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Enter an address, then choose Start licensed ortho to upload permitted imagery and calibrate a separate measurement view. Automatic Google Solar measurement is paused unless its energy-system use is authorized. No customer or lead is needed.</p>
        <AddressAutocomplete id="quick-measure-address" value={address} onChange={setAddress} onPick={(s) => { setAddress(s.label); setSignal((n) => n + 1); }} placeholder="Street address, city, state" />
        <RoofMeasure companyId={companyId} address={address} canEdit measureSignal={signal} onTraceOpen={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
