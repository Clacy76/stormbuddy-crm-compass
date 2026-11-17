export const INVOICE_LOGO_MAX_BYTES = 2 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Browser-side validation only; the private bucket also enforces its 2 MB limit and tenant RLS. */
export function invoiceLogoFileError(file: { type: string; size: number }): string | null {
  if (!TYPES[file.type]) return "Choose a PNG, JPEG, or WebP image.";
  if (file.size <= 0) return "That image file is empty.";
  if (file.size > INVOICE_LOGO_MAX_BYTES) return "The logo must be 2 MB or smaller.";
  return null;
}

export function invoiceLogoPath(companyId: string, type: string, stamp: number) {
  const extension = TYPES[type];
  if (!extension) throw new Error("Unsupported invoice logo type");
  return `${companyId}/invoice-logo-${stamp}.${extension}`;
}
