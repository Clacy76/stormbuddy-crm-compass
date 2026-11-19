import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { ExternalLink, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { TRADE_CONNECT_ORIGINS, parseMarketplaceVendor, vendorKey, vendorRowFromMarketplace } from "@/lib/vendors";
import { usePerms } from "@/lib/dash-role";
import { canManageVendors } from "@/lib/permissions";
import { Restricted } from "@/components/app/P2";

const SRC = "https://storm-roof-trade-connect.lovable.app";

export const Route = createFileRoute("/_authenticated/dashboard/trade-connect")({
  head: () => ({ meta: [
    { title: "Trade Connect — Find Vendors · StormBuddy" },
    { name: "description", content: "Find fencing, gutter, HVAC and other trades and add them to My Vendors in one tap." },
    { property: "og:title", content: "Trade Connect — Find Vendors · StormBuddy" },
    { property: "og:description", content: "Find fencing, gutter, HVAC and other trades and add them to My Vendors in one tap." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: TradeConnect,
});

/**
 * Trade Connect runs in a frame. It talks to StormBuddy with window messages:
 *  - stormbuddy:check-vendors {keys:[{source,source_id}]} → we reply stormbuddy:vendor-status {saved:[...]}
 *  - stormbuddy:add-vendor {vendor} → we save it to this company's My Vendors (no duplicates) and reply stormbuddy:vendor-added
 * Only messages from the Trade Connect frame and origin are accepted; saving uses the signed-in user's access.
 */
function TradeConnect() {
  const { active, userId } = useCompany();
  const canManage = canManageVendors(usePerms());
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!canManage) return;
    const reply = (origin: string, msg: object) => frame.current?.contentWindow?.postMessage(msg, origin);
    const savedKeys = async () => {
      const { data } = await supabase.from("crews").select("source, source_id").eq("company_id", active.companyId).not("source_id", "is", null);
      return (data ?? []).filter((r) => r.source.startsWith("tc-")).map((r) => vendorKey(r.source.slice(3), r.source_id));
    };
    const onMsg = async (e: MessageEvent) => {
      if (!TRADE_CONNECT_ORIGINS.includes(e.origin) || e.source !== frame.current?.contentWindow) return;
      const d = e.data as { type?: string; vendor?: unknown };
      if (d?.type === "stormbuddy:check-vendors" || d?.type === "stormbuddy:hello") {
        reply(e.origin, { type: "stormbuddy:vendor-status", company: active.name, saved: await savedKeys() });
      } else if (d?.type === "stormbuddy:add-vendor") {
        const m = parseMarketplaceVendor(d.vendor);
        if (!m) return;
        const key = vendorKey(m.source, m.source_id);
        const { data: existing } = await supabase.from("crews").select("id").eq("company_id", active.companyId).eq("source", `tc-${m.source}`).eq("source_id", m.source_id).maybeSingle();
        if (existing) { toast.info(`${m.name} is already in My Vendors`); reply(e.origin, { type: "stormbuddy:vendor-added", key, existed: true }); return; }
        const { error } = await supabase.from("crews").insert(vendorRowFromMarketplace(m, active.companyId, userId));
        if (error) {
          if (error.code === "23505") { reply(e.origin, { type: "stormbuddy:vendor-added", key, existed: true }); return; }
          toast.error("Your role can't add vendors"); reply(e.origin, { type: "stormbuddy:vendor-error", key }); return;
        }
        toast.success(`${m.name} added to My Vendors`);
        reply(e.origin, { type: "stormbuddy:vendor-added", key, existed: false });
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [active.companyId, active.name, userId, canManage]);

  if (!canManage) return <Restricted what="Trade Connect vendor imports (company owner only)" />;

  return (
    <div className="flex h-[calc(100vh-6rem)] flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm"><b>Trade Connect — Owner-only vendor import.</b> <span className="text-muted-foreground">Tap "Add to My Vendors" on any profile to save it for {active.name}; new imports stay unapproved until you verify them.</span></p>
        <div className="flex items-center gap-3 text-xs">
          <Link to="/dashboard/vendors" className="inline-flex items-center gap-1 font-semibold text-primary"><Users className="h-3 w-3" />My Vendors — Manage</Link>
          <a href={SRC} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">Open in a new tab <ExternalLink className="h-3 w-3" /></a>
        </div>
      </div>
      <iframe ref={frame} title="Trade Connect" src={`${SRC}/?embed=stormbuddy`} className="w-full flex-1 rounded-lg border border-border bg-card" allow="clipboard-write; geolocation; payment" />
    </div>
  );
}
