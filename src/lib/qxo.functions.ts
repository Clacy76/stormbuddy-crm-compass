import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { qxoGet, qxoPost, getQxoAuth, QXO_NOT_CONNECTED, type QxoEnv } from "./qxo.server";
import { DEMO_QXO_CATALOG, demoOrderId } from "./sandbox-rules";
import { buildSubmitPayload, canSubmit, classifySubmit, parsePricing, skuQuery, type QxoState } from "./qxo-rules";
import { parseShipTo } from "./supplier";

type Ctx = { supabase: any; userId: string };

async function requirePerm(ctx: Ctx, company: string, area: string, action: string) {
  const { data } = await ctx.supabase.rpc("has_perm", { _company: company, _area: area, _action: action });
  if (!data) throw new Error("Your role can't use QXO ordering for this company");
}
async function connection(ctx: Ctx, company: string) {
  const { data } = await ctx.supabase.from("supplier_connections").select("*").eq("company_id", company).eq("supplier", "QXO").maybeSingle();
  return data as { environment: QxoEnv; account_id: string | null; branch_id: string | null; submit_enabled: boolean; verified_at: string | null } | null;
}
const Company = z.object({ companyId: z.string().uuid() });

export const qxoStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => Company.parse(d))
  .handler(async ({ data, context }) => {
    await requirePerm(context, data.companyId, "purchasing", "view");
    if (await (await import("./sandbox.server")).sandboxCompanyOf(context.userId) === data.companyId) return { environment: "uat" as QxoEnv, authReady: true, verified: true, submitEnabled: true, simulated: true, message: "Demo mode — QXO orders are simulated and never sent." };
    const c = await connection(context, data.companyId);
    const env: QxoEnv = c?.environment === "production" ? "production" : "uat";
    const authReady = !!(await getQxoAuth(env, data.companyId));
    return { environment: env, authReady, verified: !!c?.verified_at, submitEnabled: !!(c?.submit_enabled && c.verified_at && authReady), simulated: false, message: authReady ? null : QXO_NOT_CONNECTED };
  });

export const qxoAccounts = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => Company.parse(d))
  .handler(async ({ data, context }) => {
    await requirePerm(context, data.companyId, "purchasing", "view");
    if (await (await import("./sandbox.server")).sandboxCompanyOf(context.userId) === data.companyId) return { ok: true as const, message: "Demo accounts", accounts: [{ id: "DEMO-ACCT", name: "Demo Roofing Co. (simulated)" }], branches: [{ id: "DEMO-BR-1", name: "Demo Dallas Branch" }, { id: "DEMO-BR-2", name: "Demo Austin Branch" }] };
    const env = (await connection(context, data.companyId))?.environment ?? "uat";
    const [acc, br] = await Promise.all([qxoGet(env, "/v1/rest/com/becn/accounts", {}, data.companyId), qxoGet(env, "/v3/rest/com/becn/branchData", { pageNo: 1, pageSize: 100 }, data.companyId)]);
    if (!acc.ok) return { ok: false as const, message: acc.message, accounts: [], branches: [] };
    return { ok: true as const, message: null, accounts: listOf(acc.data).map((a) => ({ id: str(a, ["accountId", "accountNumber", "id"]), name: str(a, ["accountName", "name"]) })).filter((a) => a.id), branches: br.ok ? listOf(br.data).map((b) => ({ id: str(b, ["branchNumber", "branchId", "id"]), name: str(b, ["branchName", "name"]) })).filter((b) => b.id) : [] };
  });

export const qxoSearch = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => Company.extend({ q: z.string().trim().min(2).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    await requirePerm(context, data.companyId, "purchasing", "view");
    if (await (await import("./sandbox.server")).sandboxCompanyOf(context.userId) === data.companyId) { const q = data.q.toLowerCase(); return { ok: true as const, message: "Demo catalog — sample prices", items: DEMO_QXO_CATALOG.filter((i) => i.name.toLowerCase().includes(q) || q.length < 3 || "roof shingle".includes(q)).map((i) => ({ itemNumber: i.itemNumber, name: i.name, uoms: i.uoms, prices: Object.fromEntries(i.uoms.map((u) => [u, i.price])) as never, unavailable: false })) }; }
    const c = await connection(context, data.companyId);
    if (!c?.account_id) return { ok: false as const, message: "Pick a QXO account first.", items: [] };
    const r = await qxoGet(c.environment, "/v2/rest/com/becn/itemlist", { accountId: c.account_id, filter: data.q, showSkuList: "true", pageSize: 24, pageNo: 1 }, data.companyId);
    if (!r.ok) return { ok: false as const, message: r.message, items: [] };
    const items = listOf(r.data).map((p) => ({ itemNumber: str(p, ["itemNumber", "skuId", "sku"]), name: str(p, ["productName", "itemName", "name", "displayName"]), uoms: arr(p, ["uoms", "uomList", "unitOfMeasure"]) })).filter((i) => i.itemNumber);
    const pr = items.length ? await qxoGet(c.environment, "/v2/rest/com/becn/pricing", { accountId: c.account_id, skuIds: skuQuery(items) }, data.companyId) : null;
    const { prices, unavailable } = pr?.ok ? parsePricing(pr.data) : { prices: {}, unavailable: [] as string[] };
    return { ok: true as const, message: pr && !pr.ok ? "Prices could not be loaded; items shown without price." : null, items: items.map((i) => ({ ...i, prices: prices[i.itemNumber] ?? {}, unavailable: unavailable.includes(i.itemNumber) })) };
  });

