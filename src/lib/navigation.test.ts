import { describe, expect, it } from "vitest";
import { currentNavigationEntry, isNavigationPathActive, pinnedNavigationFirst, recentNavigationFirst } from "./navigation";
import { allNavigationItems, dashboardNavigationFor } from "./dashboard-navigation";
import { permsFor } from "./permissions";
import { shellText } from "./shell-i18n";

describe("shared CRM navigation", () => {
  it("keeps Command Center exact and activates parent items on detail routes", () => {
    expect(isNavigationPathActive("/dashboard", "/dashboard")).toBe(true);
    expect(isNavigationPathActive("/dashboard/leads", "/dashboard")).toBe(false);
    expect(isNavigationPathActive("/dashboard/leads/lead-123", "/dashboard/leads")).toBe(true);
    expect(isNavigationPathActive("/dashboard/leads-other", "/dashboard/leads")).toBe(false);
  });
  it("finds the current parent entry", () => {
    expect(currentNavigationEntry([{ to: "/dashboard" }, { to: "/dashboard/leads" }], "/dashboard/leads/lead-123")?.to).toBe("/dashboard/leads");
  });
  it("keeps all 48 navigation capabilities exactly once, including separate estimates, plans and account access", () => {
    const paths = allNavigationItems.map((item) => item.to);
    expect(paths).toHaveLength(48);
    expect(new Set(paths).size).toBe(48);
    expect(paths).toContain("/dashboard/login-access");
    expect(paths).toContain("/dashboard/estimates");
    expect(paths).toContain("/dashboard/plan-builder");
    expect(paths).toEqual(expect.arrayContaining(["/dashboard", "/dashboard/calendar", "/dashboard/storm", "/dashboard/measurements", "/dashboard/team", "/dashboard/email", "/dashboard/marketing", "/dashboard/academy", "/dashboard/integrations", "/dashboard/admin"]));
  });
  it("uses five canonical groups and preserves owner routes and role gates", () => {
    const owner = dashboardNavigationFor("owner", permsFor("owner", []));
    expect(owner.groups.map((group) => group.label)).toEqual(["Sales", "Field", "Operations", "Communications", "Business"]);
    expect(owner.direct.map((item) => item.label)).toEqual(["Command Center", "Calendar"]);
    expect(owner.all).toHaveLength(48);
    expect(owner.settings.items.map((item) => item.to)).toEqual(["/dashboard/login-access", "/dashboard/integrations", "/dashboard/audit", "/dashboard/access", "/dashboard/admin"]);
    const sales = dashboardNavigationFor("sales", permsFor("sales", []));
    expect(sales.settings.items.map((item) => item.to)).toEqual(["/dashboard/login-access", "/dashboard/admin"]);
    expect(sales.all.some((item) => item.to === "/dashboard/admin")).toBe(true);
    expect(sales.all.some((item) => item.to === "/dashboard/audit")).toBe(false);
    expect(sales.all.some((item) => item.to === "/dashboard/integrations")).toBe(false);
    expect(sales.all.some((item) => item.to === "/dashboard/team")).toBe(false);
    expect(sales.all.some((item) => item.label === "My Pay")).toBe(true);
    expect(sales.all.some((item) => ["/dashboard/crews", "/dashboard/vendors", "/dashboard/trade-connect"].includes(item.to))).toBe(false);
    for (const role of ["sales_manager", "pm", "office", "admin"] as const) {
      const navigation = dashboardNavigationFor(role, permsFor(role, []));
      expect(navigation.all.some((item) => ["/dashboard/crews", "/dashboard/vendors", "/dashboard/trade-connect"].includes(item.to))).toBe(false);
      expect(navigation.all.some((item) => item.to === "/dashboard/access")).toBe(false);
    }
    expect(sales.all.some((item) => item.to === "/dashboard/access")).toBe(false);
    expect(owner.all.some((item) => item.to === "/dashboard/crews")).toBe(true);
    expect(owner.all.some((item) => item.to === "/dashboard/vendors")).toBe(true);
    expect(owner.all.some((item) => item.to === "/dashboard/trade-connect")).toBe(true);
  });
  it("moves pins within their group without duplicating entries", () => {
    const items = [{ to: "/dashboard/leads" }, { to: "/dashboard/proposals" }, { to: "/dashboard/campaigns" }];
    const ordered = pinnedNavigationFirst(items, ["/dashboard/campaigns"]);
    expect(ordered.map((item) => item.to)).toEqual(["/dashboard/campaigns", "/dashboard/leads", "/dashboard/proposals"]);
    expect(new Set(ordered.map((item) => item.to)).size).toBe(3);
  });
  it("offers recent pages only once in empty search", () => {
    const items = [{ to: "/dashboard" }, { to: "/dashboard/leads" }, { to: "/dashboard/jobs" }];
    expect(recentNavigationFirst(items, ["/dashboard/jobs", "/dashboard/jobs", "/missing"]).map((item) => item.to)).toEqual(["/dashboard/jobs", "/dashboard", "/dashboard/leads"]);
  });
  it("localizes long shell labels and preserves brand names", () => {
    expect(shellText("es", "Storm Intelligence & Canvassing")).toBe("Inteligencia de tormentas y prospección");
    expect(shellText("es", "Jobs & Operations")).toBe("Trabajos y operaciones");
    expect(shellText("es", "Buddy Build")).toBe("Buddy Build");
    expect(shellText("en", "Command Center")).toBe("Command Center");
  });
});
