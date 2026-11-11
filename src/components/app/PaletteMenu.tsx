import { Check, Palette } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { APPEARANCE_EVENT, STYLES, getStyle, setStyle, type StyleId } from "@/lib/appearance";
import { StyleSwatch } from "@/components/app/AppearanceSettings";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const KEY = "stormbuddy-palette";
const ATTR = "data-palette";

/** Swatch colors shown in the menu: [menu/toolbar, highlight]. Real values live in styles.css. */
export const PALETTES = [
  { id: "storm", label: "Storm Navy", group: "Signature", swatch: ["#172C46", "#F97C3D"] },
  { id: "forest", label: "Forest Green & Gold", group: "Team colours", swatch: ["#143525", "#EDB345"] },
  { id: "action", label: "Navy & Action Green", group: "Team colours", swatch: ["#002244", "#6CBD2E"] },
  { id: "silver", label: "Navy & Silver", group: "Team colours", swatch: ["#001E42", "#85B9D8"] },
  { id: "steel", label: "Black & Gold", group: "Team colours", swatch: ["#101820", "#FEC400"] },
  { id: "bengal", label: "Black & Orange", group: "Team colours", swatch: ["#12171B", "#FB4F18"] },
  { id: "raiders", label: "Black & Silver", group: "Team colours", swatch: ["#0E1116", "#B9BEC6"] },
  { id: "scarlet", label: "Scarlet & Gold", group: "Team colours", swatch: ["#59000E", "#BB0016"] },
  { id: "cardinal", label: "Cardinal & Black", group: "Team colours", swatch: ["#310C11", "#97233F"] },
  { id: "ember", label: "Burgundy & Gold", group: "Team colours", swatch: ["#39191C", "#F4A437"] },
  { id: "purple", label: "Purple & Gold", group: "Team colours", swatch: ["#401E6D", "#FEC421"] },
  { id: "royal", label: "Royal Blue & Yellow", group: "Team colours", swatch: ["#00308C", "#FEA300"] },
  { id: "aqua", label: "Aqua & Navy", group: "Team colours", swatch: ["#002E5D", "#00939A"] },
  { id: "midnight", label: "Midnight Green & Silver", group: "Team colours", swatch: ["#004149", "#76C8C7"] },
  { id: "slate", label: "Slate & Sky", group: "Team colours", swatch: ["#21242A", "#2EA2E5"] },
] as const;
export type PaletteId = (typeof PALETTES)[number]["id"];

/** Applies the saved palette before first paint (runs in the root head). */
export const paletteBootstrap = `try{var p=localStorage.getItem("${KEY}");if(p)document.documentElement.setAttribute("${ATTR}",p);}catch(e){}`;

export function getPalette(): PaletteId {
  const p = typeof document === "undefined" ? null : document.documentElement.getAttribute(ATTR);
  return p && PALETTES.some((x) => x.id === p) ? (p as PaletteId) : "storm";
}
export function applyPalette(id: PaletteId) {
  document.documentElement.setAttribute(ATTR, id);
  try { localStorage.setItem(KEY, id); } catch { /* applies for this visit only */ }
  window.dispatchEvent(new Event(APPEARANCE_EVENT));
}

export function PaletteMenu() {
  const [current, setCurrent] = useState<PaletteId>("storm");
  const [style, setStyleState] = useState<StyleId>("modern");
  useEffect(() => {
    const read = () => { setCurrent(getPalette()); setStyleState(getStyle()); };
    read();
    window.addEventListener(APPEARANCE_EVENT, read);
    return () => window.removeEventListener(APPEARANCE_EVENT, read);
  }, []);
  const pick = (id: PaletteId) => applyPalette(id);

  const groups = Array.from(new Set(PALETTES.map((p) => p.group)));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Appearance: style and colors" title="Appearance"><Palette /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 max-h-[70vh] overflow-y-auto">
        <DropdownMenuLabel>Style</DropdownMenuLabel>
        {STYLES.map((s) => (
          <DropdownMenuItem key={s.id} onSelect={(e) => { e.preventDefault(); setStyle(s.id); }} className="gap-3">
            <StyleSwatch id={s.id} />
            <span className="flex-1"><span className="block">{s.label}</span><span className="text-[11px] text-muted-foreground">{s.hint}</span></span>
            {style === s.id && <Check className="h-4 w-4" aria-label="Selected" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Colors</DropdownMenuLabel>
        {groups.map((g) => (
          <div key={g}>
            <DropdownMenuLabel className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g}</DropdownMenuLabel>
            {PALETTES.filter((p) => p.group === g).map((p) => (
              <DropdownMenuItem key={p.id} onSelect={() => pick(p.id)} className="gap-3">
                <span className="flex overflow-hidden rounded-md border border-border" aria-hidden="true">
                  <span className="h-5 w-4" style={{ background: p.swatch[0] }} />
                  <span className="h-5 w-4" style={{ background: p.swatch[1] }} />
                </span>
                <span className="flex-1">{p.label}</span>
                {current === p.id && <Check className="h-4 w-4" aria-label="Selected" />}
              </DropdownMenuItem>
            ))}
            {g !== groups[groups.length - 1] && <DropdownMenuSeparator className="my-1" />}
          </div>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link to="/dashboard/admin" hash="appearance">All appearance settings</Link></DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
