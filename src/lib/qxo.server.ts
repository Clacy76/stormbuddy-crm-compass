// Server-only QXO adapter. Endpoint paths and query names come from QXO's published OpenAPI.
// The spec does not document how to obtain or refresh an access token, so getQxoAuth()
// deliberately returns null until the confirmed method from the existing integration is supplied.
import { QXO_BASE } from "./qxo-rules";

export type QxoEnv = keyof typeof QXO_BASE;
export interface QxoAuth { headers: Record<string, string>; apiSiteId: string }

export const QXO_NOT_CONNECTED =
  "QXO isn't connected yet. Live accounts, branches, pricing and sending orders unlock once the QXO sign-in details are set up securely.";

/** Returns request headers for QXO, or null when the confirmed auth method is not configured. */
export async function getQxoAuth(_env: QxoEnv): Promise<QxoAuth | null> {
  // Intentionally not implemented: no guessed token endpoint, header or refresh flow.
  return null;
}

export type QxoResult<T> = { ok: true; data: T } | { ok: false; status: number | "timeout" | "network" | "not_connected"; message: string; body?: unknown };

export async function qxoGet<T = unknown>(env: QxoEnv, path: string, query: Record<string, string | number | undefined>): Promise<QxoResult<T>> {
  const auth = await getQxoAuth(env);
  if (!auth) return { ok: false, status: "not_connected", message: QXO_NOT_CONNECTED };
  const url = new URL(path, QXO_BASE[env]);
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  return send<T>(url, { method: "GET", headers: auth.headers });
}

export async function qxoPost<T = unknown>(env: QxoEnv, path: string, body: unknown): Promise<QxoResult<T>> {
  const auth = await getQxoAuth(env);
  if (!auth) return { ok: false, status: "not_connected", message: QXO_NOT_CONNECTED };
  return send<T>(new URL(path, QXO_BASE[env]), { method: "POST", headers: { ...auth.headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function send<T>(url: URL, init: RequestInit): Promise<QxoResult<T>> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal });
    const body = await r.json().catch(() => null);
    if (r.ok) return { ok: true, data: body as T };
    console.error("QXO request failed", url.pathname, r.status); // never log headers or bodies
    return { ok: false, status: r.status, message: `QXO answered with an error (${r.status}).`, body };
  } catch (e) {
    const timeout = (e as Error)?.name === "AbortError";
    console.error("QXO request error", url.pathname, timeout ? "timeout" : "network");
    return { ok: false, status: timeout ? "timeout" : "network", message: timeout ? "QXO did not answer in time." : "Could not reach QXO." };
  } finally { clearTimeout(t); }
}
