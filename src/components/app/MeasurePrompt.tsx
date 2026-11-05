import { useNavigate } from "@tanstack/react-router";
import { Ruler } from "lucide-react";
import { useCrm } from "@/components/app/CrmContext";
import { normalizeAddress } from "@/lib/field-intake";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Asks "Should we pull measurements?" right after a new address is entered. */
export function MeasurePrompt({ address, onClose }: { address: string | null; onClose: () => void }) {
  const navigate = useNavigate();
  const { leads } = useCrm();
  return (
    <Dialog open={!!address} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Ruler className="h-5 w-5 text-ink-primary" />Should we pull measurements?</DialogTitle>
          <DialogDescription>Open the built-in roof measurement for <b>{address}</b>?</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Not now</Button>
          <Button onClick={() => {
            if (!address) return;
            const matches = leads.filter((lead) => normalizeAddress(lead.address) === normalizeAddress(address));
            const lead = matches.length === 1 ? matches[0] : undefined;
            onClose();
            if (lead) void navigate({ to: "/dashboard/leads/$leadId", params: { leadId: lead.id }, search: { measurements: true } });
            else void navigate({ to: "/dashboard/measurements", search: { q: address } });
          }}>Yes, open measurements</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