export const qxoSubmit = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => Company.extend({ orderId: z.string().uuid(), confirmed: z.literal(true) }).parse(d))
  .handler(async ({ data, context }) => {
    const sbx = await import("./sandbox.server");
    if (await sbx.sandboxCompanyOf(context.userId) === data.companyId) {
      await requirePerm(context, data.companyId, "purchasing", "edit");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const id = demoOrderId(data.orderId);
      const { data: up, error } = await supabaseAdmin.from("material_orders").update({ qxo_state: "confirmed", qxo_order_id: id, qxo_message: "DEMO — simulated order, nothing was sent to QXO.", status: "submitted" }).eq("id", data.orderId).eq("company_id", data.companyId).select("id");
      if (error) {
        console.error("Sandbox QXO simulation update failed", { code: error.code, message: error.message, orderId: data.orderId, companyId: data.companyId });
        return { state: null, message: "The simulated order could not be saved. Nothing was sent to QXO." };
      }
      if (!up?.length) return { state: null, message: "Order not found." };
      await sbx.logSandbox(context.userId, data.companyId, "qxo_order", { id });
      return { state: "confirmed" as QxoState, message: "Demo mode — simulated order. Nothing was sent to QXO.", qxoOrderId: id };
    }
    await requirePerm(context, data.companyId, "purchasing", "edit");
    const c = await connection(context, data.companyId);
    const env: QxoEnv = c?.environment === "production" ? "production" : "uat";
    const auth = await getQxoAuth(env, data.companyId);
    if (!auth) return { state: null, message: QXO_NOT_CONNECTED };
    if (!c?.submit_enabled || !c.verified_at || !c.account_id || !c.branch_id) return { state: null, message: "Sending to QXO is switched off until the account and branch are connected and verified." };
    const { data: o } = await context.supabase.from("material_orders").select("*").eq("id", data.orderId).eq("company_id", data.companyId).maybeSingle();
    if (!o || o.supplier !== "QXO") return { state: null, message: "Order not found." };
    if (!canSubmit(o.qxo_state as QxoState)) return { state: o.qxo_state, message: "This order was already sent or is being checked. It won't be sent twice." };
    const items = (o.items as { sku: string; qty: number; unit: string; name?: string }[]) ?? [];
    const uuid = crypto.randomUUID();
    const shipTo = o.method === "Pickup" ? undefined : parseShipTo(o.address ?? "");
    if (o.method !== "Pickup" && !shipTo) return { state: o.qxo_state, message: "Delivery needs a complete street, city, two-letter state and ZIP code." };
    const built = buildSubmitPayload({ apiSiteId: auth.apiSiteId, accountId: c.account_id, uuid, po: o.po, method: o.method === "Pickup" ? "Pickup" : "Delivery", branch: c.branch_id, notes: o.notes || undefined, pickupDate: o.method === "Pickup" ? o.delivery_date ?? undefined : undefined, ...(shipTo ? { address: shipTo } : {}), lines: items.map((l) => ({ itemNumber: l.sku, quantity: l.qty, uom: l.unit, ...(l.name ? { description: l.name } : {}) })) });
    if (!built.ok) return { state: o.qxo_state, message: built.errors.join(". ") };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Claim the order atomically so a double click can't send it twice.
    const { data: claimed } = await supabaseAdmin.from("material_orders").update({ qxo_state: "submitting", qxo_uuid: uuid, qxo_account_id: c.account_id, qxo_environment: env, qxo_submitted_at: new Date().toISOString(), qxo_message: null }).eq("id", o.id).eq("company_id", data.companyId).or("qxo_state.is.null,qxo_state.eq.draft,qxo_state.eq.rejected").select("id");
    if (!claimed?.length) return { state: "submitting", message: "This order is already being sent." };
    const r = await qxoPost(env, "/v2/rest/com/becn/submitOrder", built.body, data.companyId);
    const result = classifySubmit(r.ok ? 200 : r.status === "not_connected" ? 401 : r.status, r.ok ? r.data : null);
    const message = result.state === "confirmed" ? null : result.state === "rejected" ? "QXO did not accept this order. Nothing was placed." : "We couldn't confirm whether QXO received this order. It won't be resent automatically — check with QXO before trying again.";
    await supabaseAdmin.from("material_orders").update({ qxo_state: result.state, qxo_order_id: result.orderId, qxo_message: message, ...(result.state === "confirmed" ? { status: "submitted" } : {}) }).eq("id", o.id);
    return { state: result.state, message, qxoOrderId: result.orderId };
  });

function listOf(b: unknown): Record<string, unknown>[] {
  const r = (b as { result?: unknown })?.result ?? b;
  if (Array.isArray(r)) return r as Record<string, unknown>[];
  if (r && typeof r === "object") for (const v of Object.values(r)) if (Array.isArray(v)) return v as Record<string, unknown>[];
  return [];
}
function str(o: Record<string, unknown>, keys: string[]) { for (const k of keys) if (o[k] != null && o[k] !== "") return String(o[k]); return ""; }
function arr(o: Record<string, unknown>, keys: string[]): string[] {
  for (const k of keys) { const v = o[k]; if (Array.isArray(v)) return v.map((x) => typeof x === "string" ? x : str(x as Record<string, unknown>, ["code", "uom", "name"])).filter(Boolean); if (typeof v === "string" && v) return [v]; }
  return [];
}
