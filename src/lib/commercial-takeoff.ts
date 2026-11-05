/**
 * Low-slope roof section takeoff. Pure functions, no I/O.
 * These are planning estimates from editable assumptions — NOT engineering,
 * wind-uplift or manufacturer-approved specifications.
 */

export const ROOF_SYSTEMS = ["TPO", "PVC", "EPDM", "BUR", "Modified bitumen", "Metal", "Coating"] as const;
export type RoofSystem = (typeof ROOF_SYSTEMS)[number];

export interface Assumptions {
  wastePct: number;            // added to membrane/panel/coating quantities
  rollWidthFt: number;         // membrane / cap-sheet roll width
  rollLengthFt: number;        // membrane / cap-sheet roll length
  lapIn: number;               // side lap lost per roll width
  plies: number;               // BUR / mod-bit plies (incl. cap)
  insulationLayers: number;    // 0 = no new insulation
  boardSqft: number;           // insulation / cover board size (4x8 = 32)
  fastenersPerBoard: number;   // mechanically attached boards
  adhesiveSqftPerGal: number;  // bonding adhesive coverage (fully adhered systems)
  coatingDryMils: number;      // coatings
  coatingSolidsPct: number;    // coatings, volume solids %
  panelWidthIn: number;        // metal panel coverage width
  edgePieceLf: number;         // edge metal stick length
  flashingLfPerPenetration: number;
}

const BASE: Assumptions = {
  wastePct: 10, rollWidthFt: 10, rollLengthFt: 100, lapIn: 6, plies: 1, insulationLayers: 1,
  boardSqft: 32, fastenersPerBoard: 8, adhesiveSqftPerGal: 60, coatingDryMils: 20, coatingSolidsPct: 60,
  panelWidthIn: 16, edgePieceLf: 10, flashingLfPerPenetration: 4,
};

export function defaultAssumptions(system: RoofSystem): Assumptions {
  switch (system) {
    case "EPDM": return { ...BASE, rollWidthFt: 10, rollLengthFt: 100, lapIn: 3 };
    case "BUR": return { ...BASE, rollWidthFt: 3, rollLengthFt: 36, lapIn: 2, plies: 4 };
    case "Modified bitumen": return { ...BASE, rollWidthFt: 3.28, rollLengthFt: 32.8, lapIn: 3, plies: 2 };
    case "Metal": return { ...BASE, insulationLayers: 0 };
    case "Coating": return { ...BASE, insulationLayers: 0, wastePct: 5 };
    default: return { ...BASE };
  }
}

export interface SectionInput {
  roof_system: RoofSystem;
  area_sqft: number;
  perimeter_lf: number;
  penetrations: number;
  drains: number;
  cover_board?: string;
}

export interface TakeoffLine { key: string; label: string; qty: number; unit: string; basis: string; overridden?: boolean }
export interface Takeoff { lines: TakeoffLine[]; warnings: string[]; squares: number }

const r2 = (n: number) => Math.round(n * 100) / 100;
const up = (n: number) => Math.ceil(n - 1e-9);

export function validateSection(s: Partial<SectionInput> & { name?: string }): string[] {
  const e: string[] = [];
  if (s.name !== undefined && !s.name.trim()) e.push("Section name is required.");
  if (s.roof_system && !ROOF_SYSTEMS.includes(s.roof_system)) e.push("Pick a roof system.");
  const num = (v: unknown, label: string, max: number) => {
    if (v === undefined) return;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) e.push(`${label} must be zero or more.`);
    else if (v > max) e.push(`${label} looks too large.`);
  };
  num(s.area_sqft, "Area", 5_000_000);
  num(s.perimeter_lf, "Perimeter", 100_000);
  num(s.penetrations, "Penetrations", 10_000);
  num(s.drains, "Drains", 10_000);
  if (s.penetrations !== undefined && !Number.isInteger(s.penetrations)) e.push("Penetrations must be a whole number.");
  if (s.drains !== undefined && !Number.isInteger(s.drains)) e.push("Drains must be a whole number.");
  return e;
}

export function validateAssumptions(a: Assumptions): string[] {
  const e: string[] = [];
  if (a.wastePct < 0 || a.wastePct > 50) e.push("Waste must be between 0% and 50%.");
  if (a.rollWidthFt <= 0 || a.rollLengthFt <= 0) e.push("Roll size must be greater than zero.");
  if (a.lapIn < 0 || a.lapIn / 12 >= a.rollWidthFt) e.push("Lap must be smaller than the roll width.");
  if (a.boardSqft <= 0) e.push("Board size must be greater than zero.");
  if (a.coatingSolidsPct <= 0 || a.coatingSolidsPct > 100) e.push("Coating solids must be 1–100%.");
  if (a.panelWidthIn <= 0 || a.edgePieceLf <= 0) e.push("Panel width and edge piece length must be greater than zero.");
  if (a.plies < 1 || a.insulationLayers < 0 || a.fastenersPerBoard < 0) e.push("Plies, layers and fasteners can't be negative.");
  return e;
}

