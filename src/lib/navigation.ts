export interface NavigationPathEntry { to: string }

/** The dashboard root is exact; record/detail routes activate their parent navigation item. */
export function isNavigationPathActive(path: string, to: string): boolean {
  return path === to || (to !== "/dashboard" && path.startsWith(`${to}/`));
}

export function currentNavigationEntry<T extends NavigationPathEntry>(items: readonly T[], path: string): T | undefined {
  return items.find((item) => path === item.to)
    ?? items.find((item) => isNavigationPathActive(path, item.to))
    ?? items[0];
}

/** Favorites move within their canonical group instead of creating a duplicate navigation list. */
export function pinnedNavigationFirst<T extends NavigationPathEntry>(items: readonly T[], pins: readonly string[]): T[] {
  const rank = new Map(pins.map((to, index) => [to, index]));
  return items.map((item, index) => ({ item, index })).sort((a, b) => {
    const aRank = rank.get(a.item.to);
    const bRank = rank.get(b.item.to);
    if (aRank !== undefined || bRank !== undefined) return (aRank ?? Number.MAX_SAFE_INTEGER) - (bRank ?? Number.MAX_SAFE_INTEGER);
    return a.index - b.index;
  }).map(({ item }) => item);
}

/** Empty search offers recent pages once, followed by the remaining authorized pages. */
export function recentNavigationFirst<T extends NavigationPathEntry>(items: readonly T[], recent: readonly string[], limit = 8): T[] {
  const byPath = new Map(items.map((item) => [item.to, item]));
  const ordered: T[] = [];
  const seen = new Set<string>();
  for (const path of recent) {
    const item = byPath.get(path);
    if (item && !seen.has(path)) { ordered.push(item); seen.add(path); }
  }
  for (const item of items) {
    if (!seen.has(item.to)) { ordered.push(item); seen.add(item.to); }
  }
  return ordered.slice(0, limit);
}
