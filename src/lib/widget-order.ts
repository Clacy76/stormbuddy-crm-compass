/**
 * Shared helpers for "rearrange the panels on this page".
 *
 * A page declares its panel ids in default order; the user's chosen order is
 * remembered per device. Unknown saved ids (a panel that no longer exists) are
 * dropped and brand-new panels append in default order, so a saved layout never
 * hides or duplicates a panel.
 */

export function applyOrder<K extends string>(units: readonly K[], saved: readonly string[] | null | undefined): K[] {
  if (!saved?.length) return [...units];
  const kept = saved.filter((u, i): u is K => (units as readonly string[]).includes(u) && saved.indexOf(u) === i);
  return [...kept, ...units.filter((u) => !kept.includes(u))];
}

/** Move a panel from one slot to another; out-of-range or no-op moves return the same order. */
export function moveUnit<K extends string>(order: readonly K[], from: number, to: number): K[] {
  if (from === to || from < 0 || to < 0 || from >= order.length || to >= order.length) return [...order];
  const next = [...order];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x!);
  return next;
}
