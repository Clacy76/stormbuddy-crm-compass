import { describe, expect, it } from "vitest";
import { allNavigationItems } from "./dashboard-navigation";
import { FEATURE_CATALOG } from "./feature-catalog";

describe("current feature inventory", () => {
  it("has a unique name within each area and a destination for every entry", () => {
    const keys = FEATURE_CATALOG.map((feature) => `${feature.category}:${feature.name}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(FEATURE_CATALOG.every((feature) => feature.to?.startsWith("/"))).toBe(true);
  });

  it("covers every canonical CRM navigation destination", () => {
    const destinations = new Set(FEATURE_CATALOG.map((feature) => feature.to));
    const missing = allNavigationItems.map((item) => item.to).filter((to) => !destinations.has(to));
    expect(missing).toEqual([]);
  });
});
