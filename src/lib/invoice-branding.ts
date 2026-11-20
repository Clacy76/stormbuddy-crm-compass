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

/** Rejects renamed or mislabeled files before they enter private company storage. */
export function invoiceLogoBytesMatchType(bytes: Uint8Array, type: string): boolean {
  if (type === "image/png") {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return signature.every((byte, index) => bytes[index] === byte);
  }
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/webp") {
    return bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
      && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  }
  return false;
}
