import type { SupplierEnvironment, SupplierName } from "./supplier";

/** SRS SIPS uses server-to-server OAuth client credentials, not browser authorization-code consent. */
export function srsApiBaseName(environment: SupplierEnvironment): "SRS_API_BASE_SANDBOX" | "SRS_API_BASE_PRODUCTION" {
  return environment === "production" ? "SRS_API_BASE_PRODUCTION" : "SRS_API_BASE_SANDBOX";
}

export function srsAuthenticationSettings(environment: SupplierEnvironment): string[] {
  return ["SUPPLIER_TOKEN_KEY", "SRS_CLIENT_ID", "SRS_CLIENT_SECRET", srsApiBaseName(environment)];
}

export function srsClientCredentialsPayload(clientId: string, clientSecret: string) {
  return { client_id: clientId, client_secret: clientSecret, grant_type: "client_credentials", scope: "ALL" } as const;
}

function srsBase(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("SRS API base must be an HTTPS URL without embedded credentials");
  return url;
}

export function srsAuthenticationUrl(baseValue: string): string {
  return new URL("/authentication/token", srsBase(baseValue)).toString();
}

/** Bearer tokens may only go to the configured SRS origin; path overrides and redirects cannot exfiltrate them. */
export function srsApiUrl(baseValue: string, path: string): URL {
  const base = srsBase(baseValue);
  const url = new URL(path, base);
  if (url.protocol !== "https:" || url.origin !== base.origin || url.username || url.password) throw new Error("SRS request path must stay on the configured HTTPS origin");
  return url;
}

/** Independent account/branch lists do not prove an SRS customer–branch relationship. */
export function branchMatchesAccount(supplier: SupplierName, branchAccountId: string | undefined, accountId: string): boolean {
  if (supplier === "SRS Distribution") return branchAccountId === accountId;
  return !branchAccountId || branchAccountId === accountId;
}

/** Missing/null SRS prices remain unpriced; Number(null) must never become a real $0 price. */
export function srsNumericPrice(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}
