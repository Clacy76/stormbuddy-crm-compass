// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { prospectRecord, type Prospect } from "@/lib/sales-prospects";

// Synthetic prospects only.
const rows: Prospect[] = [
  { ...prospectRecord({ company: "Fixture Roofing Co", contactName: "Pat Example", email: "pat@fixture-roofing.example", city: "Testville", state: "TX", category: "Roofing contractor", source: "Apollo", stage: "Follow-up" }, { id: "P-1", rep: "Rep One", today: "2026-12-22" }), emailStatus: "bounced" },
  prospectRecord({ company: "Mock Supply House", category: "Supplier / distributor", stage: "Demo" }, { id: "P-2", rep: "Rep Two", today: "2026-12-21" }),
];
const saveRecord = vi.fn(async () => true);
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: ReactNode }) => <a href="#x">{children}</a>, useNavigate: () => vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/screenshot-lead.functions", () => ({ addPersonalLeadReminder: vi.fn() }));
vi.mock("@/lib/sales-places.functions", () => ({ searchBusinessPlaces: vi.fn() }));
vi.mock("@/components/app/LeadCsvImport", () => ({ LeadCsvImport: () => null }));
vi.mock("@/components/app/CrmContext", () => ({ useCrm: () => ({ leads: rows, setLeads: vi.fn(), meta: {}, assign: vi.fn(), saveRecord, adoptLead: vi.fn(), deleteLead: vi.fn(), loaded: true }) }));
vi.mock("@/lib/company", () => ({ useCompany: () => ({ displayName: "Rep One", active: { companyId: "00000000-0000-4000-8000-000000000000", kind: "internal_sales" } }) }));
vi.mock("@/lib/dash-role", () => ({ usePerms: () => () => "company" }));
vi.mock("@/lib/members", () => ({ useMembers: () => ({ members: [] }) }));
vi.mock("@/integrations/supabase/client", () => { const q: Record<string, unknown> = {}; for (const k of ["select", "eq"]) q[k] = () => q; q["order"] = async () => ({ data: [] }); return { supabase: { from: () => q } }; });

import { ProspectDetail, ProspectList } from "./SalesProspects";

describe("internal sales prospect screens", () => {
  afterEach(cleanup);
  it("lists companies with sales stages and no roofing lead controls", () => {
    render(<ProspectList />);
    expect(screen.getByRole("heading", { name: "Business Prospects" })).toBeTruthy();
    expect(screen.getByText("Fixture Roofing Co")).toBeTruthy();
    expect(screen.getByText("Follow-up")).toBeTruthy();
    expect(screen.getByText("Demo")).toBeTruthy();
    expect(screen.getByText("Bounced")).toBeTruthy();
    for (const roofing of ["Inspection", "Proposal", "Est. value", "Property type", "Import CSV", "Add lead"]) expect(screen.queryByText(roofing)).toBeNull();
    for (const roofing of ["Map review", "From Screenshot"]) expect(screen.queryByText(roofing, { exact: false })).toBeNull();
    expect(saveRecord).not.toHaveBeenCalled();
  });
  it("shows a bounced prospect without an Email action or any homeowner, roof or monitoring tools", () => {
    render(<ProspectDetail leadId="P-1" />);
    expect(screen.getByRole("heading", { name: "Fixture Roofing Co" })).toBeTruthy();
    expect(screen.getByText("Bounced — do not email")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Email" })).toBeNull();
    for (const roofing of ["HarborShield", "Roof measurement", "Insurance", "Invite to", "Measure", "Proposal", "Inspection"]) expect(screen.queryByText(roofing, { exact: false })).toBeNull();
    expect(screen.getByText("Follow-up", { selector: "h2" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Notes & activity" })).toBeTruthy();
  });
});
