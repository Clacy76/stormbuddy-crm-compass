import { useNavigate } from "@tanstack/react-router";
import { Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Asks "Should we pull measurements?" right after a new address is entered. */
export function MeasurePrompt({ address, onClose }: { address: string | null; onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <Dialog open={!!address} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Ruler className="h-5 w-5 text-ink-primary" />Should we pull measurements?</DialogTitle>
          <DialogDescription>Order roof measurements for <b>{address}</b> in Buddy Scope now, so the estimate is ready to build.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Not now</Button>
          <Button onClick={() => { const a = address!; onClose(); navigate({ to: "/dashboard/buddyscope", search: { address: a } }); }}>Yes, pull measurements</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
