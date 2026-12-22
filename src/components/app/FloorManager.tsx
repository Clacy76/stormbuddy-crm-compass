import { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, CopyPlus, Layers3, Plus, Ruler, Save, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addFloorAtLevel, addStairLink, duplicateTypicalFloors, ordinalFloorName, removeStairLink, stairIssues, updateFloor, updateStairMarker, verifyFloorScale, type PlanProject } from "@/lib/plan-floors";
import { formatFeetInches, wallLength } from "@/lib/concept-plan";

export function FloorManager({ project, activeFloorId, selectedStairId, canEdit, saving, onSelectFloor, onSelectStair, onCommit, onSave }: {
  project: PlanProject; activeFloorId: string; selectedStairId: string | null; canEdit: boolean; saving: boolean;
  onSelectFloor: (floorId: string) => void; onSelectStair: (stairId: string | null) => void;
  onCommit: (project: PlanProject, note: string) => void; onSave: () => void;
}) {
  const active = project.floors.find((floor) => floor.id === activeFloorId) ?? project.floors[0]!;
  const nextLevel = Math.max(...project.floors.map((floor) => floor.level)) + 1;
  const [floorQuery, setFloorQuery] = useState("");
  const [duplicationMode, setDuplicationMode] = useState<"range" | "count">("range");
  const [targetStartStory, setTargetStartStory] = useState(nextLevel + 1), [targetEndStory, setTargetEndStory] = useState(nextLevel + 1), [typicalCount, setTypicalCount] = useState(1);
  const [scaleWallId, setScaleWallId] = useState(""), [knownLength, setKnownLength] = useState(12);
  useEffect(() => { setTargetStartStory(nextLevel + 1); setTargetEndStory(nextLevel + 1); }, [nextLevel]);
  useEffect(() => {
    const longest = [...active.document.walls].sort((a, b) => wallLength(b, active.document.nodes) - wallLength(a, active.document.nodes))[0];
    setScaleWallId((current) => active.document.walls.some((wall) => wall.id === current) ? current : longest?.id ?? "");
  }, [active.id, active.document.walls, active.document.nodes]);
  const selectedStair = project.stairs.find((stair) => stair.id === selectedStairId && (stair.lowerFloorId === active.id || stair.upperFloorId === active.id));
  const marker = selectedStair ? selectedStair.lowerFloorId === active.id ? selectedStair.lower : selectedStair.upper : null;
  const issues = useMemo(() => stairIssues(project), [project]);
  const below = project.floors.find((floor) => floor.level === active.level - 1), above = project.floors.find((floor) => floor.level === active.level + 1);
  const stairPairs = [...(below ? [{ lower: below, upper: active }] : []), ...(above ? [{ lower: active, upper: above }] : [])];
  const filteredFloors = useMemo(() => {
    const query = floorQuery.trim().toLowerCase();
    if (!query) return project.floors;
    return project.floors.filter((floor) => `${floor.name} story ${floor.level + 1} ${floor.level + 1} ${floor.elevationFt}`.toLowerCase().includes(query));
  }, [project.floors, floorQuery]);

  const addBlank = () => {
    const result = addFloorAtLevel(project, nextLevel);
    if (result.error || !result.floor) { toast.error(result.error ?? "Could not add the floor"); return; }
    onCommit(result.project, `${ordinalFloorName(nextLevel)} added`); onSelectFloor(result.floor.id);
  };
  const duplicate = () => {
    const count = duplicationMode === "range" ? targetEndStory - targetStartStory + 1 : typicalCount;
    if (!Number.isSafeInteger(targetStartStory) || targetStartStory < 2 || !Number.isSafeInteger(count) || count < 1 || (duplicationMode === "range" && !Number.isSafeInteger(targetEndStory))) {
      toast.error("Enter a valid first story and a positive range or count"); return;
    }
    try {
      const levels = Array.from({ length: count }, (_, index) => targetStartStory - 1 + index);
      const result = duplicateTypicalFloors(project, active.id, levels);
      if (!result.added.length) { toast.error(result.errors[0] ?? "No floors were added"); return; }
      onCommit(result.project, `Duplicated ${active.name} to ${result.added.length} ${result.added.length === 1 ? "floor" : "floors"}${result.errors.length ? `; ${result.errors.length} target(s) skipped` : ""}`);
      onSelectFloor(result.added[0]!.id);
      if (result.errors.length) toast.warning(result.errors.join(" "));
    } catch {
      toast.error("This duplication request exceeds available browser memory. Try a smaller range; your current floors are unchanged.");
    }
  };
  const addStair = (pair: { lower: typeof active; upper: typeof active }) => {
    const result = addStairLink(project, pair.lower.id, pair.upper.id);
    if (result.error || !result.stair) { toast.error(result.error ?? "Could not add the stair link"); return; }
    onCommit(result.project, `Conceptual stair link added between ${pair.lower.name} and ${pair.upper.name}`); onSelectStair(result.stair.id);
  };
  const checkScale = () => {
    const result = verifyFloorScale(project, active.id, scaleWallId, knownLength);
    if (result.error || !result.check) { toast.error(result.error ?? "Scale could not be checked"); return; }
    onCommit(result.project, result.check.status === "match" ? `Scale verified on ${active.name}` : `Scale mismatch recorded on ${active.name}`);
    if (result.check.status === "mismatch") toast.warning(`The drawn wall differs by ${result.check.differenceFt > 0 ? "+" : ""}${result.check.differenceFt.toFixed(2)} ft. Geometry was not changed.`);
  };

  return <div className="space-y-4" aria-label="Floor manager">
    <div className="flex items-center gap-2"><Layers3 className="h-4 w-4 text-primary" /><h2 className="font-semibold">Floors</h2><span className="ml-auto text-xs text-muted-foreground">{project.floors.length} {project.floors.length === 1 ? "story" : "stories"}</span></div>
    <Button className="w-full" size="sm" variant="outline" disabled={!canEdit} onClick={addBlank}><Plus className="h-4 w-4" />Add Floor</Button>
    <div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search floors" value={floorQuery} onChange={(event) => setFloorQuery(event.target.value)} placeholder="Search name, story or elevation…" className="pl-8" /></div>
    <div aria-label="Floor list" className="max-h-56 space-y-1 overflow-y-auto rounded-md border border-border p-1">
      {filteredFloors.map((floor) => <button type="button" key={floor.id} aria-pressed={floor.id === active.id} onClick={() => onSelectFloor(floor.id)} className={`w-full rounded px-2 py-1.5 text-left text-xs ${floor.id === active.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}><span className="block font-semibold">{floor.name} · story {floor.level + 1}</span><span className={floor.id === active.id ? "text-primary-foreground/80" : "text-muted-foreground"}>Elevation {floor.elevationFt.toFixed(2)} ft · height {floor.heightFt.toFixed(2)} ft</span></button>)}
      {!filteredFloors.length && <p className="p-2 text-xs text-muted-foreground">No floors match this search.</p>}
    </div>
    <Button className="w-full" size="sm" disabled={!canEdit || saving} onClick={onSave}><Save className="h-4 w-4" />{saving ? "Saving…" : `Save ${active.name}`}</Button>
    <p className="text-xs text-muted-foreground">Saving this floor creates an immutable project revision; edits on every other floor stay unchanged. There is no fixed story-count cap. Browser memory and backend request/storage limits still apply and are reported if reached.</p>

    <div className="grid grid-cols-2 gap-2">
      <div className="col-span-2"><Label htmlFor="floor-name">Floor name</Label><Input key={`name-${active.id}-${active.name}`} id="floor-name" defaultValue={active.name} maxLength={80} disabled={!canEdit} onBlur={(event) => { if (event.target.value !== active.name) onCommit(updateFloor(project, active.id, { name: event.target.value }), "Floor renamed"); }} /></div>
      <div><Label htmlFor="floor-elevation">Elevation (ft)</Label><Input key={`elevation-${active.id}-${active.elevationFt}`} id="floor-elevation" type="number" min={0} step={0.01} defaultValue={active.elevationFt} disabled={!canEdit} onBlur={(event) => { const value = Number(event.target.value); if (value !== active.elevationFt) onCommit(updateFloor(project, active.id, { elevationFt: value }), "Floor elevation updated"); }} /></div>
      <div><Label htmlFor="floor-height">Story height (ft)</Label><Input key={`height-${active.id}-${active.heightFt}`} id="floor-height" type="number" min={1} max={100} step={0.01} defaultValue={active.heightFt} disabled={!canEdit} onBlur={(event) => { const value = Number(event.target.value); if (value !== active.heightFt) onCommit(updateFloor(project, active.id, { heightFt: value }), "Story height updated"); }} /></div>
    </div>
    {below && <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={active.showBelow} disabled={!canEdit} onChange={(event) => onCommit(updateFloor(project, active.id, { showBelow: event.target.checked }), event.target.checked ? "Floor-below reference shown" : "Floor-below reference hidden")} /><span>Show <strong>{below.name}</strong> as a non-editable reference outline. Both floors use the same X/Y origin.</span></label>}

    <div className="space-y-2 border-t border-border pt-3"><div className="flex items-center gap-2"><CopyPlus className="h-4 w-4" /><h3 className="text-sm font-semibold">Repeat typical floor</h3></div><p className="text-xs text-muted-foreground">Copy geometry and trade symbols with fresh IDs. Existing floors are never replaced. Private photo additions and file underlays stay only on the source floor.</p>
      <div className="flex gap-2"><Button type="button" size="sm" variant={duplicationMode === "range" ? "default" : "outline"} onClick={() => setDuplicationMode("range")}>Story range</Button><Button type="button" size="sm" variant={duplicationMode === "count" ? "default" : "outline"} onClick={() => setDuplicationMode("count")}>Count</Button></div>
      <div className="grid grid-cols-2 gap-2"><div><Label htmlFor="typical-start">First new story</Label><Input id="typical-start" type="number" min={2} value={targetStartStory} onChange={(event) => setTargetStartStory(Math.floor(Number(event.target.value)))} /></div>{duplicationMode === "range" ? <div><Label htmlFor="typical-end">Last new story</Label><Input id="typical-end" type="number" min={targetStartStory} value={targetEndStory} onChange={(event) => setTargetEndStory(Math.floor(Number(event.target.value)))} /></div> : <div><Label htmlFor="typical-count">Number of floors</Label><Input id="typical-count" type="number" min={1} value={typicalCount} onChange={(event) => setTypicalCount(Math.floor(Number(event.target.value)))} /></div>}</div>
      <Button className="w-full" size="sm" variant="outline" disabled={!canEdit} onClick={duplicate}>Duplicate {active.name}{duplicationMode === "range" ? ` to stories ${targetStartStory}–${targetEndStory}` : ` · ${typicalCount} ${typicalCount === 1 ? "copy" : "copies"}`}</Button>
    </div>

    <div className="space-y-2 border-t border-border pt-3"><div className="flex items-center gap-2"><Ruler className="h-4 w-4" /><h3 className="text-sm font-semibold">Scale verification</h3></div><select aria-label="Wall for scale verification" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={scaleWallId} onChange={(event) => setScaleWallId(event.target.value)}><option value="">Choose a wall…</option>{active.document.walls.map((wall) => <option key={wall.id} value={wall.id}>{wall.id} · drawn {formatFeetInches(wallLength(wall, active.document.nodes))}</option>)}</select><Label htmlFor="known-wall-length">Independently known wall length (ft)</Label><div className="flex gap-2"><Input id="known-wall-length" type="number" min={0.01} step={0.01} value={knownLength} onChange={(event) => setKnownLength(Number(event.target.value))} /><Button size="sm" variant="outline" disabled={!canEdit || !scaleWallId} onClick={checkScale}>Verify scale</Button></div>{active.scaleCheck && <p className={active.scaleCheck.status === "match" ? "text-xs text-success" : "text-xs text-warning-ink"}>{active.scaleCheck.status === "match" ? "Scale matches" : "Scale mismatch"}: drawn {active.scaleCheck.drawnLengthFt.toFixed(2)} ft vs known {active.scaleCheck.knownLengthFt.toFixed(2)} ft ({active.scaleCheck.differenceFt >= 0 ? "+" : ""}{active.scaleCheck.differenceFt.toFixed(2)} ft). Geometry was not changed.</p>}{!active.scaleCheck && <p className="text-xs text-muted-foreground">Scale not verified on this floor. A check is cleared when its reference wall is moved, resized or removed.</p>}</div>

    <div className="space-y-2 border-t border-border pt-3"><div className="flex items-center gap-2"><ArrowUpDown className="h-4 w-4" /><h3 className="text-sm font-semibold">Conceptual stair links</h3></div><p className="text-xs text-muted-foreground">Paired markers join adjacent stories only. Drag a marker on the pad or edit its values below. No structural, egress, or code validation is implied.</p>{stairPairs.length ? stairPairs.map((pair) => <Button key={`${pair.lower.id}-${pair.upper.id}`} className="w-full" size="sm" variant="outline" disabled={!canEdit} onClick={() => addStair(pair)}>Link {pair.lower.name} ↔ {pair.upper.name}</Button>) : <p className="text-xs text-muted-foreground">Add an adjacent floor to enable stair links.</p>}{project.stairs.filter((stair) => stair.lowerFloorId === active.id || stair.upperFloorId === active.id).map((stair) => <button type="button" key={stair.id} onClick={() => onSelectStair(stair.id)} className={`w-full rounded border px-2 py-1 text-left text-xs ${selectedStairId === stair.id ? "border-primary bg-primary/5" : "border-border"}`}>{project.floors.find((floor) => floor.id === stair.lowerFloorId)?.name} ↔ {project.floors.find((floor) => floor.id === stair.upperFloorId)?.name}</button>)}{selectedStair && marker && <div className="space-y-2 rounded bg-muted/40 p-2"><p className="text-xs font-semibold">{active.name} marker · {selectedStair.lowerFloorId === active.id ? "STAIR UP" : "STAIR DOWN"}</p><div className="grid grid-cols-2 gap-2">{([{ key: "x", label: "X (ft)" }, { key: "y", label: "Y (ft)" }, { key: "angleDeg", label: "Rotation °" }, { key: "widthFt", label: "Width (ft)" }, { key: "lengthFt", label: "Length (ft)" }] as const).map((field) => <div key={field.key} className={field.key === "lengthFt" ? "col-span-2" : ""}><Label htmlFor={`stair-${field.key}`}>{field.label}</Label><Input key={`${selectedStair.id}-${active.id}-${field.key}-${marker[field.key]}`} id={`stair-${field.key}`} type="number" step={field.key === "angleDeg" ? 15 : 0.25} defaultValue={marker[field.key]} disabled={!canEdit} onBlur={(event) => onCommit(updateStairMarker(project, selectedStair.id, active.id, { [field.key]: Number(event.target.value) }), "Stair marker updated")} /></div>)}</div><Button size="sm" variant="outline" disabled={!canEdit} onClick={() => { onCommit(removeStairLink(project, selectedStair.id), "Stair link removed"); onSelectStair(null); }}><Trash2 className="h-4 w-4" />Remove stair link</Button></div>}{issues.map((issue) => <p key={issue} className="text-xs text-destructive">{issue}</p>)}</div>
  </div>;
}
