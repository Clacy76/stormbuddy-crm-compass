import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { abcExactItemsRequest, abcPricingRequest, buildAbcOrder, classifyAbcSubmission, parseAbcCatalog, parseAbcOrderStatus, parseAbcPricing, requireAbcEnvironment } from "./abc";
import { abcRequest } from "./abc.server";
import { supplierSubmitMissing } from "./supplier-auth.server";
import type { MaterialLine } from "./supplier";

type Ctx = { supabase: any; userId: string };
const Input = z.object({ companyId: z.string().uuid(), orderId: z.string().uuid() });

async function requirePerm(ctx: Ctx, companyId: string, action: "view" | "edit") {
  const { data } = await ctx.supabase.rpc("has_perm", { _company: companyId, _area: "purchasing", _action: action });
  if (!data) throw new Error(`Your role cannot ${action} ABC material orders for this company`);
}
async function denySandbox(ctx: Ctx, companyId: string) {
  const sandbox = await import("./sandbox.server");
  await sandbox.denySandbox(ctx.userId, "supplier_order", companyId);
}
async function event(companyId: string, orderId: string, actor: string, name: string, detail: Record<string, unknown>) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("supplier_order_events").insert({ company_id: companyId, order_id: orderId, actor, event: name, detail: detail as never });
}

export const abcSubmit = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.extend({ confirmed: z.literal(true) }).parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "edit");
    await denySandbox(ctx, data.companyId);
    const { data: c } = await ctx.supabase.from("supplier_connections").select("*").eq("company_id", data.companyId).eq("supplier", "ABC Supply").maybeSingle();
    if (!c?.submit_enabled || !c.verified_at || !c.account_id || !c.branch_id) return { state: null, message: "ABC submission is off until the signed-in user's Ship-To account and branch are verified and submission is explicitly enabled." };
    const missing = supplierSubmitMissing("ABC Supply", c.environment);
    if (missing.length) return { state: null, message: `ABC submission setup is incomplete: ${missing.join(", ")}. Nothing was sent.` };
    const environment = requireAbcEnvironment(c.environment);
    const { data: o } = await ctx.supabase.from("material_orders").select("*").eq("company_id", data.companyId).eq("id", data.orderId).maybeSingle();
    if (!o || o.supplier !== "ABC Supply") return { state: null, message: "ABC draft not found in this company." };
    const currentState = o.supplier_state ?? "draft";
    if (!["draft", "rejected"].includes(currentState)) return { state: currentState, message: "This ABC order was already submitted or has an ambiguous outcome. It will not be sent twice." };
    const items = (Array.isArray(o.items) ? o.items : []) as MaterialLine[];
    if (!items.length || items.length > 99) return { state: currentState, message: "ABC accepts 1–99 lines; this draft was not sent." };
    if (items.some((line) => line.price == null)) return { state: currentState, message: "Add every line from ABC's catalog with current account pricing before submission. Nothing was sent." };

    // Revalidate item availability, UOM, dimensions and current account price before claiming the order.
    const productsResponse = await abcRequest(data.companyId, environment, "POST", "/api/product/v1/search/items", abcExactItemsRequest(items.map((line) => line.sku), c.branch_id));
    if (!productsResponse.status || productsResponse.status >= 400) return { state: currentState, message: `${productsResponse.message ?? "ABC item validation failed"}; the draft was not sent.` };
    const catalog = parseAbcCatalog(productsResponse.data, c.branch_id);
    const priceRequestLines = items.map((line, index) => ({ id: String(index + 1), itemNumber: line.sku, quantity: line.qty, uom: line.unit }));
    // The order endpoint supports 99 lines; price in documented batches of 50.
    const priced = new Map<string, { unitPrice: number; priceUom: string; status: string }>();
    for (let offset = 0; offset < priceRequestLines.length; offset += 50) {
      const chunk = priceRequestLines.slice(offset, offset + 50);
      const response = await abcRequest(data.companyId, environment, "POST", "/api/pricing/v2/prices", abcPricingRequest(crypto.randomUUID(), c.account_id, c.branch_id, chunk));
      if (!response.status || response.status >= 400) return { state: currentState, message: `${response.message ?? "ABC pricing failed"}; the draft was not sent.` };
      for (const line of parseAbcPricing(response.data)) priced.set(line.id, { unitPrice: line.unitPrice, priceUom: line.priceUom, status: line.status });
    }
    const validatedLines = items.map((line, index) => {
      const item = catalog.find((candidate) => candidate.itemNumber === line.sku);
      const price = priced.get(String(index + 1));
      if (!item?.availableAtBranch || !item.uoms.includes(line.unit)) throw new Error(`ABC did not verify ${line.sku} and ${line.unit} at branch ${c.branch_id}; nothing was sent.`);
      if (!price || (price.status && price.status !== "OK")) throw new Error(`ABC did not return current account pricing for ${line.sku}; nothing was sent.`);
      if (line.price == null || Math.abs(line.price - price.unitPrice) > 0.000001 || line.unit !== price.priceUom) throw new Error(`ABC pricing changed for ${line.sku}. Review the current catalog price and update the draft before submitting; nothing was sent.`);
      return { ...line, catalogName: item.name, priceUom: price.priceUom, requiresDimensions: item.requiresDimensions };
    });
    const { data: profile } = await ctx.supabase.from("profiles").select("display_name,email").eq("id", ctx.userId).maybeSingle();
    const requestId = crypto.randomUUID();
    const built = buildAbcOrder({
      requestId, purchaseOrder: o.po, jobName: o.reference, accountId: c.account_id, branchId: c.branch_id,
      deliveryService: o.supplier_delivery_service ?? "", method: o.method, deliveryDate: o.delivery_date ?? "", deliveryTime: o.delivery_time,
      address: o.address ?? "", notes: o.notes ?? "", submitter: { name: profile?.display_name ?? "", email: profile?.email ?? "" },
      deliveryContact: { name: o.supplier_contact_name ?? "", email: o.supplier_contact_email ?? "", phone: o.supplier_contact_phone ?? "" }, lines: validatedLines,
    });
    if (!built.ok) return { state: currentState, message: `${built.errors.join(". ")}. Nothing was sent.` };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    const { data: claimed } = await supabaseAdmin.from("material_orders").update({
      supplier_state: "submitting", supplier_request_id: requestId, supplier_account_id: c.account_id, supplier_branch_id: c.branch_id,
      supplier_environment: environment, supplier_submitted_at: now, supplier_message: null,
    }).eq("id", o.id).eq("company_id", data.companyId).or("supplier_state.is.null,supplier_state.eq.draft,supplier_state.eq.rejected").select("id");
    if (!claimed?.length) return { state: "submitting", message: "This ABC order was already claimed; it will not be sent twice." };
    const response = await abcRequest(data.companyId, environment, "POST", "/api/order/v2/orders", built.body);
    const result = classifyAbcSubmission(response.status, response.data, requestId);
    const message = result.state === "confirmed" ? null : result.state === "rejected" ? "ABC did not accept this order. No confirmation was returned; review the draft and connection before retrying." : "ABC's response was missing or ambiguous. This order will not be resent automatically; reconcile the request ID with ABC before any retry.";
    await supabaseAdmin.from("material_orders").update({
      supplier_state: result.state, supplier_order_id: result.confirmationNumber,
      supplier_receipt: result.confirmationNumber ? { orderId: result.confirmationNumber, confirmationNumber: result.confirmationNumber, status: "Requested" } : null,
      supplier_message: message, ...(result.state === "confirmed" ? { status: "submitted" } : {}),
    }).eq("id", o.id).eq("company_id", data.companyId).eq("supplier_request_id", requestId);
    await event(data.companyId, o.id, ctx.userId, `abc_submission_${result.state}`, { environment, requestId, confirmationNumber: result.confirmationNumber });
    return { state: result.state, message, supplierOrderId: result.confirmationNumber };
  });

