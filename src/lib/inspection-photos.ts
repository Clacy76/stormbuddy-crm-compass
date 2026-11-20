export const INSPECTION_PHOTO_MAX_BYTES = 15 * 1024 * 1024;
export const INSPECTION_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export interface InspectionAttachment {
  id: string;
  path: string;
  name: string;
  type: "image/jpeg";
  size: number;
  createdAt: string;
}

export function validateInspectionPhoto(file: Pick<File, "type" | "size">): string | null {
  if (!INSPECTION_PHOTO_TYPES.includes(file.type as (typeof INSPECTION_PHOTO_TYPES)[number])) {
    return "Choose a PNG, JPEG, or WebP photo.";
  }
  if (file.size <= 0) return "This photo is empty.";
  if (file.size > INSPECTION_PHOTO_MAX_BYTES) return "Photos must be 15 MB or smaller.";
  return null;
}

/** Storage authorization derives the company and exact inspection from this path. */
export function inspectionPhotoPath(companyId: string, inspectionId: string, photoId: string): string {
  if (!/^[a-f0-9-]{36}$/i.test(companyId)) throw new Error("A valid company is required.");
  if (!/^[\w-]+$/.test(inspectionId)) throw new Error("This inspection ID cannot be used for photo storage.");
  if (!/^[\w-]+$/.test(photoId)) throw new Error("A valid photo ID is required.");
  return `${companyId}/inspections/${inspectionId}/${photoId}.jpg`;
}

export function inspectionPhotoCount(report: { photos?: string[]; attachments?: InspectionAttachment[] }): number {
  return (report.photos?.length ?? 0) + (report.attachments?.length ?? 0);
}
