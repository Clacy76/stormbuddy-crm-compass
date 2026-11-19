import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEMO_QXO_CATALOG } from "./sandbox-rules";
import { defaultEnvironment, environmentLabel, normalizeEnvironment, SUPPLIERS, type MaterialLine, type SupplierEnvironment, type SupplierName } from "./supplier";
import { authenticateSrsClientCredentials, supplierOAuthMissing, supplierSubmitMissing, startSupplierOAuth, storeSupplierTokens, validSupplierToken } from "./supplier-auth.server";
import { branchMatchesAccount } from "./srs";
import { fetchSupplierSetup, searchSupplierCatalog } from "./supplier-adapters.server";

// The named imports above intentionally contain only client-safe types/rules; server adapters execute inside handlers.
type Ctx = { supabase: any; userId: string };
const Company = z.object({ companyId: z.string().uuid() });
const SupplierInput = Company.extend({ supplier: z.enum(SUPPLIERS) });
const EnvironmentInput = SupplierInput.extend({ environment: z.enum(["uat", "sandbox", "production"]) });
const Line = z.object({ sku: z.string().trim().min(1).max(80), name: z.string().max(240), qty: z.number().int().positive().max(1_000_000), unit: z.string().trim().min(1).max(12), price: z.number().finite().nonnegative().nullable() });

async function requirePerm(ctx: Ctx, companyId: string, area: "purchasing" | "integrations", action: string) {
  const { data } = await ctx.supabase.rpc("has_perm", { _company: companyId, _area: area, _action: action });
  if (!data) throw new Error(`Your role cannot ${action} ${area} for this company`);
}
async function realCompany(ctx: Ctx, companyId: string) {
  const sandbox = await import("./sandbox.server");
  await sandbox.denySandbox(ctx.userId, "supplier_connection", companyId);
}
function requireEnvironment(supplier: SupplierName, environment: SupplierEnvironment) {
  if (normalizeEnvironment(supplier, environment) !== environment) throw new Error(`${supplier} does not support that environment`);
}
async function connection(ctx: Ctx, companyId: string, supplier: SupplierName) {
  const { data } = await ctx.supabase.from("supplier_connections").select("*").eq("company_id", companyId).eq("supplier", supplier).maybeSingle();
  return data;
}
async function event(companyId: string, orderId: string | null, actor: string, name: string, detail: Record<string, unknown> = {}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("supplier_order_events").insert({ company_id: companyId, order_id: orderId, actor, event: name, detail: detail as never });
}

export const supplierStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => Company.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "purchasing", "view");
    const sandbox = await import("./sandbox.server");
    const demo = await sandbox.sandboxCompanyOf(ctx.userId) === data.companyId;
    const { data: manage } = await ctx.supabase.rpc("has_perm", { _company: data.companyId, _area: "integrations", _action: "manage" });
    const rows = await Promise.all(SUPPLIERS.map(async (supplier) => {
      const c = demo ? null : await connection(ctx, data.companyId, supplier);
      const environment = (c?.environment ?? defaultEnvironment(supplier)) as SupplierEnvironment;
      if (demo && supplier === "QXO") return { supplier, environment, simulated: true, configured: true, authReady: true, verified: true, submitEnabled: true, canManage: false, status: "connected", accountId: "DEMO-ACCT", accountName: "Demo Roofing Co. (simulated)", branchId: "DEMO-BR-1", branchName: "Demo Dallas Branch", lastVerifiedAt: null, lastError: null, missing: [], submitMissing: [], environmentLabel: environmentLabel(environment, supplier) };
      let authReady = false;
      if (c && c.status !== "disconnected") {
        try { authReady = (await validSupplierToken(data.companyId, supplier)).environment === environment; } catch { authReady = false; }
      }
      const missing = supplierOAuthMissing(supplier, environment);
      const submitMissing = supplierSubmitMissing(supplier, environment);
      const verified = !!c?.verified_at && !!c.account_id && !!c.branch_id;
      return { supplier, environment, simulated: false, configured: missing.length === 0, authReady, verified, submitEnabled: !!(c?.submit_enabled && verified && authReady && submitMissing.length === 0), canManage: !!manage && !demo, status: c?.status ?? "disconnected", accountId: c?.account_id ?? "", accountName: c?.account_name ?? "", branchId: c?.branch_id ?? "", branchName: c?.branch_name ?? "", lastVerifiedAt: c?.last_verified_at ?? null, lastError: c?.last_error ?? null, missing, submitMissing, environmentLabel: environmentLabel(environment, supplier) };
    }));
    return { rows, simulated: demo };
  });

