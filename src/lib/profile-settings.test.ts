import { describe, expect, it } from "vitest";
import { companyProfileInputSchema, companyProfileSchema, emptyCompanyProfile, emptyMyProfile, myProfileSchema } from "./profile-settings";

describe("company profile settings", () => {
  it("requires a company name and trims saved values", () => {
    expect(companyProfileSchema.safeParse({ ...emptyCompanyProfile, name: "  " }).success).toBe(false);
    expect(companyProfileSchema.parse({ ...emptyCompanyProfile, name: "  Example Roofing  " }).name).toBe("Example Roofing");
  });

  it("validates business email and phone without requiring either", () => {
    expect(companyProfileSchema.safeParse({ ...emptyCompanyProfile, name: "Example", email: "office@example.com", phone: "+1 (555) 123-4567" }).success).toBe(true);
    expect(companyProfileSchema.safeParse({ ...emptyCompanyProfile, name: "Example", email: "not-an-email" }).success).toBe(false);
    expect(companyProfileSchema.safeParse({ ...emptyCompanyProfile, name: "Example", phone: "call me" }).success).toBe(false);
  });

  it("accepts ZIP and ZIP+4 and rejects incomplete ZIP codes", () => {
    expect(companyProfileSchema.safeParse({ ...emptyCompanyProfile, name: "Example", postalCode: "75001" }).success).toBe(true);
    expect(companyProfileSchema.safeParse({ ...emptyCompanyProfile, name: "Example", postalCode: "75001-1234" }).success).toBe(true);
    expect(companyProfileSchema.safeParse({ ...emptyCompanyProfile, name: "Example", postalCode: "123" }).success).toBe(false);
  });

  it("requires a real UUID for the active company", () => {
    expect(companyProfileInputSchema.safeParse({ ...emptyCompanyProfile, name: "Example", companyId: "another-company" }).success).toBe(false);
  });
});

describe("my profile settings", () => {
  it("keeps contact email separate from the sign-in identity", () => {
    const result = myProfileSchema.parse({ ...emptyMyProfile, displayName: "Sales User", contactEmail: "contact@example.com" });
    expect(result.contactEmail).toBe("contact@example.com");
    expect(result).not.toHaveProperty("authenticationEmail");
  });

  it("requires a display name and allows a unit with the street address", () => {
    expect(myProfileSchema.safeParse({ ...emptyMyProfile, displayName: "" }).success).toBe(false);
    expect(myProfileSchema.parse({ ...emptyMyProfile, displayName: "Sales User", streetAddress: "100 Main St", addressUnit: "Suite 4" }).addressUnit).toBe("Suite 4");
  });
});
