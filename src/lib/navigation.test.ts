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
  it("localizes long shell labels and preserves brand names", () => {
    expect(shellText("es", "Storm Intelligence & Canvassing")).toBe("Inteligencia de tormentas y prospección");
    expect(shellText("es", "Jobs & Operations")).toBe("Trabajos y operaciones");
    expect(shellText("es", "Buddy Build")).toBe("Buddy Build");
    expect(shellText("en", "Command Center")).toBe("Command Center");
  });
});
