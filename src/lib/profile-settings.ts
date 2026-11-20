import { z } from "zod";

const optionalEmail = z.string().trim().max(320, "Email must be 320 characters or fewer.").refine(
  (value) => !value || z.string().email().safeParse(value).success,
  "Enter a valid email address.",
);
const optionalPhone = z.string().trim().max(40, "Phone must be 40 characters or fewer.").refine(
  (value) => !value || /^[0-9+().\-\sxX]{7,40}$/.test(value),
  "Enter a valid phone number.",
);
const optionalPostalCode = z.string().trim().max(10).refine(
  (value) => !value || /^\d{5}(?:-\d{4})?$/.test(value),
  "Enter a 5-digit ZIP code or ZIP+4.",
);
const addressFields = {
  streetAddress: z.string().trim().max(160, "Street address must be 160 characters or fewer."),
  addressUnit: z.string().trim().max(40, "Unit or suite must be 40 characters or fewer."),
  city: z.string().trim().max(100, "City must be 100 characters or fewer."),
  state: z.string().trim().max(80, "State must be 80 characters or fewer."),
  postalCode: optionalPostalCode,
};

export const companyProfileSchema = z.object({
  name: z.string().trim().min(1, "Company name is required.").max(200, "Company name must be 200 characters or fewer."),
  phone: optionalPhone,
  email: optionalEmail,
  ...addressFields,
});

export const companyProfileInputSchema = companyProfileSchema.extend({
  companyId: z.string().uuid("Choose a valid active company."),
});

export const myProfileSchema = z.object({
  displayName: z.string().trim().min(1, "Your name is required.").max(120, "Your name must be 120 characters or fewer."),
  phone: optionalPhone,
  contactEmail: optionalEmail,
  ...addressFields,
});

export type CompanyProfileForm = z.infer<typeof companyProfileSchema>;
export type CompanyProfileInput = z.infer<typeof companyProfileInputSchema>;
export type MyProfileForm = z.infer<typeof myProfileSchema>;

export const emptyCompanyProfile: CompanyProfileForm = {
  name: "", phone: "", email: "", streetAddress: "", addressUnit: "", city: "", state: "", postalCode: "",
};

export const emptyMyProfile: MyProfileForm = {
  displayName: "", phone: "", contactEmail: "", streetAddress: "", addressUnit: "", city: "", state: "", postalCode: "",
};

export interface WorkspaceProfileSettings {
  isOwner: boolean;
  authenticationEmail: string;
  company: CompanyProfileForm;
  profile: MyProfileForm;
  logoName: string;
  logoPath: string;
  logoWarning?: string;
}

export function firstValidationMessage(result: { success: boolean; error?: z.ZodError }): string {
  return result.success ? "" : result.error?.issues[0]?.message ?? "Check the highlighted information.";
}
