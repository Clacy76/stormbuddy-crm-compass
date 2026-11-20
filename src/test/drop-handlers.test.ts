import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * A drop target must claim the drop with preventDefault(). Otherwise the browser runs its
 * own default action on the dragged payload — in Firefox a "text/plain" job id is opened as
 * a web address or search, so the page leaves the CRM right after the move is made.
 * This guards every drag surface in the app so a reformat cannot silently drop the call again.
 */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DRAG_SURFACES = [
  "src/routes/_authenticated/dashboard.jobs.tsx",
  "src/routes/_authenticated/dashboard.index.tsx",
  "src/components/app/WidgetArrange.tsx",
  "src/components/app/LeadCsvImport.tsx",
];

/** Matches an inline arrow drop handler and captures its body: onDrop={(e) => { ... }} */
const INLINE_DROP_HANDLER = /onDrop=\{(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{([^}]*)\}/g;

describe("Drag-and-drop drop handlers", () => {
  for (const file of DRAG_SURFACES) {
    it(`${file} claims every drop instead of letting the browser act on it`, () => {
      const source = readFileSync(path.join(ROOT, file), "utf8");
      const handlerCount = (source.match(/onDrop=/g) ?? []).length;
      expect(handlerCount, `${file} should still have its drop handlers`).toBeGreaterThan(0);

      const bodies = [...source.matchAll(INLINE_DROP_HANDLER)].map((m) => m[1]);
      // A handler written another way (named function, ternary, etc.) is not covered here.
      expect(bodies.length, `${file} has a drop handler this test cannot read`).toBe(handlerCount);

      for (const body of bodies) {
        expect(body, `${file} has a drop handler that never calls preventDefault()`).toContain(
          "preventDefault()",
        );
      }
    });
  }
});
