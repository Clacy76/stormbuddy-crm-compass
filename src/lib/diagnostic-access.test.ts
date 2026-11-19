import { describe, expect, it, vi } from "vitest";
import { companyScoped, platformRead, publicDiagnosticScope, requireDiagnosticScope, userScoped } from "./diagnostic-access";

const OWNER = "11111111-1111-4111-8111-111111111111";
const COMPANY_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const COMPANY_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function authMock(superAdmin: boolean, companies: string[], membershipError = false) {
  const eqUser = vi.fn();
  const eqOwner = vi.fn().mockResolvedValue({ data: membershipError ? null : companies.map((company_id) => ({ company_id })), error: membershipError ? new Error("denied") : null });
  eqUser.mockReturnValue({ eq: eqOwner });
  return {
    supabase: {
      rpc: vi.fn().mockResolvedValue({ data: superAdmin }),
      from: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ eq: eqUser }) }),
    },
    userId: OWNER,
    eqUser,
    eqOwner,
  };
}

describe("diagnostic authorization", () => {
  it("keeps the global inventory only for a platform super-admin", async () => {
    const mock = authMock(true, []);
    await expect(requireDiagnosticScope(mock)).resolves.toEqual({ global: true, companyIds: [] });
    expect(publicDiagnosticScope({ global: true, companyIds: [] })).toEqual({ kind: "platform", companyIds: [] });
  });

  it("authorizes a company owner only for every company they actually own", async () => {
    const mock = authMock(false, [COMPANY_A, COMPANY_A, COMPANY_B]);
    await expect(requireDiagnosticScope(mock)).resolves.toEqual({ global: false, companyIds: [COMPANY_A, COMPANY_B] });
    expect(mock.eqUser).toHaveBeenCalledWith("user_id", OWNER);
    expect(mock.eqOwner).toHaveBeenCalledWith("role", "owner");
  });

  it.each([{ name: "non-owner member", error: false }, { name: "outsider", error: false }, { name: "unverifiable membership", error: true }])("denies $name", async ({ error }) => {
    const mock = authMock(false, [], error);
    await expect(requireDiagnosticScope(mock)).rejects.toThrow(error ? "Could not verify" : "limited to platform super-admins and company owners");
  });

  it("adds company and team-member filters to owner queries but not global queries", () => {
    const query = { in: vi.fn() };
    query.in.mockImplementation(() => query);
    companyScoped(query, { global: false, companyIds: [COMPANY_A] });
    expect(query.in).toHaveBeenLastCalledWith("company_id", [COMPANY_A]);
    userScoped(query, { global: false, companyIds: [COMPANY_A] }, [OWNER]);
    expect(query.in).toHaveBeenLastCalledWith("user_id", [OWNER]);
    companyScoped(query, { global: true, companyIds: [] });
    userScoped(query, { global: true, companyIds: [] }, []);
    expect(query.in).toHaveBeenCalledTimes(2);
  });

  it("never runs platform-private reads for company owners", () => {
    const read = vi.fn().mockReturnValue({ data: [{ private: true }], error: null });
    expect(platformRead({ global: false, companyIds: [COMPANY_A] }, read)).toEqual({ data: [], error: null });
    expect(read).not.toHaveBeenCalled();
    expect(platformRead({ global: true, companyIds: [] }, read)).toEqual({ data: [{ private: true }], error: null });
    expect(read).toHaveBeenCalledOnce();
  });
});
