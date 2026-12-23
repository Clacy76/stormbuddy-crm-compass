// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  getMailStatus: vi.fn(),
  getCompanyMail: vi.fn(),
  sendCompanyLeadMail: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: ReactNode }) => <a>{children}</a> }));
vi.mock("@/lib/mail.functions", () => ({
  getMailStatus: mocks.getMailStatus,
  checkMailConnection: vi.fn(), completeMailConnect: vi.fn(), deleteSavedMailboxData: vi.fn(), disconnectMail: vi.fn(),
  saveMailSignature: vi.fn(), sendMail: vi.fn(), setMailSharing: vi.fn(), startMailConnect: vi.fn(), syncMail: vi.fn(),
}));
vi.mock("@/lib/company-mail.functions", () => ({ getCompanyMail: mocks.getCompanyMail, sendCompanyLeadMail: mocks.sendCompanyLeadMail }));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const key of ["select", "eq", "order"]) q[key] = () => q;
  q["limit"] = async () => ({ data: [] });
  return { supabase: { from: () => q } };
});
vi.mock("./ProposalEmailComposer", () => ({ ProposalEmailComposer: () => null }));

import { LeadEmail } from "./PersonalMail";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("general lead email sender", () => {
  it("selects the ready company email ahead of a connected personal mailbox without sending", async () => {
    mocks.getMailStatus.mockResolvedValue({
      providers: [{ connector: "google_mail", configured: true, connected: true, email: "person@example.com", reconnectRequired: false, sendOnlyReconnect: false, signature: "" }],
    });
    mocks.getCompanyMail.mockResolvedValue({
      ready: true, reason: null, account: { fromEmail: "office@example.com", provider: "microsoft_outlook" },
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><LeadEmail companyId="company-a" leadId="lead-a" userId="user-a" /></QueryClientProvider>);

    const from = await screen.findByLabelText("From");
    await waitFor(() => expect(from).toHaveValue("company"));
    expect(from).toHaveDisplayValue("Company email · office@example.com");
    expect(screen.getByText("Sending from the company address. Replies go to office@example.com.")).toBeTruthy();
    expect(mocks.sendCompanyLeadMail).not.toHaveBeenCalled();
    queryClient.clear();
  });
});
