import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Input } from "@/components/ui/input";
import { resolveAddress, suggestAddresses, type AddressSuggestion } from "@/lib/geocode.functions";

// Text box with an address dropdown; picking a suggestion hands back its coordinates.
export function AddressAutocomplete({ value, onChange, onPick, near, placeholder, className, id, required }: { value: string; onChange: (v: string) => void; onPick: (s: AddressSuggestion) => void; near?: { lat: number; lng: number } | undefined; placeholder?: string; className?: string; id?: string; required?: boolean }) {
  const suggest = useServerFn(suggestAddresses);
  const resolve = useServerFn(resolveAddress);
  const [items, setItems] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = useRef(false);
  const seq = useRef(0);
  // One Google session token per typing interaction, retired on pick (keeps autocomplete billing sane).
  const session = useRef(crypto.randomUUID());

  useEffect(() => {
    if (!typed.current || value.trim().length < 3) { setItems([]); return; }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      const r = await suggest({ data: { q: value, sessionToken: session.current, ...(near ? { lat: near.lat, lng: near.lng } : {}) } }).catch(() => []);
      if (id === seq.current) { setItems(r); setOpen(true); setActive(-1); }
    }, 300);
    return () => clearTimeout(t);
  }, [value]);

  const pick = (s: AddressSuggestion) => {
    typed.current = false; setOpen(false); setItems([]); onChange(s.label);
    const token = session.current;
    session.current = crypto.randomUUID();
    if (s.placeId) {
      void resolve({ data: { placeId: s.placeId, sessionToken: token } }).then((loc) => onPick(loc ? { ...s, ...loc } : s)).catch(() => onPick(s));
    } else onPick(s);
  };

  return (
    <div className="relative flex-1">
      <Input id={id} required={required} className={className} placeholder={placeholder} value={value} autoComplete="off" role="combobox" aria-expanded={open && items.length > 0}
        onChange={(e) => { typed.current = true; onChange(e.target.value); }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onFocus={() => items.length && setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !items.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === "Enter" && active >= 0) { const selected = items[active]; if (selected) { e.preventDefault(); pick(selected); } }
          else if (e.key === "Escape") setOpen(false);
        }} />
      {open && items.length > 0 && (
        <ul role="listbox" className="absolute z-[1000] mt-1 w-full overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-lg">
          {items.map((s, i) => (
            <li key={s.label} role="option" aria-selected={i === active}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} className={`block w-full px-3 py-2 text-left text-sm hover:bg-muted ${i === active ? "bg-muted" : ""}`}>{s.label}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
