import { normalizeAddress } from "@/lib/field-intake";

/** Real companies use the built-in lead workflow; only isolated partner demos use the sample Buddy Scope page. */
export function measurementMarketplaceRoute(isSandbox: boolean): "/dashboard/measurements" | "/dashboard/buddyscope" {
  return isSandbox ? "/dashboard/buddyscope" : "/dashboard/measurements";
}

export function measurementSelectorSearch(address?: string): { q: string } {
  return { q: address?.trim() ?? "" };
}

/** Jobs reuse their matching lead workspace, where roof/exterior reports are saved. */
export function jobMeasurementTarget(address: string, leads: readonly { id: string; address: string }[]): { kind: "lead"; leadId: string } | { kind: "selector"; query: string } {
  const street = (value: string) => normalizeAddress(value.split(",")[0] ?? value);
  const target = street(address);
  const match = target ? leads.find((lead) => street(lead.address) === target) : undefined;
  return match ? { kind: "lead", leadId: match.id } : { kind: "selector", query: address.trim() };
}
