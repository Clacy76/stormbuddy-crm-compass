import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Languages } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { shouldTranslate } from "@/lib/translate-rules";

type Lang = "en" | "es";
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });
export const useLang = () => useContext(Ctx);

const ATTRS = ["placeholder", "aria-label", "title"] as const;
const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA", "SVG"]);

/**
 * Translates whatever is on screen into Spanish and puts the English back when switched off.
 * Works on every page without changing them: text is swapped in place, originals are remembered.
 * Elements marked translate="no" (names typed by users, the map, signatures) are left alone.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const { active } = useCompany();
  const translate = async (batch: string[]) => {
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}`, "X-Company-Id": active.companyId }, body: JSON.stringify({ lang: "es", texts: batch }) }).catch(() => null);
    return res?.ok ? ((await res.json()) as { translations: Record<string, string> }).translations : {};
  };
  return <LanguageEngine scope={active.companyId} translate={translate}>{children}</LanguageEngine>;
}

/** Same on-screen translator, with the translation call supplied by the caller (e.g. the crew portal). */
export function LanguageEngine({ children, scope, translate }: { children: ReactNode; scope: string; translate: (batch: string[]) => Promise<Record<string, string>> }) {
  const active = { companyId: scope };
  const tr = useRef(translate); tr.current = translate;
  const [lang, setLangState] = useState<Lang>("en");
  const original = useRef(new WeakMap<Node, string>());
  const attrOriginal = useRef(new WeakMap<Element, Record<string, string>>());
  const cache = useRef<Record<string, string>>({});
  const pending = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const applying = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    const saved = localStorage.getItem("sb-lang");
    if (saved === "es") setLangState("es");
    try { cache.current = JSON.parse(localStorage.getItem(`sb-tr-es-${active.companyId}`) ?? "{}"); } catch { cache.current = {}; }
  }, [active.companyId]);

  const setLang = (l: Lang) => { setLangState(l); localStorage.setItem("sb-lang", l); };

  useEffect(() => {
    const run = ++generation.current;
    document.documentElement.lang = lang;
    const root = document.body;
    const skipped = (el: Element | null): boolean => {
      for (let e = el; e; e = e.parentElement) {
        if (SKIP.has(e.tagName.toUpperCase()) || e.getAttribute("translate") === "no" || e.classList.contains("leaflet-container")) return true;
      }
      return false;
    };

    const apply = () => {
      if (run !== generation.current) return;
      applying.current = true;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (skipped(n.parentElement)) continue;
        const cur = n.nodeValue ?? "";
        const orig = original.current.get(n);
        if (lang === "en") {
          if (orig !== undefined) {
            const translated = cache.current[orig.trim()];
            // Restore only text still showing our translation; never overwrite a new React label with an old original.
            if (cur === orig || (translated && cur === orig.replace(orig.trim(), translated))) { if (cur !== orig) n.nodeValue = orig; }
            else original.current.set(n, cur);
          }
          continue;
        }
        // If the app changed the text since we translated it, the new text is the new original.
        const source = orig !== undefined && cache.current[orig.trim()] === cur.trim() ? orig : cur;
        const key = source.trim();
        if (!shouldTranslate(key)) continue;
        original.current.set(n, source);
        const tr = cache.current[key];
        if (tr) { const next = source.replace(key, tr); if (cur !== next) n.nodeValue = next; } else pending.current.add(key);
      }
      root.querySelectorAll<HTMLElement>(ATTRS.map((a) => `[${a}]`).join(",")).forEach((el) => {
        if (skipped(el)) return;
        const store = attrOriginal.current.get(el) ?? {};
        for (const a of ATTRS) {
          const cur = el.getAttribute(a); if (cur == null) continue;
          if (lang === "en") {
            const source = store[a];
            if (source !== undefined) {
              const translated = cache.current[source];
              if (cur === source || (translated && cur === translated)) { if (cur !== source) el.setAttribute(a, source); }
              else store[a] = cur;
            }
            continue;
          }
          const source = store[a] !== undefined && cache.current[store[a]] === cur ? store[a] : cur;
          if (!shouldTranslate(source)) continue;
          store[a] = source;
          const tr = cache.current[source];
          if (tr) { if (cur !== tr) el.setAttribute(a, tr); } else pending.current.add(source);
        }
        attrOriginal.current.set(el, store);
      });
      applying.current = false;
      if (lang === "es" && pending.current.size) fetchSoon();
    };

    const fetchSoon = () => {
      if (timer.current) return;
      timer.current = setTimeout(async () => {
        timer.current = null;
        if (run !== generation.current) return;
        const batch = Array.from(pending.current).slice(0, 80);
        batch.forEach((b) => pending.current.delete(b));
        if (!batch.length) return;
        const translations = await tr.current(batch).catch(() => ({} as Record<string, string>));
        if (run !== generation.current) return;
        if (Object.keys(translations).length) {
          Object.assign(cache.current, translations);
          localStorage.setItem(`sb-tr-es-${active.companyId}`, JSON.stringify(cache.current));
        }
        apply();
      }, 250);
    };

    apply();
    let raf = 0;
    let obs: MutationObserver | null = null;
    if (lang === "es") {
      obs = new MutationObserver(() => { if (applying.current) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(apply); });
      obs.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
    }
    return () => {
      generation.current++;
      obs?.disconnect();
      cancelAnimationFrame(raf);
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      pending.current.clear();
    };
  }, [lang, active.companyId]);

  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export function LanguageToggle() {
  const { lang, setLang } = useLang();
  return (
    <button translate="no" onClick={() => setLang(lang === "en" ? "es" : "en")} aria-label={lang === "en" ? "Cambiar a español" : "Switch to English"} title={lang === "en" ? "Español" : "English"}
      className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-2 text-xs font-semibold">
      <Languages className="h-4 w-4" />{lang === "en" ? "ES" : "EN"}
    </button>
  );
}
