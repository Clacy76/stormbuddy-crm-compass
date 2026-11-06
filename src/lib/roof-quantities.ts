import { clampWaste, squares, squaresWithWaste } from "./roof-math";

/** Base area is never waste-adjusted. Ordering remains one-bundle rounded. */
export function roofQuantities(baseSqft: number, wastePercent: number) {
  const wastePct = clampWaste(wastePercent);
  const wasteSqft = baseSqft * wastePct / 100;
  return { baseSqft, baseSquares: squares(baseSqft), wastePct, wasteSqft, totalSqft: baseSqft + wasteSqft, orderSquares: squaresWithWaste(baseSqft, wastePct) };
}