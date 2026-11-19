import {
  ZOOM_API_URL,
  ZOOM_REVOKE_URL,
  ZOOM_TOKEN_URL,
  zoomAccountLabel,
  zoomMeetingRequest,
  zoomMeetingResult,
  zoomTokenBundleFromResponse,
  type ZoomCredentials,
  type ZoomMeetingInput,
  type ZoomTokenBundle,
} from "./zoom";

type FetchImplementation = typeof fetch;

export class ZoomRequestError extends Error {
  constructor(readonly status: number, readonly providerCode: string, action: string) {
    super(`ZOOM_PROVIDER:${action}:${status}:${providerCode}`);
    this.name = "ZoomRequestError";
  }
}

function basicAuthorization(credentials: ZoomCredentials) {
  return `Basic ${Buffer.from(`${credentials.clientId}:${credentials.clientSecret}`, "utf8").toString("base64")}`;
}

async function providerError(response: Response, action: string) {
  let providerCode = "request_failed";
  try {
    const body = await response.json() as Record<string, unknown>;
    const candidate = body['error'] ?? body['reason'] ?? body['code'];
    if ((typeof candidate === "string" || typeof candidate === "number") && /^[a-zA-Z0-9_.:-]{1,80}$/.test(String(candidate))) providerCode = String(candidate);
  } catch { /* Zoom's status remains useful when its error body is not JSON. */ }
  return new ZoomRequestError(response.status, providerCode, action);
}

async function tokenRequest(credentials: ZoomCredentials, fields: Record<string, string>, action: string, fetchImpl: FetchImplementation) {
  const response = await fetchImpl(ZOOM_TOKEN_URL, {
    method: "POST",
    redirect: "manual",
    headers: { Authorization: basicAuthorization(credentials), "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(fields).toString(),
  });
  if (!response.ok) throw await providerError(response, action);
  return zoomTokenBundleFromResponse(await response.json());
}

export function exchangeZoomAuthorizationCode(credentials: ZoomCredentials, code: string, redirectUri: string, fetchImpl: FetchImplementation = fetch): Promise<ZoomTokenBundle> {
  return tokenRequest(credentials, { grant_type: "authorization_code", code, redirect_uri: redirectUri }, "authorize", fetchImpl);
}

export function refreshZoomAccessToken(credentials: ZoomCredentials, refreshToken: string, fetchImpl: FetchImplementation = fetch): Promise<ZoomTokenBundle> {
  return tokenRequest(credentials, { grant_type: "refresh_token", refresh_token: refreshToken }, "refresh", fetchImpl);
}

export function zoomReconnectRequired(cause: unknown) {
  if (!(cause instanceof ZoomRequestError)) return false;
  return cause.status === 401 || ["invalid_grant", "invalid_token", "4737", "4738", "4741"].includes(cause.providerCode);
}

export async function verifyZoomHost(tokens: ZoomTokenBundle, fetchImpl: FetchImplementation = fetch) {
  const response = await fetchImpl(`${ZOOM_API_URL}/users/me`, {
    redirect: "manual",
    headers: { Authorization: `Bearer ${tokens.accessToken}`, Accept: "application/json" },
  });
  if (!response.ok) throw await providerError(response, "profile");
  return zoomAccountLabel(await response.json());
}

export async function createZoomApiMeeting(tokens: ZoomTokenBundle, input: ZoomMeetingInput, fetchImpl: FetchImplementation = fetch) {
  const response = await fetchImpl(`${ZOOM_API_URL}/users/me/meetings`, {
    method: "POST",
    redirect: "manual",
    headers: { Authorization: `Bearer ${tokens.accessToken}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(zoomMeetingRequest(input)),
  });
  if (!response.ok) throw await providerError(response, "create_meeting");
  return zoomMeetingResult(await response.json());
}

export async function revokeZoomAccessToken(credentials: ZoomCredentials, accessToken: string, fetchImpl: FetchImplementation = fetch) {
  const response = await fetchImpl(ZOOM_REVOKE_URL, {
    method: "POST",
    redirect: "manual",
    headers: { Authorization: basicAuthorization(credentials), "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ token: accessToken }).toString(),
  });
  if (!response.ok) throw await providerError(response, "revoke");
  const result = await response.json() as { status?: unknown };
  if (result.status !== "success") throw new Error("Zoom did not confirm host-access revocation. The connection was kept.");
}
