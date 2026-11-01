import { useState } from "react";
import { Camera, MousePointerClick } from "lucide-react";
import { Button } from "@/components/ui/button";
import dash from "@/assets/crm/New_Dash.png.asset.json";
import jobs from "@/assets/crm/New_Job.png.asset.json";
import cal from "@/assets/crm/New_Cal.png.asset.json";
import leads from "@/assets/crm/New_leads.png.asset.json";
import vendors from "@/assets/crm/Add_Ven.png.asset.json";
import order from "@/assets/crm/New_Order.png.asset.json";
import canvass from "@/assets/crm/New_Canvassing.png.asset.json";

const shots: Record<string, { src: string; label: string }> = {
  "/dashboard": { src: dash.url, label: "Command center dashboard" },
  "/dashboard/jobs": { src: jobs.url, label: "Jobs board" },
  "/dashboard/calendar": { src: cal.url, label: "Calendar" },
  "/dashboard/leads": { src: leads.url, label: "Leads" },
  "/dashboard/vendors": { src: vendors.url, label: "My Vendors" },
  "/dashboard/materials": { src: order.url, label: "Material order" },
  "/dashboard/canvassing": { src: canvass.url, label: "Canvassing map" },
};

export function CrmScreenshot({ path, children }: { path: string; children: React.ReactNode }) {
  const shot = shots[path.replace(/\/$/, "") || "/dashboard"];
  const [demo, setDemo] = useState(false);
  if (!shot) return <>{children}</>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground"><strong className="text-foreground">{shot.label}</strong> · {demo ? "Interactive practice version with sample data" : "Real screen from inside the StormBuddy CRM"}</p>
        <div className="flex gap-1">
          <Button size="sm" variant={demo ? "outline" : "default"} onClick={() => setDemo(false)}><Camera />Real CRM screen</Button>
          <Button size="sm" variant={demo ? "default" : "outline"} onClick={() => setDemo(true)}><MousePointerClick />Try it yourself</Button>
        </div>
      </div>
      {demo ? children : <img key={shot.src} src={shot.src} alt={`StormBuddy CRM ${shot.label} screen`} className="w-full rounded-xl border border-border shadow-lg" />}
    </div>
  );
}
