export type MeetingOAuthReturn = {
  success: boolean;
  connectorId: string;
  code: string | null;
  state: string | null;
  error: string | null;
};

export function parseMeetingOAuthReturn(search: string): MeetingOAuthReturn {
  const url = new URL(search, "https://meetings.invalid");
  const state = url.searchParams.get("state");
  const gateway = url.searchParams.has("connector_id") || url.searchParams.has("success") || url.searchParams.has("offline_access_allowed");
  const connectorId = gateway ? url.searchParams.get("connector_id") ?? "" : "zoom";
  const code = url.searchParams.get("code");
  const error = (url.searchParams.get("error") ?? "").slice(0, 120) || null;
  if (gateway) {
    const success = url.searchParams.get("success") === "true";
    const offline = url.searchParams.get("offline_access_allowed");
    return success && offline === "false"
      ? { success: true, connectorId, code: null, state, error: null }
      : success && code
        ? { success: true, connectorId, code, state, error: null }
        : { success: false, connectorId, code: null, state, error: error ?? (success ? "Missing code" : "Connection failed") };
  }
  return code && state
    ? { success: true, connectorId, code, state, error: null }
    : { success: false, connectorId, code: null, state, error: error ?? "Missing Zoom authorization code or state" };
}
