import { describe, expect, it } from "vitest";
import { INVOICE_LOGO_MAX_BYTES, invoiceLogoFileError, invoiceLogoPath } from "./invoice-branding";

describe("invoice logo rules", () => {
  it("accepts a supported image within 2 MB", () => {
    expect(invoiceLogoFileError({ type: "image/png", size: INVOICE_LOGO_MAX_BYTES })).toBeNull();
  });
  it("rejects unsupported or oversized files", () => {
    expect(invoiceLogoFileError({ type: "image/svg+xml", size: 1000 })).toContain("PNG, JPEG, or WebP");
    expect(invoiceLogoFileError({ type: "image/jpeg", size: INVOICE_LOGO_MAX_BYTES + 1 })).toContain("2 MB or smaller");
  });
  it("keeps each logo inside its company folder", () => {
    expect(invoiceLogoPath("company-123", "image/webp", 42)).toBe("company-123/invoice-logo-42.webp");
  });
});
