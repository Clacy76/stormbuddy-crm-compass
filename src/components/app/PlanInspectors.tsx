import { useState } from "react";
import { feetInchesToFeet, formatFeetInches, openingOnWall, wallLength, type OpeningKind, type OpeningStyle, type PlanOpening, type PlanWall, type PlanNode, type WallKind } from "@/lib/concept-plan";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LengthInputs({ id, value, onChange }: { id: string; value: number; onChange: (value: number) => void }) {
  const total = Math.max(0, Math.round(value * 12));
  return <div className="grid grid-cols-2 gap-2"><div><Label htmlFor={`${id}-feet`}>Feet</Label><Input id={`${id}-feet`} aria-label={`${id} feet`} type="number" min="0" step="1" value={Math.floor(total / 12)} onChange={(event) => onChange(feetInchesToFeet(Number(event.target.value), total % 12))} /></div><div><Label htmlFor={`${id}-inches`}>Inches</Label><Input id={`${id}-inches`} aria-label={`${id} inches`} type="number" min="0" max="11" step="1" value={total % 12} onChange={(event) => onChange(feetInchesToFeet(Math.floor(total / 12), Number(event.target.value)))} /></div></div>;
}

export function WallInspector({ wall, nodes, onApply }: { wall: PlanWall; nodes: PlanNode[]; onApply: (length: number, kind: WallKind) => void }) {
  const length = wallLength(wall, nodes); const [next, setNext] = useState(length); const [kind, setKind] = useState<WallKind>(wall.kind);
  return <div className="space-y-3" key={`${wall.id}-${length}`}><div><p className="font-semibold">Selected wall</p><p className="text-xs text-muted-foreground">Current {formatFeetInches(length)} · changing length moves endpoint B and every connected wall stays attached.</p></div>
    <LengthInputs id="wall-length" value={next} onChange={setNext} />
    <div><Label htmlFor="wall-kind">Wall status</Label><select id="wall-kind" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={kind} onChange={(event) => setKind(event.target.value as WallKind)}><option value="proposed">Proposed — solid</option><option value="existing">Existing — dashed</option></select></div>
    <Button className="w-full" disabled={next < 1 / 12} onClick={() => onApply(next, kind)}>Apply exact wall dimensions</Button>
  </div>;
}

export function OpeningInspector({ opening, wall, nodes, onApply }: { opening: PlanOpening; wall: PlanWall; nodes: PlanNode[]; onApply: (offset: number, length: number, kind: OpeningKind, style: OpeningStyle) => void }) {
  const max = wallLength(wall, nodes); const [offset, setOffset] = useState(opening.offsetFt); const [length, setLength] = useState(opening.lengthFt); const [kind, setKind] = useState(opening.kind); const [style, setStyle] = useState<OpeningStyle>(opening.style ?? "standard");
  const placed = openingOnWall(opening, wall, nodes);
  return <div className="space-y-3"><div><p className="font-semibold capitalize">Selected {opening.kind}</p><p className="text-xs text-muted-foreground">Attached to {formatFeetInches(max)} wall{placed ? ` · centered at ${formatFeetInches(opening.offsetFt + opening.lengthFt / 2)} from endpoint A` : ""}.</p></div>
    <div><Label>Opening width</Label><LengthInputs id="opening-length" value={length} onChange={setLength} /></div>
    <div><Label>Offset from wall endpoint A</Label><LengthInputs id="opening-offset" value={offset} onChange={setOffset} /></div>
    <div><Label htmlFor="opening-kind">Opening type</Label><select id="opening-kind" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={kind} onChange={(event) => setKind(event.target.value as OpeningKind)}><option value="door">Door</option><option value="window">Window</option><option value="garage">Garage opening</option></select></div>
    {kind === "window" && <div><Label htmlFor="opening-style">Window style</Label><select id="opening-style" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={style} onChange={(event) => setStyle(event.target.value as OpeningStyle)}><option value="standard">Standard window</option><option value="french">French window (two leaves)</option></select></div>}
    <Button className="w-full" disabled={length < 1 / 12 || offset < 0 || offset + length > max} onClick={() => onApply(offset, length, kind, style)}>Apply opening placement</Button>
    {offset + length > max && <p className="text-sm text-destructive">The opening must fit inside its attached wall.</p>}
  </div>;
}
