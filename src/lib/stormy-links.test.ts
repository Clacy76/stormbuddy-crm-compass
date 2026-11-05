import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { isTrustedStormyLink, STORMY_MANUAL_FILES } from "./stormy-links";
import { trainingFor } from "./stormy-insights";

const origin = "https://newlook.stormbuddy.co";

describe("Stormy link destinations", () => {
  it.each(STORMY_MANUAL_FILES)("opens the existing %s without external review", (file) => {
    expect(existsSync(`public/docs/${file}`)).toBe(true);
    expect(isTrustedStormyLink(`/docs/${file}`, origin)).toBe(true);
  });
  it.each(["/dashboard", "/dashboard/academy", "/dashboard/guides", "/dashboard/leads/L-1040?measurements=true"])("trusts local CRM destination %s", (path) => {
    expect(isTrustedStormyLink(path, origin)).toBe(true);
  });
  it.each(["https://example.com/dashboard", "https://newlook.stormbuddy.co.evil.test/docs/StormBuddy_Owner_Manual.pdf", "//evil.test/dashboard", "javascript:alert(1)", "data:text/html,test", "/docs/missing.pdf", "/dashboard-other", "/api/chat"])("retains review for %s", (path) => {
    expect(isTrustedStormyLink(path, origin)).toBe(false);
  });
  it("uses a verified Owner Manual destination in training guidance", () => {
    expect(trainingFor("owner").lessons.find((l) => l.title === "Owner Manual")?.link).toBe("/docs/StormBuddy_Owner_Manual.pdf");
  });
  it.each(["owner", "sales", "sales_manager", "office", "pm", "admin"] as const)("checks every training destination for %s", (role) => {
    for (const lesson of trainingFor(role).lessons) expect(isTrustedStormyLink(lesson.link, origin)).toBe(true);
  });
});