export const supplierConnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => EnvironmentInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "integrations", "manage");
    await realCompany(ctx, data.companyId);
    requireEnvironment(data.supplier, data.environment);
    const environment = normalizeEnvironment(data.supplier, data.environment);
    if (data.supplier === "SRS Distribution") {
      const tokens = await authenticateSrsClientCredentials(environment);
      await storeSupplierTokens(data.companyId, data.supplier, environment, tokens, ctx.userId);
      return { url: null };
    }
    const url = await startSupplierOAuth(data.companyId, data.supplier, environment, ctx.userId);
    return { url };
  });

export const supplierChoices = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => EnvironmentInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "integrations", "manage");
    await realCompany(ctx, data.companyId);
    requireEnvironment(data.supplier, data.environment);
    const result = await fetchSupplierSetup(data.companyId, data.supplier, data.environment);
    return { ok: result.ok, accounts: result.data.accounts, branches: result.data.branches, message: result.message };
  });

export const supplierSaveSelection = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => EnvironmentInput.extend({ accountId: z.string().trim().min(1).max(120), branchId: z.string().trim().min(1).max(120) }).parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "integrations", "manage");
    await realCompany(ctx, data.companyId);
    requireEnvironment(data.supplier, data.environment);
    const result = await fetchSupplierSetup(data.companyId, data.supplier, data.environment);
    if (!result.ok) throw new Error(result.message);
    const account = result.data.accounts.find((a) => a.id === data.accountId);
    const branch = result.data.branches.find((b) => b.id === data.branchId && branchMatchesAccount(data.supplier, b.accountId, data.accountId));
    if (!account || !branch) throw new Error("That account or branch was not returned together for this verified supplier identity");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin.from("supplier_connections").upsert({ company_id: data.companyId, supplier: data.supplier, environment: data.environment, account_id: account.id, account_name: account.name, branch_id: branch.id, branch_name: branch.name, status: "connected", verified_at: now, last_verified_at: now, submit_enabled: false, last_error: null, connected_by: ctx.userId, updated_at: now }, { onConflict: "company_id,supplier" });
    if (error) throw new Error("Could not save the verified supplier selection");
    await event(data.companyId, null, ctx.userId, "connection_verified", { supplier: data.supplier, environment: data.environment, accountId: account.id, branchId: branch.id });
    return { ok: true, message: "Account and branch verified. Submission remains off until explicitly enabled." };
  });

export const supplierSetSubmit = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => SupplierInput.extend({ enabled: z.boolean(), confirmProduction: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "integrations", "manage");
    await realCompany(ctx, data.companyId);
    const c = await connection(ctx, data.companyId, data.supplier);
    if (!c && !data.enabled) return { ok: true };
    if (data.enabled) {
      if (!c?.verified_at || !c.account_id || !c.branch_id) throw new Error("Verify an account and branch before enabling submission");
      if (c.environment === "production" && !data.confirmProduction) throw new Error("Confirm that these are real production orders, not tests");
      const missing = supplierSubmitMissing(data.supplier, c.environment);
      if (missing.length) throw new Error(`Submission setup is incomplete: ${missing.join(", ")}`);
      await validSupplierToken(data.companyId, data.supplier);
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("supplier_connections").update({ submit_enabled: data.enabled, updated_at: new Date().toISOString() }).eq("id", c!.id).eq("company_id", data.companyId);
    if (error) throw new Error("Could not update supplier submission setting");
    await event(data.companyId, null, ctx.userId, data.enabled ? "submission_enabled" : "submission_disabled", { supplier: data.supplier, environment: c!.environment });
    return { ok: true };
  });

