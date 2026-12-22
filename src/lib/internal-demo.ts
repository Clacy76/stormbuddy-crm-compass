export const INTERNAL_DEMO_COMPANY_ID = "2fd64296-23c1-480c-949f-3212decc7955";

export const INTERNAL_DEMO_PARTNERS = [
  { person: "Curtis", userId: "265306ef-1325-4667-aeab-bb44dcadaae1", email: "mrlacystoyotas@gmail.com" },
  { person: "Will", userId: "d72b21c5-2cae-4d5a-95c9-5dc0d8599c2b", email: "whoward@tothpros.com" },
  { person: "Arturo", userId: "46eb14b6-f034-465e-b523-94b4895b7cb7", email: "arturo@stormbuddy.co" },
] as const;

export interface InternalToolGrant {
  user_id: string;
  kind: string;
  scope: readonly string[] | null;
  revoked_at: string | null;
}

/** Per-person internal UI/tool permission. It never represents Stripe payment or an external-provider connection. */
export function internalToolAccess(grants: readonly InternalToolGrant[], userId: string, tool: string): boolean {
  return grants.some((g) => g.user_id === userId && g.kind === "owner_internal" && !g.revoked_at
    && ((g.scope ?? []).includes("all_tools") || (g.scope ?? []).includes(tool)));
}

/** An explicit saved selection wins (including the internal sales workspace once someone has opened it). Otherwise the three named partners land on their authorized internal demo company. */
export function preferredCompanyId(
  userId: string,
  companies: readonly { companyId: string; kind?: string }[],
  savedId: string | null,
): string | null {
  if (savedId && companies.some((c) => c.companyId === savedId)) return savedId;
  if (INTERNAL_DEMO_PARTNERS.some((p) => p.userId === userId) && companies.some((c) => c.companyId === INTERNAL_DEMO_COMPANY_ID)) return INTERNAL_DEMO_COMPANY_ID;
  // The internal sales workspace is opened on purpose from its entrance, never chosen by default.
  return (companies.find((c) => c.kind !== "internal_sales") ?? companies[0])?.companyId ?? null;
}

export interface DemoReadinessInput {
  measurementProvider: boolean;
  savedMeasurements: number;
  aiConfigured: boolean;
  appEmailConfigured: boolean;
  personalMailConnected: boolean;
  supplierConnections: number;
  quickBooksConnected: boolean;
  meetingConnections: number;
  twilioConfigured: boolean;
  phoneAgents: number;
  phoneNumbers: number;
  harborShieldBindings: number;
  liveStripeKey: boolean;
}

export interface DemoToolReadiness {
  tool: string;
  permitted: true;
  connected: string;
  tested: string;
  note?: string;
}

/** Inventory for an authorized internal demo. Connection/test evidence stays separate from permission. */
export function demoReadiness(x: DemoReadinessInput): DemoToolReadiness[] {
  const notTested = "Not retested in this readiness check";
  const builtIn = "Built in; no external connection required";
  return [
    { tool: "Measurements & estimates", permitted: true, connected: x.measurementProvider ? "Provider configured; licensing/rights remain separate" : "Measurement provider not configured", tested: x.savedMeasurements > 0 ? `${x.savedMeasurements} saved measurement report${x.savedMeasurements === 1 ? "" : "s"}; provider not called again` : "No saved provider measurement evidence" },
    { tool: "Proposals & e-sign", permitted: true, connected: builtIn, tested: notTested, note: x.appEmailConfigured ? "App email configuration present; delivery not tested" : "Share links manually; app email not configured" },
    { tool: "Accounting, invoices & logo branding", permitted: true, connected: builtIn, tested: notTested, note: x.quickBooksConnected ? "QuickBooks connection present; sync not tested" : "QuickBooks not connected; internal books remain available" },
    { tool: "Materials & purchasing", permitted: true, connected: x.supplierConnections > 0 ? `${x.supplierConnections} supplier connection${x.supplierConnections === 1 ? "" : "s"}` : "QXO / ABC / SRS not connected", tested: notTested, note: "Drafts only unless a connected provider accepts an order; no order is sent by this grant" },
    { tool: "Crews & production", permitted: true, connected: builtIn, tested: notTested, note: "Crew invitations and external notifications are not sent by this grant" },
    { tool: "Storm Center, canvassing & Where to Knock", permitted: true, connected: "Weather sources configured by the platform", tested: notTested },
    { tool: "Daily Team Plan & scorecards", permitted: true, connected: builtIn, tested: notTested },
    { tool: "Stormy AI assistant", permitted: true, connected: x.aiConfigured ? "AI gateway configured" : "AI gateway not configured", tested: notTested, note: "Write actions still require the in-chat confirmation" },
    { tool: "Stormy Marketing", permitted: true, connected: x.aiConfigured ? "Internal AI drafts available; social accounts not connected" : "AI gateway and social accounts not connected", tested: notTested, note: "Manual review/export only; no automatic publishing" },
    { tool: "First on the Door", permitted: true, connected: x.harborShieldBindings > 0 ? `${x.harborShieldBindings} HarborShield binding${x.harborShieldBindings === 1 ? "" : "s"}; outbound delivery disabled` : "HarborShield not connected; outbound delivery disabled", tested: notTested },
    { tool: "Inbound Receptionist & Jackie Outbound", permitted: true, connected: x.twilioConfigured ? `Twilio configured · ${x.phoneAgents} agents · ${x.phoneNumbers} numbers` : "Twilio not configured", tested: notTested, note: "No calls, number purchases or live campaigns are enabled by this grant" },
    { tool: "Customer email & progress", permitted: true, connected: x.personalMailConnected ? "Your personal mailbox is connected" : x.appEmailConfigured ? "App email configured; personal mailbox not connected" : "No email connection configured", tested: notTested, note: "No message is sent by this grant" },
    { tool: "Virtual sales meetings", permitted: true, connected: x.meetingConnections > 0 ? `${x.meetingConnections} host connection${x.meetingConnections === 1 ? "" : "s"}` : "No company host connection", tested: notTested, note: "Manual links stay separately labeled" },
    { tool: "Academy, guides & lead generation", permitted: true, connected: builtIn, tested: notTested, note: "Lead delivery requires real source receipts" },
    { tool: "Macy supplements & paid purchases", permitted: true, connected: x.liveStripeKey ? "Live Stripe key present; no checkout or charge tested" : "Live billing not ready", tested: notTested, note: "The internal demo grant is not payment and does not submit supplements or charges" },
  ];
}
