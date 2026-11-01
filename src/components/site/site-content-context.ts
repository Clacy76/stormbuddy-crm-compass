import { createContext, type Context } from "react";
import type { SiteContent } from "./SiteContentContext";

export type SiteContentValue = {
  content: SiteContent;
  setContent: (content: SiteContent) => void;
  save: () => Promise<void>;
  reload: () => Promise<void>;
};

// Keep provider and consumers on the same context when Vite refreshes modules.
const cached = import.meta.hot?.data?.["siteContentContext"] as Context<SiteContentValue | null> | undefined;
export const SiteContentContext = cached ?? createContext<SiteContentValue | null>(null);

if (import.meta.hot?.data) {
  import.meta.hot.data["siteContentContext"] = SiteContentContext;
}