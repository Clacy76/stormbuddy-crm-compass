import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PlanBuilderLink } from "./PlanBuilderAccess";

describe("Plan Builder Coming Soon cover", () => {
  it("is disabled for platform Super Admin", () => {
    const html = renderToStaticMarkup(<PlanBuilderLink isSuperAdmin leadId="l1" />);
    expect(html).toContain("disabled");
    expect(html).toContain("Coming Soon");
    expect(html).not.toContain("href");
  });
  it("is disabled for standard users", () => {
    const html = renderToStaticMarkup(<PlanBuilderLink isSuperAdmin={false} />);
    expect(html).toContain("disabled");
    expect(html).not.toContain("href");
  });
});
