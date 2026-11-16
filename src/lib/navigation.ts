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
