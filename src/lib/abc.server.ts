import { ABC_OAUTH, requireAbcEnvironment, type AbcEnvironment } from "./abc";

export type AbcResponse = { status: number; data: unknown; message: string | null };

/** ABC user-token request. The company connection determines both token and environment. */
export async function abcRequest(companyId: string, environment: AbcEnvironment, method: "GET" | "POST", path: string, body?: unknown): Promise<AbcResponse> {
  const boundEnvironment = requireAbcEnvironment(environment);
  const auth = await (await import("./supplier-auth.server")).validSupplierToken(companyId, "ABC Supply");
  if (auth.environment !== boundEnvironment) return { status: 0, data: null, message: "ABC connection environment changed; reconnect before continuing" };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const response = await fetch(new URL(path, ABC_OAUTH[boundEnvironment].apiBase), {
      method,
      headers: { Authorization: `Bearer ${auth.token}`, Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: ctrl.signal,
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data, message: response.ok ? null : `ABC Supply answered with an error (${response.status})` };
  } catch {
    return { status: 0, data: null, message: "ABC Supply could not be reached" };
  } finally {
    clearTimeout(timer);
  }
}
