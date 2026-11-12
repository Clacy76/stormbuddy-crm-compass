// Server-only QXO adapter. Endpoint paths and query names come from QXO's published OpenAPI.
// OAuth tokens are company-scoped and encrypted by supplier-auth.server; no legacy identity is assumed.
import { QXO_BASE } from "./qxo-rules";

export type QxoEnv = keyof typeof QXO_BASE;
export interface QxoAuth { headers: Record<string, string>; apiSiteId: string }

export const QXO_NOT_CONNECTED =
  "QXO isn't connected for this company. Connect and verify its supplier account to load real branches, catalog and pricing.";

/** Returns request headers for this company's QXO connection, or null when secure setup is incomplete. */
export async function getQxoAuth(env: QxoEnv, companyId?: string): Promise<QxoAuth | null> {
  if (!companyId || !process.env["QXO_API_SITE_ID"]) return null;
  try {
    const auth = await (await import("./supplier-auth.server")).validSupplierToken(companyId, "QXO");
    if (auth.environment !== env) return null;
    return { headers: { Authorization: `Bearer ${auth.token}` }, apiSiteId: process.env["QXO_API_SITE_ID"] };
  } catch { return null; }
}

export type QxoResult<T> = { ok: true; data: T } | { ok: false; status: number | "timeout" | "network" | "not_connected"; message: string; body?: unknown };

export async function qxoGet<T = unknown>(env: QxoEnv, path: string, query: Record<string, string | number | undefined>, companyId?: string): Promise<QxoResult<T>> {
  const auth = await getQxoAuth(env, companyId);
  if (!auth) return { ok: false, status: "not_connected", message: QXO_NOT_CONNECTED };
  const url = new URL(path, QXO_BASE[env]);
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  return send<T>(url, { method: "GET", headers: auth.headers });
}

export async function qxoPost<T = unknown>(env: QxoEnv, path: string, body: unknown, companyId?: string): Promise<QxoResult<T>> {
  const auth = await getQxoAuth(env, companyId);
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
