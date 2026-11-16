/** Personal visual style (Modern or Workbench), saved per browser like palette and theme. */
export const STYLE_KEY = "stormbuddy-style";
export const STYLE_ATTR = "data-style";
export const STYLES = [
  { id: "modern", label: "Original (Modern)", hint: "The original StormBuddy look" },
  { id: "workbench", label: "Workbench", hint: "Worn paper, tools and chalkboard" },
] as const;
export type StyleId = (typeof STYLES)[number]["id"];
export const APPEARANCE_EVENT = "stormbuddy-appearance";

/** Users with no saved style keep Modern; Workbench is opt-in. */
export function normalizeStyle(v: string | null | undefined): StyleId {
  return v === "workbench" ? "workbench" : "modern";
}
export const styleBootstrap = `try{var s=localStorage.getItem("${STYLE_KEY}");document.documentElement.setAttribute("${STYLE_ATTR}",s==="workbench"?"workbench":"modern");}catch(e){document.documentElement.setAttribute("${STYLE_ATTR}","modern");}`;

export function getStyle(): StyleId {
  if (typeof document === "undefined") return "modern";
  return normalizeStyle(document.documentElement.getAttribute(STYLE_ATTR));
}
export function setStyle(id: StyleId) {
  document.documentElement.setAttribute(STYLE_ATTR, id);
  try { localStorage.setItem(STYLE_KEY, id); } catch { /* this visit only */ }
  window.dispatchEvent(new Event(APPEARANCE_EVENT));
}

export type ThemeMode = "light" | "dark" | "system";
const THEME_KEY = "stormbuddy-theme";
export function getThemeMode(): ThemeMode {
  try { const t = localStorage.getItem(THEME_KEY); return t === "dark" || t === "light" ? t : "system"; } catch { return "system"; }
}
function applyThemeMode(m: ThemeMode) {
  const dark = m === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : m === "dark";
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
}

export function setThemeMode(m: ThemeMode) {
  try { if (m === "system") localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, m); } catch { /* ignore */ }
  applyThemeMode(m);
  window.dispatchEvent(new Event(APPEARANCE_EVENT));
}

/** Keeps every appearance controller on the same DOM/storage state, including other tabs and device changes. */
export function subscribeAppearance(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const syncStorage = () => {
    try {
      document.documentElement.setAttribute(STYLE_ATTR, normalizeStyle(localStorage.getItem(STYLE_KEY)));
      const palette = localStorage.getItem("stormbuddy-palette");
      if (palette) document.documentElement.setAttribute("data-palette", palette);
      else document.documentElement.removeAttribute("data-palette");
    } catch { /* storage can be unavailable without blocking this visit */ }
    applyThemeMode(getThemeMode());
    onChange();
  };
  const onMedia = () => { if (getThemeMode() === "system") { applyThemeMode("system"); onChange(); } };
  window.addEventListener(APPEARANCE_EVENT, onChange);
  window.addEventListener("storage", syncStorage);
  media.addEventListener("change", onMedia);
  return () => {
    window.removeEventListener(APPEARANCE_EVENT, onChange);
    window.removeEventListener("storage", syncStorage);
    media.removeEventListener("change", onMedia);
  };
}
