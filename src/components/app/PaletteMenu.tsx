import { Check, Palette } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const KEY = "stormbuddy-palette";
const ATTR = "data-palette";

/** Swatch colors shown in the menu: [menu/toolbar, highlight]. Real values live in styles.css. */
export const PALETTES = [
  { id: "storm", label: "Storm Navy", swatch: ["#172C47", "#FF783D"] },
  { id: "forest", label: "Forest Green", swatch: ["#16352A", "#E8B23A"] },
  { id: "slate", label: "Slate & Sky", swatch: ["#22262E", "#3AA0E8"] },
  { id: "ember", label: "Ember Red", swatch: ["#3A1A1F", "#F2A33A"] },
] as const;
export type PaletteId = (typeof PALETTES)[number]["id"];

/** Applies the saved palette before first paint (runs in the root head). */
export const paletteBootstrap = `try{var p=localStorage.getItem("${KEY}");if(p)document.documentElement.setAttribute("${ATTR}",p);}catch(e){}`;

export function PaletteMenu() {
  const [current, setCurrent] = useState<PaletteId>("storm");
  useEffect(() => {
    const p = document.documentElement.getAttribute(ATTR);
    if (p && PALETTES.some((x) => x.id === p)) setCurrent(p as PaletteId);
  }, []);

  const pick = (id: PaletteId) => {
    setCurrent(id);
    document.documentElement.setAttribute(ATTR, id);
    try { localStorage.setItem(KEY, id); } catch { /* applies for this visit only */ }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Change dashboard colors" title="Dashboard colors"><Palette /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>Dashboard colors</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {PALETTES.map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => pick(p.id)} className="gap-3">
            <span className="flex overflow-hidden rounded-md border border-border" aria-hidden="true">
              <span className="h-5 w-4" style={{ background: p.swatch[0] }} />
              <span className="h-5 w-4" style={{ background: p.swatch[1] }} />
            </span>
            <span className="flex-1">{p.label}</span>
            {current === p.id && <Check className="h-4 w-4" aria-label="Selected" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