export function computeTakeoff(s: SectionInput, a: Assumptions, overrides: Record<string, number> = {}): Takeoff {
  const warnings = [...validateSection(s), ...validateAssumptions(a)];
  const lines: TakeoffLine[] = [];
  const area = Math.max(0, s.area_sqft || 0);
  const waste = 1 + a.wastePct / 100;
  const add = (key: string, label: string, qty: number, unit: string, basis: string) => lines.push({ key, label, qty, unit, basis });
  if (area <= 0) warnings.push("Enter the section area to calculate quantities.");

  const sys = s.roof_system;
  if (sys === "TPO" || sys === "PVC" || sys === "EPDM" || sys === "BUR" || sys === "Modified bitumen") {
    const netSqftPerRoll = (a.rollWidthFt - a.lapIn / 12) * a.rollLengthFt;
    const plies = sys === "BUR" || sys === "Modified bitumen" ? a.plies : 1;
    const label = sys === "BUR" ? "Felt / cap sheet rolls" : sys === "Modified bitumen" ? "Mod-bit rolls (base + cap)" : `${sys} membrane rolls`;
    add("membrane", label, up((area * plies * waste) / netSqftPerRoll), "rolls",
      `${area} sf × ${plies} ply × ${waste.toFixed(2)} waste ÷ ${r2(netSqftPerRoll)} net sf/roll (${a.rollWidthFt}′×${a.rollLengthFt}′ less ${a.lapIn}″ lap)`);
    if (sys === "EPDM" || sys === "TPO" || sys === "PVC") {
      add("adhesive", "Bonding adhesive (if fully adhered)", up(area / a.adhesiveSqftPerGal), "gal", `${area} sf ÷ ${a.adhesiveSqftPerGal} sf/gal`);
    }
  }
  if (sys === "Metal") {
    add("panels_sq", "Metal panel coverage", r2((area * waste) / 100), "squares", `${area} sf × ${waste.toFixed(2)} waste ÷ 100`);
    add("panel_lf", "Panel run (linear ft of panel)", up((area * waste) / (a.panelWidthIn / 12)), "LF", `${area} sf × waste ÷ ${a.panelWidthIn}″ coverage`);
  }
  if (sys === "Coating") {
    const wetMils = a.coatingDryMils / (a.coatingSolidsPct / 100);
    const sqftPerGal = 1604 / wetMils;
    add("coating", "Coating", up((area * waste) / sqftPerGal), "gal",
      `1604 ÷ ${r2(wetMils)} wet mils = ${r2(sqftPerGal)} sf/gal; ${area} sf × ${waste.toFixed(2)} waste`);
  }
  if (a.insulationLayers > 0 && sys !== "Coating") {
    const boards = up((area * a.insulationLayers) / a.boardSqft);
    add("insulation", "Insulation boards", boards, "boards", `${area} sf × ${a.insulationLayers} layer(s) ÷ ${a.boardSqft} sf/board`);
    add("fasteners", "Insulation fasteners", boards * a.fastenersPerBoard, "ea", `${boards} boards × ${a.fastenersPerBoard}/board`);
    add("plates", "Insulation plates", boards * a.fastenersPerBoard, "ea", "one plate per fastener");
  }
  if (s.cover_board && s.cover_board.trim() && sys !== "Coating" && sys !== "Metal") {
    add("cover_board", `Cover board (${s.cover_board.trim()})`, up(area / a.boardSqft), "boards", `${area} sf ÷ ${a.boardSqft} sf/board`);
  }
  if (s.perimeter_lf > 0) {
    add("edge_metal", "Edge metal", up((s.perimeter_lf * waste) / a.edgePieceLf), "pcs", `${s.perimeter_lf} LF × ${waste.toFixed(2)} ÷ ${a.edgePieceLf} LF/pc`);
    add("perimeter_flashing", "Perimeter flashing", up(s.perimeter_lf * waste), "LF", `${s.perimeter_lf} LF × ${waste.toFixed(2)} waste`);
  }
  if (s.penetrations > 0) add("pen_flashing", "Penetration flashing", up(s.penetrations * a.flashingLfPerPenetration), "LF", `${s.penetrations} × ${a.flashingLfPerPenetration} LF`);
  if (s.drains > 0) add("drains", "Drain flashing / inserts", s.drains, "ea", "one per drain");

  for (const l of lines) {
    const o = overrides[l.key];
    if (typeof o === "number" && Number.isFinite(o) && o >= 0) { l.qty = o; l.overridden = true; }
  }
  return { lines, warnings: [...new Set(warnings)], squares: r2(area / 100) };
}

/** Proposal line totals — prices are always typed by the user; blank price = not priced. */
export interface ProposalLine { label: string; qty: number; unit: string; price: number | null; section?: string }
export function proposalTotals(lines: ProposalLine[]): { subtotal: number; unpriced: number } {
  let subtotal = 0, unpriced = 0;
  for (const l of lines) {
    if (l.price == null || !Number.isFinite(l.price)) { unpriced++; continue; }
    subtotal += l.qty * l.price;
  }
  return { subtotal: r2(subtotal), unpriced };
}
