/** Real companies use the built-in lead workflow; only isolated partner demos use the sample Buddy Scope page. */
export function measurementMarketplaceRoute(isSandbox: boolean): "/dashboard/measurements" | "/dashboard/buddyscope" {
  return isSandbox ? "/dashboard/buddyscope" : "/dashboard/measurements";
}

export function measurementSelectorSearch(address?: string): { q: string } {
  return { q: address?.trim() ?? "" };
}
