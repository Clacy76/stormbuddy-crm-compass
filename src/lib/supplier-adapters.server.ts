// Server-only supplier API adapters. QXO paths/schemas follow its published OpenAPI.
// ABC/SRS upstream paths are explicit server configuration; legacy app routes and identities are never assumed.
import { qxoGet, type QxoEnv } from "./qxo.server";
import { parsePricing, skuQuery } from "./qxo-rules";
import type { MaterialLine, SupplierEnvironment, SupplierName } from "./supplier";

export type SetupChoice = { id: string; name: string };
export type CatalogItem = { itemNumber: string; name: string; uoms: string[]; prices: Record<string, number>; unavailable: boolean };
export type AdapterResult<T> = { ok: true; data: T; message: string | null } | { ok: false; data: T; message: string };

function prefix(supplier: SupplierName) { return supplier === "QXO" ? "QXO" : supplier === "ABC Supply" ? "ABC" : "SRS"; }
function empty<T>(value: T, message: string): AdapterResult<T> { return { ok: false, data: value, message }; }

async function genericGet(companyId: string, supplier: Exclude<SupplierName, "QXO">, environment: SupplierEnvironment, operation: string, replacements: Record<string, string> = {}): Promise<AdapterResult<unknown>> {
  const p = prefix(supplier);
  const pathName = `${p}_${operation}_PATH`;
  const baseName = `${p}_API_BASE_${environment === "production" ? "PRODUCTION" : "SANDBOX"}`;
  const pathTemplate = process.env[pathName];
  const base = process.env[baseName];
  if (!pathTemplate || !base) return empty(null, `${supplier} adapter is not configured (${[!base && baseName, !pathTemplate && pathName].filter(Boolean).join(", ")}).`);
  let path = pathTemplate;
  for (const [key, value] of Object.entries(replacements)) path = path.replaceAll(`{${key}}`, encodeURIComponent(value));
  if (/\{[^}]+\}/.test(path)) return empty(null, `${supplier} request template has an unresolved value.`);
  try {
    const auth = await (await import("./supplier-auth.server")).validSupplierToken(companyId, supplier);
    if (auth.environment !== environment) return empty(null, `${supplier} connection environment changed; reconnect before continuing.`);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    try {
      const response = await fetch(new URL(path, base), { headers: { Authorization: `Bearer ${auth.token}`, Accept: "application/json" }, signal: ctrl.signal });
      if (!response.ok) {
        console.error("Supplier request failed", supplier, operation, response.status);
        return empty(null, `${supplier} answered with an error (${response.status}).`);
      }
      return { ok: true, data: await response.json().catch(() => null), message: null };
    } finally { clearTimeout(timer); }
  } catch (error) {
    return empty(null, error instanceof Error ? error.message : `Could not reach ${supplier}.`);
  }
}

export async function fetchSupplierSetup(companyId: string, supplier: SupplierName, environment: SupplierEnvironment): Promise<AdapterResult<{ accounts: SetupChoice[]; branches: SetupChoice[] }>> {
  if (supplier === "QXO") {
    const [acc, br] = await Promise.all([
      qxoGet(environment as QxoEnv, "/v1/rest/com/becn/accounts", {}, companyId),
      qxoGet(environment as QxoEnv, "/v3/rest/com/becn/branchData", { pageNo: 1, pageSize: 100 }, companyId),
    ]);
    if (!acc.ok) return empty({ accounts: [], branches: [] }, acc.message);
    if (!br.ok) return empty({ accounts: [], branches: [] }, br.message);
    const accounts = listOf(acc.data).map((a) => ({ id: str(a, ["accountId", "accountNumber", "id"]), name: str(a, ["accountName", "name"]) })).filter((a) => a.id);
    const branches = listOf(br.data).map((b) => ({ id: str(b, ["branchNumber", "branchId", "id"]), name: str(b, ["branchName", "name"]) })).filter((b) => b.id);
    if (!accounts.length || !branches.length) return empty({ accounts, branches }, "QXO did not return both an account and a branch; no selection was saved.");
    return { ok: true, data: { accounts, branches }, message: null };
  }
  const [accounts, branches] = await Promise.all([
    genericGet(companyId, supplier, environment, "ACCOUNTS"),
    genericGet(companyId, supplier, environment, "BRANCHES"),
  ]);
  if (!accounts.ok) return empty({ accounts: [], branches: [] }, accounts.message);
  if (!branches.ok) return empty({ accounts: [], branches: [] }, branches.message);
  const result = {
    accounts: listOf(accounts.data).map((a) => ({ id: str(a, ["accountId", "accountNumber", "account", "id"]), name: str(a, ["accountName", "name"]) })).filter((a) => a.id),
    branches: listOf(branches.data).map((b) => ({ id: str(b, ["branchNumber", "branchId", "branch", "id"]), name: str(b, ["branchName", "name"]) })).filter((b) => b.id),
  };
  if (!result.accounts.length || !result.branches.length) return empty(result, `${supplier} did not return recognizable account and branch records; confirm the response mapping before saving.`);
  return { ok: true, data: result, message: null };
}

