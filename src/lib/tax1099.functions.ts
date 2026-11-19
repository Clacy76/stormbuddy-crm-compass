// Contractor Tax Center server functions. Tax IDs are encrypted server-side
// with pgcrypto and the TAX_TIN_KEY secret; the browser only ever sees last4.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { validateTin, W9_STATUSES } from "@/lib/tax1099";

type Ctx = { supabase: any; userId: string };
const CompanyInput = z.object({ companyId: z.string().uuid() });

/** Contractor tax identities, W-9s and delivery details belong to the company owner alone. */
async function taxCompany(ctx: Ctx, _action: "view" | "edit", companyId: string) {
  const { data: membership } = await ctx.supabase
    .from("company_members").select("company_id, role").eq("company_id", companyId).eq("user_id", ctx.userId).maybeSingle();
  if (!membership) throw new Error("You are not a member of this company");
  const { data: allowed } = await ctx.supabase
    .rpc("has_company_role", { _company: membership.company_id, _roles: ["owner"] });
  if (!allowed) throw new Error("Only the company owner can access contractor tax and payment details.");
  return companyId;
}

const tinKey = () => {
  const key = process.env["TAX_TIN_KEY"];
  if (!key) throw new Error("Tax ID encryption is not configured.");
  return key;
};

export const listContractorTax = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CompanyInput.parse(input))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    const companyId = await taxCompany(ctx, "view", data.companyId);
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "listContractorTax", companyId);
    const { data: rows, error } = await ctx.supabase
      .from("contractor_tax")
      .select("contractor_key, contractor_name, legal_name, business_name, address, fed_classification, tin_type, tin_last4, w9_status, electronic_consent, deliveries, audit, updated_at")
      .eq("company_id", companyId);
    if (error) throw new Error(error.message);
    return { companyId, rows: rows ?? [] };
  });

const W9Input = CompanyInput.extend({
  contractorKey: z.string().max(60),
  contractorName: z.string().max(200),
  legalName: z.string().max(200),
  businessName: z.string().max(200),
  address: z.string().max(400),
  fedClassification: z.string().max(30),
  tinType: z.enum(["ssn", "ein"]),
  tin: z.string().max(20),
  electronicConsent: z.boolean(),
});

export const saveW9 = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => W9Input.parse(input))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    const companyId = await taxCompany(ctx, "edit", data.companyId);
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "saveW9", companyId);
    const tin = validateTin(data.tin, data.tinType);
    if (!tin.ok) throw new Error(tin.error);
    const { data: enc, error: encErr } = await ctx.supabase
      .rpc("tax_encrypt_tin", { _tin: tin.digits, _key: tinKey() });
    if (encErr) throw new Error("Could not secure the tax ID.");
    const auditEntry = { at: new Date().toISOString(), who: ctx.userId, action: "W-9 saved" };
    const { data: existing } = await ctx.supabase
      .from("contractor_tax").select("audit").eq("company_id", companyId).eq("contractor_key", data.contractorKey).maybeSingle();
    const audit = [...(existing?.audit ?? []), auditEntry];
    const { error } = await ctx.supabase.from("contractor_tax").upsert({
      company_id: companyId,
      contractor_key: data.contractorKey,
      contractor_name: data.contractorName,
      legal_name: data.legalName,
      business_name: data.businessName,
      address: data.address,
      fed_classification: data.fedClassification,
      tin_type: data.tinType,
      tin_enc: enc,
      tin_last4: tin.last4,
      w9_status: "Received",
      electronic_consent: data.electronicConsent,
      audit,
      updated_at: new Date().toISOString(),
      created_by: ctx.userId,
    }, { onConflict: "company_id,contractor_key" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

const StatusInput = CompanyInput.extend({
  contractorKey: z.string().max(60),
  contractorName: z.string().max(200),
  status: z.enum(W9_STATUSES),
});

export const setW9Status = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => StatusInput.parse(input))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    const companyId = await taxCompany(ctx, "edit", data.companyId);
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "setW9Status", companyId);
    const { data: existing } = await ctx.supabase
      .from("contractor_tax").select("audit").eq("company_id", companyId).eq("contractor_key", data.contractorKey).maybeSingle();
    const audit = [...(existing?.audit ?? []), { at: new Date().toISOString(), who: ctx.userId, action: `W-9 status → ${data.status}` }];
    const { error } = await ctx.supabase.from("contractor_tax").upsert({
      company_id: companyId,
      contractor_key: data.contractorKey,
      contractor_name: data.contractorName,
      w9_status: data.status,
      audit,
      updated_at: new Date().toISOString(),
      created_by: ctx.userId,
    }, { onConflict: "company_id,contractor_key" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

const DeliveryInput = CompanyInput.extend({
  contractorKey: z.string().max(60),
  contractorName: z.string().max(200),
  year: z.number().int().min(2020).max(2100),
  method: z.enum(["print", "portal", "email_notice"]),
});

export const recordDelivery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => DeliveryInput.parse(input))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    const companyId = await taxCompany(ctx, "edit", data.companyId);
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "recordDelivery", companyId);
    const { data: existing } = await ctx.supabase
      .from("contractor_tax").select("deliveries, audit").eq("company_id", companyId).eq("contractor_key", data.contractorKey).maybeSingle();
    const at = new Date().toISOString();
    const deliveries = [...(existing?.deliveries ?? []), { year: data.year, method: data.method, at, by: ctx.userId }];
    const audit = [...(existing?.audit ?? []), { at, who: ctx.userId, action: `1099-NEC ${data.year} delivered (${data.method})` }];
    const { error } = await ctx.supabase.from("contractor_tax").upsert({
      company_id: companyId,
      contractor_key: data.contractorKey,
      contractor_name: data.contractorName,
      deliveries,
      audit,
      updated_at: at,
      created_by: ctx.userId,
    }, { onConflict: "company_id,contractor_key" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Full form data for printing a recipient copy — includes the decrypted tax
 *  ID, so this stays behind the company-owner check and is never listed. */
export const get1099FormData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CompanyInput.extend({ contractorKey: z.string().max(60) }).parse(input))
  .handler(async ({ data, context }) => {
    const ctx = context as Ctx;
    const companyId = await taxCompany(ctx, "view", data.companyId);
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "get1099FormData", companyId);
    const { data: row, error } = await ctx.supabase
      .from("contractor_tax")
      .select("contractor_name, legal_name, business_name, address, fed_classification, tin_type, tin_enc")
      .eq("company_id", companyId).eq("contractor_key", data.contractorKey).maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("No W-9 on file for this contractor.");
    let tin = "";
    if (row.tin_enc) {
      const { data: plain, error: decErr } = await ctx.supabase
        .rpc("tax_decrypt_tin", { _enc: row.tin_enc, _key: tinKey() });
      if (decErr) throw new Error("Could not read the tax ID.");
      const digits = String(plain ?? "");
      tin = row.tin_type === "ein" ? `${digits.slice(0, 2)}-${digits.slice(2)}` : `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
    }
    const { data: company } = await ctx.supabase.from("companies").select("name").eq("id", companyId).single();
    return {
      payer: company?.name ?? "",
      legalName: row.legal_name,
      businessName: row.business_name,
      address: row.address,
      fedClassification: row.fed_classification,
      tin,
    };
  });