export const supplierDisconnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => SupplierInput.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "integrations", "manage");
    await realCompany(ctx, data.companyId);
    const c = await connection(ctx, data.companyId, data.supplier);
    if (!c) return { ok: true };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("supplier_credentials").delete().eq("connection_id", c.id);
    const { error } = await supabaseAdmin.from("supplier_connections").update({ status: "disconnected", verified_at: null, submit_enabled: false, last_error: null, updated_at: new Date().toISOString() }).eq("id", c.id).eq("company_id", data.companyId);
    if (error) throw new Error("Could not disconnect supplier");
    await event(data.companyId, null, ctx.userId, "connection_disconnected", { supplier: data.supplier });
    return { ok: true };
  });

export const supplierSearch = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => SupplierInput.extend({ q: z.string().trim().min(2).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "purchasing", "view");
    const sandbox = await import("./sandbox.server");
    if (await sandbox.sandboxCompanyOf(ctx.userId) === data.companyId) {
      if (data.supplier !== "QXO") return { ok: false, items: [], message: "This training workspace simulates QXO only." };
      const q = data.q.toLowerCase();
      return { ok: true, items: DEMO_QXO_CATALOG.filter((i) => i.name.toLowerCase().includes(q) || q.length < 3).map((i) => ({ itemNumber: i.itemNumber, name: i.name, uoms: i.uoms, prices: Object.fromEntries(i.uoms.map((u) => [u, i.price])), unavailable: false, requiresDimensions: false })), message: "TRAINING ONLY — fictional products and prices; no supplier request was made." };
    }
    const c = await connection(ctx, data.companyId, data.supplier);
    if (!c?.verified_at || !c.account_id || !c.branch_id) return { ok: false, items: [], message: `Connect and verify ${data.supplier}; no sample catalog is substituted.` };
    const result = await searchSupplierCatalog(data.companyId, data.supplier, c.environment, c.account_id, c.branch_id, data.q);
    return { ok: result.ok, items: result.data, message: result.message };
  });

export const materialOrderList = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => Company.parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "purchasing", "view");
    const { data: rows, error } = await ctx.supabase.from("material_orders").select("id,po,reference,job_rec_id,supplier,status,delivery_date,delivery_time,method,address,notes,items,created_at,updated_at,qxo_state,qxo_order_id,qxo_message,qxo_environment,qxo_account_id,qxo_submitted_at,supplier_environment,supplier_account_id,supplier_state,supplier_order_id,supplier_receipt,supplier_message,supplier_submitted_at,supplier_delivery_service,supplier_contact_name,supplier_contact_email,supplier_contact_phone,supplier_status_checked_at").eq("company_id", data.companyId).order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error("Could not load material orders");
    return { orders: rows ?? [] };
  });

