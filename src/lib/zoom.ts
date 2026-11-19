export const ZOOM_AUTHORIZE_URL = "https://zoom.us/oauth/authorize";
export const ZOOM_TOKEN_URL = "https://zoom.us/oauth/token";
export const ZOOM_REVOKE_URL = "https://zoom.us/oauth/revoke";
export const ZOOM_API_URL = "https://api.zoom.us/v2";
export const ZOOM_REQUIRED_SCOPES = ["user:read:user", "meeting:write:meeting"] as const;
export const ZOOM_PRODUCTION_CALLBACK = "https://newlook.stormbuddy.co/api/oauth/meetings/return";

export type ZoomCredentials = { clientId: string; clientSecret: string };
export type ZoomTokenBundle = { accessToken: string; refreshToken: string; expiresAt: number };
export type ZoomMeetingInput = {
  title: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
  agenda: string;
};

export function zoomAuthorizationUrl(input: { clientId: string; redirectUri: string; state: string }) {
  const url = new URL(ZOOM_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("state", input.state);
  return url.toString();
}

export function zoomScopesGranted(scope: unknown) {
  const granted = new Set(typeof scope === "string" ? scope.split(/[\s,]+/).filter(Boolean) : []);
  return ZOOM_REQUIRED_SCOPES.every((required) => granted.has(required));
}

export function zoomTokenBundleFromResponse(payload: unknown, now = Date.now()): ZoomTokenBundle {
  if (!payload || typeof payload !== "object") throw new Error("Zoom returned an invalid token response.");
  const value = payload as Record<string, unknown>;
  if (!zoomScopesGranted(value['scope'])) throw new Error("ZOOM_SCOPE: The Zoom app must grant user:read:user and meeting:write:meeting. Nothing was saved.");
  if (typeof value['access_token'] !== "string" || !value['access_token'] || typeof value['refresh_token'] !== "string" || !value['refresh_token']) {
    throw new Error("Zoom returned incomplete host credentials. Nothing was saved.");
  }
  if (typeof value['expires_in'] !== "number" || !Number.isFinite(value['expires_in']) || value['expires_in'] < 60) {
    throw new Error("Zoom returned an invalid credential lifetime. Nothing was saved.");
  }
  return { accessToken: value['access_token'], refreshToken: value['refresh_token'], expiresAt: now + value['expires_in'] * 1000 };
}

export function parseZoomTokenBundle(serialized: string): ZoomTokenBundle {
  try {
    const value = JSON.parse(serialized) as Partial<ZoomTokenBundle>;
    if (typeof value.accessToken !== "string" || !value.accessToken || typeof value.refreshToken !== "string" || !value.refreshToken || typeof value.expiresAt !== "number" || !Number.isFinite(value.expiresAt)) {
      throw new Error("invalid");
    }
    return { accessToken: value.accessToken, refreshToken: value.refreshToken, expiresAt: value.expiresAt };
  } catch {
    throw new Error("RECONNECT: Stored Zoom host credentials are unreadable. Reconnect Zoom for this company.");
  }
}

export function serializeZoomTokenBundle(tokens: ZoomTokenBundle) {
  return JSON.stringify(tokens);
}

export function zoomTokenNeedsRefresh(tokens: ZoomTokenBundle, now = Date.now()) {
  return tokens.expiresAt <= now + 60_000;
}

function wallClockParts(iso: string, timezone: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid Zoom meeting time.");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`;
}

export function zoomMeetingRequest(input: ZoomMeetingInput) {
  const duration = Math.ceil((Date.parse(input.ends_at) - Date.parse(input.starts_at)) / 60_000);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("Zoom meetings must end after they start.");
  if (input.agenda.length > 2000) throw new Error("Zoom agendas must be 2,000 characters or fewer.");
  return {
    topic: input.title,
    type: 2,
    start_time: wallClockParts(input.starts_at, input.timezone),
    duration,
    timezone: input.timezone,
    agenda: input.agenda,
    settings: { waiting_room: true, join_before_host: false },
  };
}

export function zoomMeetingResult(payload: unknown) {
  if (!payload || typeof payload !== "object") throw new Error("Zoom returned an invalid meeting response.");
  const value = payload as Record<string, unknown>;
  const id = typeof value['id'] === "number" && Number.isSafeInteger(value['id']) ? String(value['id']) : typeof value['id'] === "string" && value['id'] ? value['id'] : null;
  if (!id || typeof value['join_url'] !== "string") throw new Error("Zoom did not return a meeting ID and join link. No meeting was saved.");
  let join: URL;
  try { join = new URL(value['join_url']); } catch { throw new Error("Zoom returned an invalid join link. No meeting was saved."); }
  const zoomHost = join.hostname === "zoom.us" || join.hostname.endsWith(".zoom.us") || join.hostname === "zoomgov.com" || join.hostname.endsWith(".zoomgov.com");
  if (join.protocol !== "https:" || !zoomHost) throw new Error("Zoom returned an unverified join link. No meeting was saved.");
  return { id, joinUrl: join.toString() };
}

export function zoomAccountLabel(payload: unknown) {
  if (!payload || typeof payload !== "object") throw new Error("Zoom account verification failed. Nothing was saved.");
  const value = payload as Record<string, unknown>;
  if (typeof value['id'] !== "string" || !value['id']) throw new Error("Zoom did not verify the host account. Nothing was saved.");
  const name = [value['first_name'], value['last_name']].filter((part) => typeof part === "string" && part).join(" ").trim();
  return name || (typeof value['email'] === "string" && value['email'] ? value['email'] : "Zoom host");
}
