import { describe, expect, it } from "vitest";
import { IntentSchema } from "./stormy-floorplan.functions";

describe("Stormy multi-story intent schema", () => {
  it("accepts explicit second-floor edits", () => {
    const result = IntentSchema.safeParse({ kind: "edit", floor: 2, ops: [{ op: "resize_room", room: "pantry", factor: 1.3 }], unsupported: [], reply: "Make the second-floor pantry bigger." });
    expect(result.success).toBe(true);
  });
  it("accepts arbitrary-story typical-floor duplication", () => {
    const result = IntentSchema.safeParse({ kind: "floor", action: "add", floor: 8, duplicate: true, unsupported: [], reply: "Repeat the typical floor on story 8." });
    expect(result.success).toBe(true);
  });
  it("rejects out-of-range or destructive floor operations", () => {
    expect(IntentSchema.safeParse({ kind: "floor", action: "replace", floor: 2, duplicate: false, unsupported: [], reply: "Replace." }).success).toBe(false);
    expect(IntentSchema.safeParse({ kind: "floor", action: "add", floor: 101, duplicate: false, unsupported: [], reply: "Add." }).success).toBe(false);
  });
});
