/** Only local CRM pages and the actual bundled manuals skip external-link review. */
export const STORMY_MANUAL_FILES = [
  "StormBuddy_Owner_Manual.pdf",
  "StormBuddy_Sales_Rep_Manual.pdf",
  "StormBuddy_Super_Admin_Manual.pdf",
  "StormBuddy_Commercial_Roofing_Guide.pdf",
  "StormBuddy_Screen_Guide_and_Glossary.pdf",
  "StormBuddy_Manual_and_Diagnostic.pdf",
] as const;

export function isTrustedStormyLink(href: string, origin: string): boolean {
  try {
    const url = new URL(href, origin);
    if (url.origin !== new URL(origin).origin || !["http:", "https:"].includes(url.protocol)) return false;
    return url.pathname === "/dashboard" || url.pathname.startsWith("/dashboard/") ||
      STORMY_MANUAL_FILES.some((file) => url.pathname === `/docs/${file}`);
  } catch {
    return false;
  }
}