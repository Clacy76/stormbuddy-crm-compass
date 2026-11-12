// QXO public-client OAuth rules. Values verified from each realm's published discovery document.
export type QxoOAuthEnvironment = "uat" | "production";

export const QXO_CALLBACK_URL = "https://newlook.stormbuddy.co/api/public/suppliers/callback";
export const QXO_SCOPES = "openid offline_access";

export const QXO_OAUTH = {
  uat: {
    issuer: "https://identity-uat.qxo.digital/realms/becnus",
    discoveryUrl: "https://identity-uat.qxo.digital/realms/becnus/.well-known/openid-configuration",
    authorizeUrl: "https://identity-uat.qxo.digital/realms/becnus/protocol/openid-connect/auth",
    tokenUrl: "https://identity-uat.qxo.digital/realms/becnus/protocol/openid-connect/token",
    clientIdSecret: "QXO_CLIENT_ID_UAT",
  },
  production: {
    issuer: "https://login.qxo.com/realms/becnus",
    discoveryUrl: "https://login.qxo.com/realms/becnus/.well-known/openid-configuration",
    authorizeUrl: "https://login.qxo.com/realms/becnus/protocol/openid-connect/auth",
    tokenUrl: "https://login.qxo.com/realms/becnus/protocol/openid-connect/token",
    clientIdSecret: "QXO_CLIENT_ID_PRODUCTION",
  },
} as const;

export function requireQxoOAuthEnvironment(value: unknown): QxoOAuthEnvironment {
  if (value !== "uat" && value !== "production") throw new Error("QXO OAuth requires an explicit UAT or production environment");
  return value;
}

export function qxoClientIdSecret(environment: unknown): string {
  return QXO_OAUTH[requireQxoOAuthEnvironment(environment)].clientIdSecret;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function randomUrlSafeToken(byteLength = 48): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

export async function qxoS256Challenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export async function createQxoPkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomUrlSafeToken(64);
  return { verifier, challenge: await qxoS256Challenge(verifier) };
}

export function assertQxoCodeVerifier(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{43,128}$/.test(value)) {
    throw new Error("QXO OAuth state has no valid PKCE verifier");
  }
  return value;
}

export function qxoAuthorizationUrl(input: {
  environment: QxoOAuthEnvironment;
  clientId: string;
  redirectUri: string;
  state: string;
  challenge: string;
}): string {
  if (input.redirectUri !== QXO_CALLBACK_URL) throw new Error("QXO redirect URI does not match the registered callback");
  const url = new URL(QXO_OAUTH[input.environment].authorizeUrl);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("state", input.state);
  url.searchParams.set("scope", QXO_SCOPES);
  url.searchParams.set("code_challenge", input.challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}
