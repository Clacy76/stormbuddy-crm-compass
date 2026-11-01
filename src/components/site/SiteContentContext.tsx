import { useContext, useEffect, useState, type ReactNode } from "react";
import { SiteContentContext } from "./site-content-context";
import { platformPlans } from "@/lib/platform-plans";
import { receptionistAgent } from "@/lib/ai-agents";
import { defaultTexts, type SiteTextKey } from "@/lib/site-texts";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export type EditablePlan = { name: string; monthlyPrice: number; desc: string; items: string[]; featured: boolean };
export type SiteContent = {
  pricingTitle: string;
  pricingSubtitle: string;
  plans: EditablePlan[];
  agentPrice: number;
  receptionistPrice: number;
  agentsTitle: string;
  agentsSubtitle: string;
  texts: Record<SiteTextKey, string>;
};

export const defaultSiteContent: SiteContent = {
  pricingTitle: "StormBuddy packages & pricing",
  pricingSubtitle: "One-person Construction Intelligence Platform, including First on the Door. AI agents and supplement orders are separate.",
  plans: platformPlans.map((p) => ({ ...p, items: [...p.items] })),
  agentPrice: 75,
  receptionistPrice: receptionistAgent.monthlyPrice,
  agentsTitle: "Your AI agent team",
  agentsSubtitle: "Give every roofer an agent for SEO, proposals, leads and day-to-day busywork.",
  texts: { ...defaultTexts },
};

const CONTENT_ID = "main";

/** Merge saved content over defaults so newly added slots still show their default wording. */
export function mergeContent(saved: unknown): SiteContent {
  if (!saved || typeof saved !== "object") return defaultSiteContent;
  const s = saved as Partial<SiteContent>;
  return {
    ...defaultSiteContent,
    ...s,
    plans: Array.isArray(s.plans) && s.plans.length ? s.plans : defaultSiteContent.plans,
    texts: Object.fromEntries(Object.entries({ ...defaultTexts, ...(s.texts ?? {}) }).map(([key, value]) => [key, value.replace(/StormBuddy Roofing Academy|StormBuddy Academy|Roofing Academy/g, "Storm Buddy University — SBU")])) as Record<SiteTextKey, string>,
  };
}

export function SiteContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState(defaultSiteContent);

  const reload = async () => {
    const { data } = await supabase.from("site_content").select("content").eq("id", CONTENT_ID).maybeSingle();
    if (data) setContent(mergeContent(data.content));
  };

  useEffect(() => { void reload(); }, []);

  const save = async () => {
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("site_content").upsert({
      id: CONTENT_ID,
      content: content as unknown as Json,
      updated_at: new Date().toISOString(),
      updated_by: u.user?.id ?? null,
    });
    if (error) throw error;
  };

  return <SiteContentContext.Provider value={{ content, setContent, save, reload }}>{children}</SiteContentContext.Provider>;
}

export function useSiteContent() {
  const c = useContext(SiteContentContext);
  if (!c) throw new Error("useSiteContent must be inside SiteContentProvider");
  return c;
}

export function useText(key: SiteTextKey) {
  const c = useContext(SiteContentContext);
  return (c?.content.texts ?? defaultTexts)[key];
}
