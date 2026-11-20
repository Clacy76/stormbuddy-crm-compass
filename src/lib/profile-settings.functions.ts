import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { invoiceLogoBytesMatchType, invoiceLogoFileError, invoiceLogoPath } from "./invoice-branding";
import { companyProfileInputSchema, myProfileSchema, type WorkspaceProfileSettings } from "./profile-settings";
import { z } from "zod";

type AuthContext = { supabase: any; userId: string; claims: Record<string, unknown> };
const companyIdInput = (input: { companyId: string }) => z.string().uuid("Choose a valid active company.").parse(input.companyId);

async function requireMembership(context: AuthContext, companyId: string) {
  const { data, error } = await context.supabase.rpc("is_member", { _company: companyId });
  if (error || !data) throw new Error("You do not have access to this company.");
}

async function requireOwner(context: AuthContext, companyId: string) {
  const { data, error } = await context.supabase.rpc("has_company_role", { _company: companyId, _roles: ["owner"] });
  if (error || !data) throw new Error("Only an owner of the active company can change Company Profile or its logo.");
}

export const getWorkspaceProfileSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string }) => ({ companyId: companyIdInput(input) }))
  .handler(async ({ data, context }): Promise<WorkspaceProfileSettings> => {
    await requireMembership(context, data.companyId);
    const [companyResult, profileResult, contactResult, brandingResult, ownerResult] = await Promise.all([
      context.supabase.from("companies").select("name,phone,email,street_address,address_unit,city,state,postal_code").eq("id", data.companyId).single(),
      context.supabase.from("profiles").select("display_name,email").eq("id", context.userId).single(),
      context.supabase.from("user_contact_details").select("phone,contact_email,street_address,address_unit,city,state,postal_code").eq("user_id", context.userId).maybeSingle(),
      context.supabase.from("company_branding").select("logo_path,logo_name").eq("company_id", data.companyId).maybeSingle(),
      context.supabase.rpc("has_company_role", { _company: data.companyId, _roles: ["owner"] }),
    ]);
    if (companyResult.error || !companyResult.data) throw new Error("Company Profile could not be loaded.");
    if (profileResult.error || !profileResult.data) throw new Error("My Profile could not be loaded.");
    if (contactResult.error || brandingResult.error) throw new Error("Saved profile details could not be loaded.");
    const company = companyResult.data;
    const profile = profileResult.data;
    const contact = contactResult.data;
    const branding = brandingResult.data;
    return {
      isOwner: !!ownerResult.data,
      authenticationEmail: typeof context.claims.email === "string" ? context.claims.email : profile.email,
      company: {
        name: company.name,
        phone: company.phone,
        email: company.email,
        streetAddress: company.street_address,
        addressUnit: company.address_unit,
        city: company.city,
        state: company.state,
        postalCode: company.postal_code,
      },
      profile: {
        displayName: profile.display_name,
        phone: contact?.phone ?? "",
        contactEmail: contact?.contact_email ?? profile.email,
        streetAddress: contact?.street_address ?? "",
        addressUnit: contact?.address_unit ?? "",
        city: contact?.city ?? "",
        state: contact?.state ?? "",
        postalCode: contact?.postal_code ?? "",
      },
      logoName: branding?.logo_name ?? "",
      logoPath: branding?.logo_path ?? "",
    };
  });

export const saveCompanyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => companyProfileInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.companyId);
    const { data: saved, error } = await context.supabase.from("companies").update({
      name: data.name,
      phone: data.phone,
      email: data.email,
      street_address: data.streetAddress,
      address_unit: data.addressUnit,
      city: data.city,
      state: data.state,
      postal_code: data.postalCode,
    }).eq("id", data.companyId).select("id").maybeSingle();
    if (error || !saved) throw new Error(error?.message ?? "Company Profile was not saved.");
    return { ok: true };
  });

export const saveMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => myProfileSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("save_my_profile_settings", {
      _display_name: data.displayName,
      _phone: data.phone,
      _contact_email: data.contactEmail,
      _street_address: data.streetAddress,
      _address_unit: data.addressUnit,
      _city: data.city,
      _state: data.state,
      _postal_code: data.postalCode,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const uploadCompanyLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: FormData) => {
    if (!(input instanceof FormData)) throw new Error("Choose a logo file to upload.");
    const companyId = z.string().uuid("Choose a valid active company.").parse(String(input.get("companyId") ?? ""));
    const logo = input.get("logo");
    if (!(logo instanceof File)) throw new Error("Choose a PNG, JPEG, or WebP logo.");
    return { companyId, logo };
  })
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.companyId);
    const invalid = invoiceLogoFileError(data.logo);
    if (invalid) throw new Error(invalid);
    const bytes = new Uint8Array(await data.logo.arrayBuffer());
    if (!invoiceLogoBytesMatchType(bytes, data.logo.type)) throw new Error("The file contents do not match its PNG, JPEG, or WebP format.");
    const { data: existing, error: existingError } = await context.supabase.from("company_branding").select("logo_path").eq("company_id", data.companyId).maybeSingle();
    if (existingError) throw new Error("The current logo could not be checked. Nothing was replaced.");
    const path = invoiceLogoPath(data.companyId, data.logo.type, Date.now());
    const { error: uploadError } = await context.supabase.storage.from("company-branding").upload(path, data.logo, { contentType: data.logo.type, upsert: false });
    if (uploadError) throw new Error(`Logo was not uploaded: ${uploadError.message}`);
    const logoName = data.logo.name.trim().slice(0, 200) || "Company logo";
    const { error: saveError } = await context.supabase.from("company_branding").upsert({
      company_id: data.companyId,
      logo_path: path,
      logo_name: logoName,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    });
    if (saveError) {
      await context.supabase.storage.from("company-branding").remove([path]);
      throw new Error(`Logo was not saved; the previous logo is unchanged: ${saveError.message}`);
    }
    const warnings: string[] = [];
    const previousPath = existing?.logo_path as string | null | undefined;
    if (previousPath && previousPath !== path && previousPath.startsWith(`${data.companyId}/`)) {
      const { error } = await context.supabase.storage.from("company-branding").remove([previousPath]);
      if (error) warnings.push("The new logo is active, but the previous file could not be removed from private storage.");
    }
    return { logoName, logoPath: path, warning: warnings.join(" ") };
  });

export const removeCompanyLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string }) => ({ companyId: companyIdInput(input) }))
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.companyId);
    const { data: existing, error: existingError } = await context.supabase.from("company_branding").select("logo_path").eq("company_id", data.companyId).maybeSingle();
    if (existingError) throw new Error("The current logo could not be checked. Nothing was removed.");
    const previousPath = existing?.logo_path as string | null | undefined;
    if (!previousPath) return { logoPath: "", logoName: "", warning: "" };
    const { error } = await context.supabase.from("company_branding").update({ logo_path: null, logo_name: null, updated_by: context.userId, updated_at: new Date().toISOString() }).eq("company_id", data.companyId);
    if (error) throw new Error(`Logo was not removed: ${error.message}`);
    let warning = "";
    if (previousPath.startsWith(`${data.companyId}/`)) {
      const { error: deleteError } = await context.supabase.storage.from("company-branding").remove([previousPath]);
      if (deleteError) warning = "The logo was removed from Company Profile, but its previous file could not be removed from private storage.";
    }
    return { logoPath: "", logoName: "", warning };
  });