export const materialOrderSave = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => Company.extend({
    orderId: z.string().uuid().optional(), jobId: z.string().trim().min(1).max(80), supplier: z.enum(SUPPLIERS), po: z.string().trim().min(1).max(40), reference: z.string().max(120),
    deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), deliveryTime: z.enum(["AM", "PM", "Anytime"]), method: z.enum(["Delivery", "Pickup"]),
    address: z.string().trim().max(300), notes: z.string().max(1000), items: z.array(Line).min(1).max(100),
    supplierDeliveryService: z.enum(["COM", "CPU", "EXP", "OTR", "OTG", "OTW", "TPC"]).nullable().optional(),
    supplierContactName: z.string().trim().max(120).optional(), supplierContactEmail: z.string().trim().max(200).optional(), supplierContactPhone: z.string().trim().max(40).optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "purchasing", "edit");
    if (data.method === "Delivery" && !data.address) throw new Error("Delivery requires a ship-to address");
    if (data.supplier === "ABC Supply") {
      if (!data.po || data.po.length > 16) throw new Error("ABC purchase order must be 1–16 characters");
      if (!data.reference.trim()) throw new Error("ABC requires a job name in PO reference");
      if (!data.address) throw new Error("ABC requires a complete job/site address for both delivery and pickup");
      if (!data.supplierDeliveryService) throw new Error("Choose the ABC delivery service confirmed for this branch");
      if (data.method === "Pickup" && !["CPU", "EXP"].includes(data.supplierDeliveryService)) throw new Error("ABC pickup requires Customer Pickup or Express Pickup");
      if (data.method === "Delivery" && ["CPU", "EXP"].includes(data.supplierDeliveryService)) throw new Error("An ABC pickup service cannot be used for delivery");
      if (!data.supplierContactName || !data.supplierContactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.supplierContactEmail) || (data.supplierContactPhone ?? "").replace(/\D/g, "").length < 7) throw new Error("ABC requires the delivery contact's name, valid email and phone");
      if (data.items.length > 99) throw new Error("ABC orders are limited to 99 lines");
    }
    const { data: job } = await ctx.supabase.from("crm_records").select("rec_id").eq("company_id", data.companyId).eq("kind", "jobs").eq("rec_id", data.jobId).maybeSingle();
    if (!job) throw new Error("Choose a job you can access in this company");
    const { validateMaterialLines } = await import("./supplier");
    const lineErrors = validateMaterialLines(data.items as MaterialLine[]);
    if (lineErrors.length) throw new Error(lineErrors.join(". "));
    const values = { job_rec_id: data.jobId, supplier: data.supplier, po: data.po, reference: data.reference, delivery_date: data.deliveryDate, delivery_time: data.deliveryTime, method: data.method, address: data.address, notes: data.notes, items: data.items,
      supplier_delivery_service: data.supplier === "ABC Supply" ? data.supplierDeliveryService ?? null : null,
      supplier_contact_name: data.supplier === "ABC Supply" ? data.supplierContactName ?? "" : "", supplier_contact_email: data.supplier === "ABC Supply" ? data.supplierContactEmail ?? "" : "", supplier_contact_phone: data.supplier === "ABC Supply" ? data.supplierContactPhone ?? "" : "",
      status: "draft" as const, updated_at: new Date().toISOString() };
    let orderId = data.orderId;
    if (orderId) {
      const { data: old } = await ctx.supabase.from("material_orders").select("id,qxo_state,supplier_state").eq("company_id", data.companyId).eq("id", orderId).maybeSingle();
      if (!old) throw new Error("Draft not found in this company");
      if (["submitting", "confirmed", "unknown"].includes(old.qxo_state ?? old.supplier_state ?? "draft")) throw new Error("Sent or ambiguous orders cannot be edited");
      const { error } = await ctx.supabase.from("material_orders").update(values).eq("company_id", data.companyId).eq("id", orderId);
      if (error) throw new Error("Could not update this draft; your role or the order state may prevent changes");
    } else {
      const { data: inserted, error } = await ctx.supabase.from("material_orders").insert({ ...values, company_id: data.companyId, created_by: ctx.userId }).select("id").single();
      if (error || !inserted) throw new Error("Could not save this draft; check the job and your purchasing permission");
      orderId = inserted.id;
    }
    await event(data.companyId, orderId!, ctx.userId, data.orderId ? "draft_updated" : "draft_created", { supplier: data.supplier, jobId: data.jobId, po: data.po, lineCount: data.items.length });
    return { id: orderId!, message: "Draft saved. Nothing was sent to the supplier." };
  });

export const supplierSubmitUnavailable = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => SupplierInput.extend({ orderId: z.string().uuid(), confirmed: z.literal(true) }).parse(d))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    await requirePerm(ctx, data.companyId, "purchasing", "edit");
    await realCompany(ctx, data.companyId);
    if (data.supplier === "QXO") throw new Error("Use the QXO submission adapter");
    if (data.supplier === "ABC Supply") throw new Error("Use the reviewed ABC submission adapter");
    const missing = supplierSubmitMissing(data.supplier);
    return { state: null, message: `${data.supplier} was not contacted. Its confirmed order schema is not enabled (${missing.join(", ")}). The draft is unchanged.` };
  });