export const abcOrderRefresh = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "view");
    await denySandbox(ctx, data.companyId);
    const { data: o } = await ctx.supabase.from("material_orders").select("id,supplier,supplier_state,supplier_order_id,supplier_environment").eq("company_id", data.companyId).eq("id", data.orderId).maybeSingle();
    if (!o || o.supplier !== "ABC Supply" || o.supplier_state !== "confirmed" || !o.supplier_order_id) return { ok: false, message: "This order has no ABC confirmation to check." };
    const environment = requireAbcEnvironment(o.supplier_environment);
    const response = await abcRequest(data.companyId, environment, "GET", `/api/order/v2/orders?confirmationNumber=${encodeURIComponent(o.supplier_order_id)}`);
    if (response.status === 404) return { ok: true, message: "ABC has not published order details yet; the branch may still be reviewing the Requested order.", status: "Requested" };
    if (!response.status || response.status >= 400) return { ok: false, message: `${response.message ?? "ABC status could not be loaded"}; the saved receipt was not changed.` };
    const parsed = parseAbcOrderStatus(response.data, o.supplier_order_id);
    if (!parsed) return { ok: false, message: "ABC returned no matching order details; the saved receipt was not changed." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("material_orders").update({ supplier_receipt: { orderId: parsed.confirmationNumber, confirmationNumber: parsed.confirmationNumber, orderNumber: parsed.orderNumber, status: parsed.status }, supplier_status_checked_at: new Date().toISOString(), supplier_message: `ABC status: ${parsed.status}` }).eq("id", o.id).eq("company_id", data.companyId);
    await event(data.companyId, o.id, ctx.userId, "abc_status_checked", { environment, confirmationNumber: parsed.confirmationNumber, orderNumber: parsed.orderNumber, status: parsed.status });
    return { ok: true, message: `ABC status: ${parsed.status}`, status: parsed.status, orderNumber: parsed.orderNumber };
  });
