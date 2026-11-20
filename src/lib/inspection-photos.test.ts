import { describe, expect, it } from "vitest";
import {
  INSPECTION_PHOTO_MAX_BYTES,
  inspectionPhotoCount,
  inspectionPhotoPath,
  validateInspectionPhoto,
} from "./inspection-photos";

describe("inspection photo validation", () => {
  it.each(["image/jpeg", "image/png", "image/webp"])("accepts %s within the storage limit", (type) => {
    expect(validateInspectionPhoto({ type, size: INSPECTION_PHOTO_MAX_BYTES })).toBeNull();
  });

  it("rejects an unsupported image type", () => {
    expect(validateInspectionPhoto({ type: "image/gif", size: 1000 })).not.toBeNull();
  });

  it("rejects files above 15 MB and empty files", () => {
    expect(validateInspectionPhoto({ type: "image/jpeg", size: INSPECTION_PHOTO_MAX_BYTES + 1 })).not.toBeNull();
    expect(validateInspectionPhoto({ type: "image/jpeg", size: 0 })).not.toBeNull();
  });
});

describe("inspection photo identity", () => {
  it("binds the path to the exact company and inspection", () => {
    expect(inspectionPhotoPath("123e4567-e89b-42d3-a456-426614174000", "HR-1727", "photo-1"))
      .toBe("123e4567-e89b-42d3-a456-426614174000/inspections/HR-1727/photo-1.jpg");
  });

  it("rejects inspection IDs that would escape their storage folder", () => {
    expect(() => inspectionPhotoPath("123e4567-e89b-42d3-a456-426614174000", "../other", "photo-1")).toThrow();
  });

  it("counts legacy embedded photos and stored attachments together", () => {
    expect(inspectionPhotoCount({ photos: ["legacy"], attachments: [{ id: "a", path: "p", name: "n", type: "image/jpeg", size: 1, createdAt: "now" }] })).toBe(2);
    expect(inspectionPhotoCount({})).toBe(0);
  });
});
