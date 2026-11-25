import { Link } from "@tanstack/react-router";
import { Ban, DraftingCompass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function PlanBuilderLink({ leadId, isSuperAdmin, size = "sm" }: { leadId?: string; isSuperAdmin: boolean; size?: "sm" | "default" }) {
  if (!isSuperAdmin) {
    return <Button type="button" size={size} variant="outline" disabled aria-disabled="true" title="Plan Builder is coming soon"><Ban className="h-4 w-4" />Plan Builder · Coming Soon</Button>;
  }
  return <Button size={size} variant="outline" asChild><Link to="/dashboard/plan-builder" search={leadId ? { lead: leadId } : {}}><DraftingCompass className="h-4 w-4" />Open Plan Builder</Link></Button>;
}

export function PlanBuilderComingSoon() {
  return <div className="mx-auto flex max-w-2xl py-8"><Card className="flex w-full flex-col items-center gap-4 border-dashed p-8 text-center"><span className="grid h-16 w-16 place-items-center rounded-full bg-muted text-muted-foreground"><Ban className="h-9 w-9" aria-hidden="true" /></span><div><h1 className="font-display text-2xl font-bold text-ink">Plan Builder</h1><p className="mt-2 text-lg font-semibold text-ink">Coming Soon</p><p className="mt-2 text-sm text-muted-foreground">Plan Builder is temporarily unavailable. Your existing plans and project data are preserved.</p></div><Button asChild variant="outline"><Link to="/dashboard">Return to Command Center</Link></Button></Card></div>;
}
