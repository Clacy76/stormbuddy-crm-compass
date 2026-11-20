import { describe, expect, it } from "vitest";
import { INVOICE_LOGO_MAX_BYTES, invoiceLogoBytesMatchType, invoiceLogoFileError, invoiceLogoPath } from "./invoice-branding";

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
  it("checks image signatures instead of trusting the filename or MIME type", () => {
    expect(invoiceLogoBytesMatchType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png")).toBe(true);
    expect(invoiceLogoBytesMatchType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toBe(true);
    expect(invoiceLogoBytesMatchType(new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]), "image/webp")).toBe(true);
    expect(invoiceLogoBytesMatchType(new Uint8Array([0x3c, 0x73, 0x76, 0x67]), "image/png")).toBe(false);
  });
});