export async function searchSupplierCatalog(companyId: string, supplier: SupplierName, environment: SupplierEnvironment, accountId: string, branchId: string, query: string): Promise<AdapterResult<CatalogItem[]>> {
  if (supplier === "QXO") {
    const response = await qxoGet(environment as QxoEnv, "/v2/rest/com/becn/itemlist", { accountId, filter: query, showSkuList: "true", pageSize: 24, pageNo: 1 }, companyId);
    if (!response.ok) return empty([], response.message);
    const items = listOf(response.data).map((p) => ({ itemNumber: str(p, ["itemNumber", "skuId", "sku"]), name: str(p, ["productName", "itemName", "name", "displayName"]), uoms: arr(p, ["uoms", "uomList", "unitOfMeasure"]) })).filter((i) => i.itemNumber);
    const pricing = items.length ? await qxoGet(environment as QxoEnv, "/v2/rest/com/becn/pricing", { accountId, skuIds: skuQuery(items) }, companyId) : null;
    const { prices, unavailable } = pricing?.ok ? parsePricing(pricing.data) : { prices: {}, unavailable: [] as string[] };
    return { ok: true, data: items.map((item) => ({ ...item, prices: prices[item.itemNumber] ?? {}, unavailable: unavailable.includes(item.itemNumber) })), message: pricing && !pricing.ok ? "Products loaded, but account pricing could not be loaded. Unpriced lines remain drafts." : null };
  }
  const replacements = { query, accountId, branchId };
  const products = await genericGet(companyId, supplier, environment, "PRODUCTS", replacements);
  if (!products.ok) return empty([], products.message);
  const items = listOf(products.data).map((p) => ({ itemNumber: str(p, ["itemNumber", "skuId", "sku", "productId", "id"]), name: str(p, ["productName", "itemName", "name", "displayName", "description"]), uoms: arr(p, ["uoms", "uomList", "unitOfMeasure", "uom"]) })).filter((i) => i.itemNumber);
  if (!items.length) return empty([], `${supplier} returned no recognizable products; confirm the response mapping.`);
  const skus = items.map((i) => i.itemNumber).join(",");
  const pricing = await genericGet(companyId, supplier, environment, "PRICING", { ...replacements, skus });
  const priceRows = pricing.ok ? listOf(pricing.data) : [];
  const prices: Record<string, Record<string, number>> = {};
  for (const row of priceRows) {
    const sku = str(row, ["itemNumber", "skuId", "sku", "productId", "id"]);
    const uom = str(row, ["uom", "unitOfMeasure", "unit"]) || "EA";
    const price = Number(row["price"] ?? row["unitPrice"] ?? row["customerPrice"]);
    if (sku && Number.isFinite(price) && price >= 0) (prices[sku] ??= {})[uom] = price;
  }
  return { ok: true, data: items.map((item) => ({ ...item, prices: prices[item.itemNumber] ?? {}, unavailable: false })), message: pricing.ok ? null : "Products loaded without prices; unpriced lines remain drafts." };
}

export function linesForSubmit(items: unknown): MaterialLine[] {
  if (!Array.isArray(items)) return [];
  return items.map((value) => {
    const line = value as Record<string, unknown>;
    return { sku: String(line["sku"] ?? ""), name: String(line["name"] ?? ""), qty: Number(line["qty"]), unit: String(line["unit"] ?? ""), price: line["price"] == null ? null : Number(line["price"]) };
  });
}

function listOf(body: unknown): Record<string, unknown>[] {
  const root = (body as { result?: unknown } | null)?.result ?? body;
  if (Array.isArray(root)) return root as Record<string, unknown>[];
  if (root && typeof root === "object") for (const value of Object.values(root)) if (Array.isArray(value)) return value as Record<string, unknown>[];
  return [];
}
function str(row: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) if (row[key] != null && row[key] !== "") return String(row[key]);
  return "";
}
function arr(row: Record<string, unknown>, keys: string[]): string[] {
  for (const key of keys) {
    const value = row[key];
    if (Array.isArray(value)) return value.map((entry) => typeof entry === "string" ? entry : str(entry as Record<string, unknown>, ["code", "uom", "name"])).filter(Boolean);
    if (typeof value === "string" && value) return [value];
  }
  return [];
}
