import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { APPEARANCE_EVENT, STYLES, getStyle, getThemeMode, setStyle, setThemeMode, type StyleId, type ThemeMode } from "@/lib/appearance";
import { PALETTES, applyPalette, getPalette, type PaletteId } from "@/components/app/PaletteMenu";

/** Mini preview of each style, drawn with the current team colors. */
export function StyleSwatch({ id }: { id: StyleId }) {
  return <span aria-hidden="true" className={`appearance-swatch appearance-swatch-${id}`}><i /><b /><em /></span>;
}

function useAppearance() {
  const [state, set] = useState<{ style: StyleId; theme: ThemeMode; palette: PaletteId }>({ style: "modern", theme: "system", palette: "storm" });
  useEffect(() => {
    const read = () => set({ style: getStyle(), theme: getThemeMode(), palette: getPalette() });
    read();
    window.addEventListener(APPEARANCE_EVENT, read);
    return () => window.removeEventListener(APPEARANCE_EVENT, read);
  }, []);
  return state;
}

/** Settings → Appearance: three independent choices, saved only for this user on this device. */
export function AppearanceSettings() {
  const a = useAppearance();
  const opt = (on: boolean) => `relative flex items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${on ? "border-primary bg-primary/10" : "border-border hover:bg-accent"}`;
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Style</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {STYLES.map((s) => (
            <button key={s.id} type="button" aria-pressed={a.style === s.id} onClick={() => setStyle(s.id)} className={opt(a.style === s.id)}>
              <StyleSwatch id={s.id} />
              <span className="flex-1"><span className="block font-semibold">{s.label}</span><span className="text-xs text-muted-foreground">{s.hint}</span></span>
              {a.style === s.id && <Check className="h-4 w-4 text-primary" aria-label="Selected" />}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Light or dark</legend>
        <div className="flex flex-wrap gap-2">
          {(["light", "dark", "system"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={a.theme === m} onClick={() => setThemeMode(m)} className={opt(a.theme === m) + " capitalize"}>{m === "system" ? "Match device" : m}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Colors</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PALETTES.map((p) => (
            <button key={p.id} type="button" aria-pressed={a.palette === p.id} onClick={() => applyPalette(p.id)} className={opt(a.palette === p.id)}>
              <span className="flex overflow-hidden rounded-md border border-border" aria-hidden="true">
                <span className="h-5 w-4" style={{ background: p.swatch[0] }} /><span className="h-5 w-4" style={{ background: p.swatch[1] }} />
              </span>
              <span className="flex-1">{p.label}</span>
              {a.palette === p.id && <Check className="h-4 w-4 text-primary" aria-label="Selected" />}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-muted-foreground">These choices are saved for you on this device. They don't change anyone else's screen or your company's colors.</p>
    </div>
  );
}
