/** Shingle bundles for a measured roof: 3 bundles per square, rounded up (same 1/3-square bundle rule as roof-math). */
export function bundlesForSquares(squares: number): number {
  if (!(squares > 0)) return 0;
  return Math.ceil(Math.round(squares * 3 * 1000) / 1000);
}
