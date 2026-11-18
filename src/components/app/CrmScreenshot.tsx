import { useState } from "react";
import { Camera, MousePointerClick } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCompany } from "@/lib/company";
import dashAsset from "@/assets/crm/New_Dash.png.asset.json";
import jobsAsset from "@/assets/crm/New_Job.png.asset.json";
import calAsset from "@/assets/crm/New_Cal.png.asset.json";
import leadsAsset from "@/assets/crm/New_leads.png.asset.json";
import vendorsAsset from "@/assets/crm/Add_Ven.png.asset.json";
import canvassAsset from "@/assets/crm/New_Canvassing.png.asset.json";

type AssetPointer = { url: string };
const asUrl = (a: unknown) => (a as AssetPointer).url;

const shots: Record<string, { src: string; label: string }> = {
  "/dashboard": { src: asUrl(dashAsset), label: "Command center dashboard" },
  "/dashboard/jobs": { src: asUrl(jobsAsset), label: "Jobs board" },
  "/dashboard/calendar": { src: asUrl(calAsset), label: "Calendar" },
  "/dashboard/leads": { src: asUrl(leadsAsset), label: "Leads" },
  "/dashboard/vendors": { src: asUrl(vendorsAsset), label: "My Vendors" },
  "/dashboard/canvassing": { src: asUrl(canvassAsset), label: "Canvassing map" },
};

export function CrmScreenshot({ path, children }: { path: string; children: React.ReactNode }) {
  const shot = shots[path.replace(/\/$/, "") || "/dashboard"];
  const [demo, setDemo] = useState(true);
  const { active } = useCompany();
  // Partner sandboxes never show the old reference captures: they predate 2.0 and may contain real customer details.
  if (!shot || active.isSandbox) return <>{children}</>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground"><strong className="text-foreground">{shot.label}</strong> · {demo ? "Live company screen with saved records" : "Reference screenshot · layout may differ from your saved data"}</p>
        <div className="flex gap-1">
          <Button size="sm" variant={demo ? "outline" : "default"} onClick={() => setDemo(false)}><Camera />View screenshot</Button>
          <Button size="sm" variant={demo ? "default" : "outline"} onClick={() => setDemo(true)}><MousePointerClick />Live dashboard</Button>
        </div>
      </div>
      {demo ? children : <img key={shot.src} src={shot.src} alt={`StormBuddy CRM ${shot.label} screen`} className="w-full rounded-xl border border-border shadow-lg" />}
    </div>
  );
}
