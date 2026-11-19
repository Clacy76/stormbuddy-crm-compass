import { describe, expect, it } from "vitest";
import { canSeePage, defaultScope, permsFor } from "./permissions";

describe("role permission templates", () => {
  it("commercial roofing follows job access", () => {
    expect(canSeePage("/dashboard/commercial", permsFor("owner", []))).toBe(true);
    expect(canSeePage("/dashboard/commercial/abc", permsFor("owner", []))).toBe(true);
  });
  it("measurement lead selection follows existing lead access", () => {
    expect(canSeePage("/dashboard/measurements", permsFor("crew", []))).toBe(false);
    expect(canSeePage("/dashboard/measurements", permsFor("sales", []))).toBe(true);
  });
  it("estimates use proposal permissions, not lead-only or crew access", () => {
    expect(canSeePage("/dashboard/estimates", permsFor("sales", []))).toBe(true);
    expect(canSeePage("/dashboard/estimates", permsFor("crew", []))).toBe(false);
  });
  it("sales reps only see their own leads and their own pay", () => {
    expect(defaultScope("sales", "leads", "view")).toBe("own");
    expect(defaultScope("sales", "commissions", "view")).toBe("own");
  });
  it("sales reps cannot see company accounting or payroll", () => {
    expect(defaultScope("sales", "accounting", "view")).toBe("none");
    expect(defaultScope("sales", "payroll", "view")).toBe("none");
  });
  it("office managers need separate permission for payroll and commissions", () => {
    expect(defaultScope("office", "accounting", "view")).toBe("company");
    expect(defaultScope("office", "payroll", "view")).toBe("none");
    expect(defaultScope("office", "commissions", "view")).toBe("none");
  });
  it("company administrators manage users but not finances", () => {
    expect(defaultScope("admin", "admin", "manage")).toBe("company");
    expect(defaultScope("admin", "accounting", "view")).toBe("none");
    expect(defaultScope("admin", "commissions", "view")).toBe("none");
  });
  it("crews only see assigned jobs", () => {
    expect(defaultScope("crew", "jobs", "view")).toBe("assigned");
    expect(defaultScope("crew", "leads", "view")).toBe("none");
  });
  it("sales managers see their team's records", () => {
    expect(defaultScope("sales_manager", "leads", "view")).toBe("team");
    expect(defaultScope("sales_manager", "payroll", "view")).toBe("none");
  });
  it("owner overrides change a role's access; owners always keep everything", () => {
    const p = permsFor("office", [{ role: "office", area: "payroll", action: "view", scope: "company" }]);
    expect(p("payroll")).toBe("company");
    expect(permsFor("owner", [{ role: "owner", area: "leads", action: "view", scope: "none" }])("leads")).toBe("company");
  });
  it.each(["sales", "sales_manager", "pm", "office", "admin", "crew"] as const)("%s cannot manage crews or vendors, even with a forged override", (role) => {
    const actions = ["create", "edit", "delete", "approve", "manage"] as const;
    const overrides = actions.map((action) => ({ role, area: "vendors", action, scope: "company" }));
    const p = permsFor(role, overrides);
    for (const action of actions) {
      expect(defaultScope(role, "vendors", action)).toBe("none");
      expect(p("vendors", action)).toBe("none");
    }
    expect(canSeePage("/dashboard/crews", p)).toBe(false);
    expect(canSeePage("/dashboard/vendors", p)).toBe(false);
    expect(canSeePage("/dashboard/trade-connect", p)).toBe(false);
  });
  it("sales and non-owner managers retain only approved-vendor workflow read scope", () => {
    for (const role of ["sales", "sales_manager", "pm", "office"] as const) expect(defaultScope(role, "vendors", "view")).toBe("company");
    expect(defaultScope("admin", "vendors", "view")).toBe("none");
    expect(defaultScope("crew", "vendors", "view")).toBe("none");
  });
  it("only owners can open crew and vendor management destinations", () => {
    const p = permsFor("owner", []);
    expect(canSeePage("/dashboard/crews", p)).toBe(true);
    expect(canSeePage("/dashboard/vendors", p)).toBe(true);
    expect(canSeePage("/dashboard/trade-connect", p)).toBe(true);
  });
  it("menus hide pages without access", () => {
    const crew = permsFor("crew", []);
    expect(canSeePage("/dashboard/leads", crew)).toBe(false);
    expect(canSeePage("/dashboard/jobs", crew)).toBe(true);
    expect(canSeePage("/dashboard/accounting", permsFor("sales", []))).toBe(true);
    expect(canSeePage("/dashboard/accounting", crew)).toBe(false);
  });
});
