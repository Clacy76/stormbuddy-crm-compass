export const SYSTEM_PATHWAYS_REVISION = "system-pathways-2026-11-19-v2-owner-vendor-controls";

export type ConfiguredState = "configured" | "partial" | "missing" | "not-applicable" | "unknown";
export type ConnectionState = "connected" | "disconnected" | "attention" | "not-applicable" | "unknown";
export type ProviderTestState = "checked" | "historical" | "failed" | "not-tested" | "unknown";
export type RuntimeState = "in-runtime" | "partial-runtime" | "not-in-runtime";

export interface SystemPathway {
  id: string;
  name: string;
  category: string;
  destination: string;
  destinationLabel: string;
  owner: string;
  runtime: RuntimeState;
  providerEnvironment: string;
  configured: ConfiguredState;
  configurationDetail: string;
  connection: ConnectionState;
  connectionDetail: string;
  providerTest: ProviderTestState;
  testDetail: string;
  testedAt: string | null;
  nextAction: string;
  lastError: string | null;
}

export interface AccountConnectionDiagnostic {
  userId: string;
  provider: "google_mail" | "microsoft_outlook" | "microsoft_teams" | "zoom";
  companyId: string | null;
  state: "connected" | "reconnect-required";
  connectedAt: string;
  updatedAt: string;
}

export interface CompanyConnectionDiagnostic {
  companyId: string;
  company: string;
  provider: string;
  environment: string;
  status: string;
  verifiedAt: string | null;
  updatedAt: string;
  lastError: string | null;
}

export function configurationFromMissing(missing: readonly string[]): ConfiguredState {
  if (missing.length === 0) return "configured";
  return "partial";
}

export function latestTimestamp(values: readonly (string | null | undefined)[]): string | null {
  const valid = values.filter((value): value is string => !!value && Number.isFinite(Date.parse(value)));
  if (!valid.length) return null;
  return valid.reduce((latest, value) => Date.parse(value) > Date.parse(latest) ? value : latest);
}

/** Provider errors are already constrained at their writers; this adds a final secret/query redaction and size cap. */
export function safeDiagnosticError(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  return value
    .replace(/bearer\s+[a-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/([?&](?:access_token|refresh_token|code|client_secret|api_key|key)=)[^&\s]+/gi, "$1[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export function connectionFromRows(readFailed: boolean, rows: readonly unknown[], attention = false): ConnectionState {
  if (readFailed) return "unknown";
  if (!rows.length) return "disconnected";
  return attention ? "attention" : "connected";
}

export function historicalTest(testedAt: string | null, detail: string): Pick<SystemPathway, "providerTest" | "testedAt" | "testDetail"> {
  return testedAt
    ? { providerTest: "historical", testedAt, testDetail: detail }
    : { providerTest: "not-tested", testedAt: null, testDetail: "No provider verification is recorded. This page does not claim a successful external test." };
}
