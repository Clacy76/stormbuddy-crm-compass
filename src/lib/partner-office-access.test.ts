import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const verify = vi.hoisted(() => vi.fn());
vi.mock("@/lib/platform-admin.functions", () => ({ verifyPartnerOfficeAccess: verify }));
vi.mock("@/components/app/PartnerOffice", () => ({ PartnerOffice: () => null }));

import { Route } from "@/routes/_authenticated/partner-office";

const open = async () => { await (Route.options.beforeLoad as unknown as () => Promise<void>)(); };

describe("partner office access", () => {
  beforeEach(() => { verify.mockReset(); });

  it("opens only after the server confirms the super admin, and asks again every time", async () => {
    verify.mockResolvedValue({ allowed: true });
    await open(); await open();
    expect(verify).toHaveBeenCalledTimes(2);
    verify.mockRejectedValue(new Error("Platform Super Admin access required"));
    await expect(open()).rejects.toThrow("Super Admin");
  });

  it("has no address, email, query or browser-storage exemption", () => {
    const src = readFileSync("src/routes/_authenticated/partner-office.tsx", "utf8");
    expect(src).not.toMatch(/hostname|window\.|email|localStorage|sessionStorage|canManagePlatform/);
    const server = readFileSync("src/lib/platform-admin.functions.ts", "utf8");
    expect(server).toMatch(/verifyPartnerOfficeAccess = createServerFn\(\{method:'GET'\}\)\.middleware\(\[requireSupabaseAuth\]\)\.handler\(async \(\{context\}\) => \{\s*await requirePlatformSuperAdmin\(context\);/);
  });
});
