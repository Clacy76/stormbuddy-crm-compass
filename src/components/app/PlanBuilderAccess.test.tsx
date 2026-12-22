import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

describe("Plan Builder is live", () => {
  it("offers an active Open Plan Builder link carrying the lead, with no Coming Soon cover", () => {
    const source = read("src/components/app/PlanBuilderAccess.tsx");
    expect(source).toContain('to="/dashboard/plan-builder"');
    expect(source).toContain("{ lead: leadId }");
    expect(source).not.toMatch(/Coming Soon|disabled/);
  });
  it("no dashboard tile, sidebar, search, guide or page gate still covers it", () => {
    for (const path of ["src/routes/_authenticated/dashboard.index.tsx", "src/routes/_authenticated/dashboard.tsx", "src/routes/_authenticated/dashboard.plan-builder.tsx", "src/components/app/FeatureInventory.tsx"]) {
      const source = read(path);
      expect(source).not.toMatch(/Plan Builder — Coming Soon|PlanBuilderComingSoon|comingSoonPaths=|comingSoon=\{/);
    }
    expect(read("src/routes/_authenticated/dashboard.plan-builder.tsx")).not.toContain("isSuperAdmin");
  });
});
