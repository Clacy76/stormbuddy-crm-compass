import { Link } from "@tanstack/react-router";
import { DraftingCompass } from "lucide-react";
import { Button } from "@/components/ui/button";

// Plan Builder is live for every role that can see the screen; saving stays behind the server's plan permission check.
export function PlanBuilderLink({ leadId, size = "sm" }: { leadId?: string; isSuperAdmin?: boolean; size?: "sm" | "default" }) {
  return <Button size={size} variant="outline" asChild><Link to="/dashboard/plan-builder" search={leadId ? { lead: leadId } : {}}><DraftingCompass className="h-4 w-4" />Open Plan Builder</Link></Button>;
}
