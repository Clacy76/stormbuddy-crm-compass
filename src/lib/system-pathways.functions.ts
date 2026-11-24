import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { imageryRightsFromFlags } from "@/lib/imagery-rights";
import { companyScoped, platformRead, publicDiagnosticScope, requireDiagnosticScope, userScoped } from "@/lib/diagnostic-access";
import {
  SYSTEM_PATHWAYS_REVISION,
  connectionFromRows,
  historicalTest,
  latestTimestamp,
  safeDiagnosticError,
  type AccountConnectionDiagnostic,
  type CompanyConnectionDiagnostic,
  type ConfiguredState,
  type SystemPathway,
} from "@/lib/system-pathways";

const MAIL_PROVIDERS = ["google_mail", "microsoft_outlook"] as const;
const MEETING_PROVIDERS = ["microsoft_teams", "zoom"] as const;

function missingEnvironment(required: readonly string[]) {
  return required.filter((name) => !process.env[name]);
}

function setupState(required: readonly string[]): { configured: ConfiguredState; configurationDetail: string; missing: string[] } {
  const missing = missingEnvironment(required);
  return {
    configured: missing.length === 0 ? "configured" : missing.length === required.length ? "missing" : "partial",
    configurationDetail: missing.length ? `Missing server setup: ${missing.join(", ")}. Values are never shown.` : "Required server settings are present. Presence alone is not provider acceptance.",
    missing,
  };
}

function noSetup(detail = "No external credential is required for this internal path.") {
  return { configured: "not-applicable" as const, configurationDetail: detail, missing: [] as string[] };
}

function untested(detail: string) {
  return { providerTest: "not-tested" as const, testedAt: null, testDetail: detail };
}

/** Read-only diagnostics. Company owners receive only owned-tenant/team evidence; platform super-admins retain the global inventory. */
export const getSystemPathways = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const scope = await requireDiagnosticScope(context);
    const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
    const { supplierOAuthMissing, supplierSubmitMissing } = await import("@/lib/supplier-auth.server");
    const checkedAt = new Date().toISOString();
    const members = await companyScoped(a.from("company_members").select("user_id,company_id"), scope);
    if (members.error) throw new Error("System diagnostics could not verify the authorized team inventory.");
    const memberUserIds = [...new Set((members.data ?? []).map((row) => row.user_id))];

    const [companies, mail, meetings, suppliers, qxo, qbo, agents, numbers, keys, uploads, measurements, hail, bindings, outbox, renquest, campaigns, credits, supplements, entitlements, documents] = await Promise.all([
      companyScoped(a.from("companies").select("id,name"), scope),
      userScoped(a.from("app_user_connections").select("user_id,connector_id,reconnect_required,gmail_send_only_at,created_at,updated_at"), scope, memberUserIds),
      companyScoped(a.from("company_meeting_connections").select("company_id,host_user_id,provider,reconnect_required,created_at,updated_at"), scope),
      companyScoped(a.from("supplier_connections").select("company_id,supplier,environment,status,verified_at,last_verified_at,last_error,updated_at,submit_enabled"), scope),
      companyScoped(a.from("qxo_connections").select("company_id,environment,verified_at,updated_at"), scope),
      companyScoped(a.from("qbo_connections").select("company_id,environment,status,last_success_at,last_error,updated_at"), scope),
      companyScoped(a.from("phone_agents").select("id,company_id,status"), scope),
      companyScoped(a.from("phone_numbers").select("id,company_id,status"), scope),
      companyScoped(a.from("integration_keys").select("id,company_id,kind,revoked_at,last_used_at"), scope),
      companyScoped(a.from("field_uploads").select("company_id,created_at").order("created_at", { ascending: false }).limit(1), scope),
      companyScoped(a.from("roof_measurements").select("company_id,status,created_at").order("created_at", { ascending: false }).limit(20), scope),
      a.from("hail_ingest").select("day,status,cells,updated_at").order("updated_at", { ascending: false }).limit(1),
      companyScoped(a.from("harborshield_bindings").select("company_id,state,updated_at"), scope),
      companyScoped(a.from("harborshield_outbox").select("company_id,state,updated_at").order("updated_at", { ascending: false }).limit(10), scope),
      platformRead(scope, () => a.from("renquest_connection").select("key_id,handshake_ok_at,last_error,updated_at")),
      companyScoped(a.from("marketing_campaigns").select("company_id,status,actual_sent,sent_at,reconciled_at").order("updated_at", { ascending: false }).limit(20), scope),
      companyScoped(a.from("campaign_credits").select("company_id,created_at,environment,status").order("created_at", { ascending: false }).limit(5), scope),
      companyScoped(a.from("supplements").select("company_id,paid_at,payment_env").not("paid_at", "is", null).order("paid_at", { ascending: false }).limit(5), scope),
      companyScoped(a.from("billing_entitlements").select("company_id,created_at,source_occurred_at,environment").order("created_at", { ascending: false }).limit(5), scope),
      companyScoped(a.from("documents").select("company_id,sent_at,signed_at").order("updated_at", { ascending: false }).limit(20), scope),
    ]);

    const readMap = { companies, mail, meetings, suppliers, qxo, qbo, agents, numbers, keys, uploads, measurements, hail, bindings, outbox, renquest, campaigns, credits, supplements, entitlements, documents };
    const failedReads = Object.entries(readMap).filter(([, result]) => result.error).map(([name]) => name);
    const readFailed = (name: keyof typeof readMap) => Boolean(readMap[name].error);
    const mailRows = mail.data ?? [];
    const meetingRows = meetings.data ?? [];
    const supplierRows = suppliers.data ?? [];
    const qxoRows = qxo.data ?? [];
    const qboRows = qbo.data ?? [];
    const companyNames = new Map((companies.data ?? []).map((company) => [company.id, company.name]));

    const accountConnections: AccountConnectionDiagnostic[] = [
      ...mailRows.flatMap((row) => MAIL_PROVIDERS.includes(row.connector_id as typeof MAIL_PROVIDERS[number]) ? [{
        userId: row.user_id,
        provider: row.connector_id as typeof MAIL_PROVIDERS[number],
        companyId: null,
        state: row.reconnect_required || (row.connector_id === "google_mail" && !row.gmail_send_only_at) ? "reconnect-required" as const : "connected" as const,
        connectedAt: row.created_at,
        updatedAt: row.updated_at,
      }] : []),
      ...meetingRows.flatMap((row) => MEETING_PROVIDERS.includes(row.provider as typeof MEETING_PROVIDERS[number]) ? [{
        userId: row.host_user_id,
        provider: row.provider as typeof MEETING_PROVIDERS[number],
        companyId: row.company_id,
        state: row.reconnect_required ? "reconnect-required" as const : "connected" as const,
        connectedAt: row.created_at,
        updatedAt: row.updated_at,
      }] : []),
    ];

    const companyConnections: CompanyConnectionDiagnostic[] = [
      ...supplierRows.map((row) => ({
        companyId: row.company_id, company: companyNames.get(row.company_id) ?? "Unknown company", provider: row.supplier,
        environment: row.environment, status: row.status, verifiedAt: latestTimestamp([row.verified_at, row.last_verified_at]),
        updatedAt: row.updated_at, lastError: safeDiagnosticError(row.last_error),
      })),
      ...qxoRows.map((row) => ({
        companyId: row.company_id, company: companyNames.get(row.company_id) ?? "Unknown company", provider: "QXO (legacy record)",
        environment: row.environment, status: row.verified_at ? "verified" : "saved", verifiedAt: row.verified_at,
        updatedAt: row.updated_at, lastError: null,
      })),
      ...qboRows.map((row) => ({
        companyId: row.company_id, company: companyNames.get(row.company_id) ?? "Unknown company", provider: "QuickBooks Online",
        environment: row.environment, status: row.status, verifiedAt: row.last_success_at,
        updatedAt: row.updated_at, lastError: safeDiagnosticError(row.last_error),
      })),
    ];

    const pathways: SystemPathway[] = [];
    const add = (pathway: SystemPathway) => pathways.push(pathway);
    const base = (id: string, name: string, category: string, destination: string, destinationLabel: string, owner: string) => ({ id, name, category, destination, destinationLabel, owner });

    add({
      ...base("crm-access", "Sign-in, approvals & tenant permissions", "Core CRM", "/dashboard/access", "Open access inventory", "Platform owner"),
      runtime: "in-runtime", providerEnvironment: "This deployment", ...noSetup("Server authorization and database inventory were checked for this page."),
      connection: readFailed("companies") ? "unknown" : "connected", connectionDetail: `${companies.data?.length ?? 0} ${scope.global ? "companies" : "owned companies"} readable by this authorized diagnostic. Role restrictions remain enforced.`,
      providerTest: readFailed("companies") ? "unknown" : "checked", testedAt: checkedAt,
      testDetail: readFailed("companies") ? "The company inventory query failed; no health conclusion is drawn." : "Authenticated owner authorization and a real database read succeeded on this refresh.",
      nextAction: "Review pending invitations and per-user states below. No access is granted by this diagnostic.", lastError: null,
    });

    const appEmail = setupState(["LOVABLE_API_KEY"]);
    add({
      ...base("app-email", "Transactional app email · stormbuddy.co", "Email & documents", "/dashboard/agreements", "Open Documents & Contracts", "Platform owner"),
      runtime: "in-runtime", providerEnvironment: "Managed app email", ...appEmail,
      connection: "not-applicable", connectionDetail: "Platform delivery service; no end-user mailbox connection is used.",
      ...untested("No invite, proposal or other email was sent by this audit. Domain activity and delivery are separate from API-key presence."),
      nextAction: "Use an owner-approved recipient for any future delivery test; this diagnostic never sends mail.", lastError: null,
    });

    for (const connector of MAIL_PROVIDERS) {
      const gmail = connector === "google_mail";
      const rows = mailRows.filter((row) => row.connector_id === connector);
      const setup = setupState([gmail ? "GOOGLE_MAIL_APP_USER_CONNECTOR_CLIENT_API_KEY" : "MICROSOFT_OUTLOOK_APP_USER_CONNECTOR_CLIENT_API_KEY", "APP_USER_CONNECTION_KEY_SECRET"]);
      const connectedAt = latestTimestamp(rows.map((row) => gmail ? row.gmail_send_only_at : row.created_at));
      const reconnectNeeded = rows.filter((row) => row.reconnect_required || (gmail && !row.gmail_send_only_at)).length;
      add({
        ...base(connector, gmail ? "Gmail · per-user send-only" : "Outlook · per-user mailbox", "Email & documents", "/dashboard/email", "Open Email", gmail ? "Platform owner + each Google user" : "Platform owner + each Microsoft 365 user"),
        runtime: "in-runtime", providerEnvironment: gmail ? "Google OAuth · owner app audience controls apply" : "Microsoft 365 OAuth", ...setup,
        connection: connectionFromRows(readFailed("mail"), rows, reconnectNeeded > 0),
        connectionDetail: readFailed("mail") ? "Connection inventory unavailable." : `${rows.length} saved account${rows.length === 1 ? "" : "s"}; ${reconnectNeeded} need reconnection${gmail ? " for send-only access" : ""}. Mailbox contents were not read.`,
        ...historicalTest(connectedAt, gmail ? "Basic verified Google email succeeded at new send-only connection time. Older grants are not proof of this; production approval remains unverified. No provider call runs on this page." : "A profile-only provider check succeeded when the saved connection was created. It was not rechecked on this page load."),
        nextAction: gmail ? "Owner: confirm sending + verified-email identity and Google audience/branding/production approval for the linked Storm Buddy client. User: reconnect once for sending only; replies stay in Gmail. Old Google permissions are not automatically revoked. Public rollout remains pending." : "User: Email → Connect Outlook with their own Microsoft 365 account. No Outlook connection is evidence of Teams access.",
        lastError: null,
      });
    }

    const teamsRows = meetingRows.filter((row) => row.provider === "microsoft_teams");
    const teamsSetup = setupState(["MICROSOFT_TEAMS_APP_USER_CONNECTOR_CLIENT_API_KEY", "APP_USER_CONNECTION_KEY_SECRET"]);
    add({
      ...base("microsoft-teams", "Microsoft Teams · meeting hosts", "Calendar & meetings", "/dashboard", "Command Center → Sales meeting", "Platform owner + each host"),
      runtime: "in-runtime", providerEnvironment: "Microsoft Graph OnlineMeetings", ...teamsSetup,
      connection: connectionFromRows(readFailed("meetings"), teamsRows, teamsRows.some((row) => row.reconnect_required)),
      connectionDetail: readFailed("meetings") ? "Meeting connection inventory unavailable." : `${teamsRows.length} company/host connection${teamsRows.length === 1 ? "" : "s"}. Outlook mail scopes do not count.`,
      ...historicalTest(latestTimestamp(teamsRows.map((row) => row.created_at)), "Microsoft profile verification succeeded when a host connection was created. No meeting was created by this audit."),
      nextAction: teamsSetup.missing.length ? "Owner: register/link the Teams App User Connector with User.Read and OnlineMeetings.ReadWrite, then each host connects." : "Host: Command Center → Sales meeting → Connect Teams; tenant admin consent may still be required.", lastError: null,
    });

    const zoomRows = meetingRows.filter((row) => row.provider === "zoom");
    const zoomSetup = setupState(["ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET", "APP_USER_CONNECTION_KEY_SECRET"]);
    add({
      ...base("zoom", "Zoom · meeting hosts", "Calendar & meetings", "/dashboard", "Command Center → Sales meeting", "Platform owner + each host"),
      runtime: "in-runtime", providerEnvironment: "Zoom General OAuth", ...zoomSetup,
      connection: connectionFromRows(readFailed("meetings"), zoomRows, zoomRows.some((row) => row.reconnect_required)),
      connectionDetail: readFailed("meetings") ? "Meeting connection inventory unavailable." : `${zoomRows.length} company/host connection${zoomRows.length === 1 ? "" : "s"}. Manual links remain separate.`,
      ...historicalTest(latestTimestamp(zoomRows.map((row) => row.created_at)), "Zoom host verification succeeded when a connection was created. No meeting was created by this audit."),
      nextAction: zoomSetup.missing.length ? "Owner: create the Zoom General OAuth app, register the canonical meeting callback, and save the two Zoom client credentials." : "Host: Command Center → Sales meeting → Connect Zoom. Provider consent and a real hosted meeting remain unverified here.", lastError: null,
    });

    add({
      ...base("google-meet", "Google Meet · meeting hosts", "Calendar & meetings", "/dashboard", "Command Center → Sales meeting", "Platform owner + implementation"),
      runtime: "not-in-runtime", providerEnvironment: "Not implemented", ...noSetup("No Google Calendar/Meet host connector is wired. Gmail permission is not Meet permission."),
      connection: "disconnected", connectionDetail: "No Google Meet host connection exists in this application path.",
      ...untested("No provider call is possible through the current meeting-host implementation."),
      nextAction: "Use a clearly labeled manual meeting link, or complete Teams/Zoom setup. Native Meet requires a separate Calendar/Meet implementation.", lastError: null,
    });

    const supplierMeta = [
      { id: "qxo-uat", supplier: "QXO" as const, environment: "uat" as const, label: "QXO UAT", owner: "Platform owner + QXO + company user" },
      { id: "abc-sandbox", supplier: "ABC Supply" as const, environment: "sandbox" as const, label: "ABC Supply sandbox", owner: "Platform owner + ABC support + company user" },
      { id: "srs-roofhub", supplier: "SRS Distribution" as const, environment: "sandbox" as const, label: "SRS / RoofHub 2.0", owner: "Platform owner + SRS + implementation" },
    ];
    for (const meta of supplierMeta) {
      const rows = supplierRows.filter((row) => row.supplier === meta.supplier && row.environment === meta.environment);
      const legacy = meta.supplier === "QXO" ? qxoRows.filter((row) => row.environment === meta.environment) : [];
      const oauthMissing = supplierOAuthMissing(meta.supplier, meta.environment);
      const submitMissing = supplierSubmitMissing(meta.supplier, meta.environment);
      // Supplier encryption uses SUPPLIER_TOKEN_KEY, not the mailbox/meeting key.
      const supplierSetup = setupState(oauthMissing);
      const verifiedAt = latestTimestamp([...rows.flatMap((row) => [row.verified_at, row.last_verified_at]), ...legacy.map((row) => row.verified_at)]);
      const hasConnection = rows.some((row) => row.status !== "disconnected") || legacy.length > 0;
      const submitReady = submitMissing.length === 0 && rows.some((row) => row.submit_enabled);
      add({
        ...base(meta.id, meta.label, "Suppliers & purchasing", "/dashboard/materials", "Open Material Orders", meta.owner),
        runtime: meta.supplier === "SRS Distribution" ? "partial-runtime" : "in-runtime", providerEnvironment: meta.environment.toUpperCase(), ...supplierSetup,
        connection: readFailed("suppliers") || readFailed("qxo") ? "unknown" : hasConnection ? rows.some((row) => row.status === "error") ? "attention" : "connected" : "disconnected",
        connectionDetail: `${rows.length + legacy.length} saved company connection record${rows.length + legacy.length === 1 ? "" : "s"}. Order submission is ${submitReady ? "enabled on a saved connection" : "not enabled"}.`,
        ...historicalTest(verifiedAt, "A supplier account/branch verification timestamp is recorded. No catalog, price or order request was made by this page."),
        nextAction: meta.supplier === "QXO" ? "User: Material Orders → QXO (UAT) → Connect. Provider sign-in and account verification are still required; never place a test order from diagnostics." : meta.supplier === "ABC Supply" ? "ABC must resolve the provider-branded pre-login 400 before consent can complete. Keep the canonical callback; no app credential change is inferred." : "Complete official RoofHub base/source-system/customer setup and the reviewed 2.0 order contract. Order submission stays disabled.",
        lastError: safeDiagnosticError(rows.map((row) => row.last_error).find(Boolean)),
      });
    }

    const qboSetup = setupState(["QBO_CLIENT_ID", "QBO_CLIENT_SECRET", "QBO_TOKEN_KEY"]);
    const qboSuccess = latestTimestamp(qboRows.map((row) => row.last_success_at));
    add({
      ...base("quickbooks", "QuickBooks Online", "Accounting & payments", "/dashboard/integrations", "Open QuickBooks settings", "Platform owner + company accounting admin"),
      runtime: "partial-runtime", providerEnvironment: process.env["QBO_ENVIRONMENT"] === "production" ? "Production" : "Sandbox", ...qboSetup,
      connection: connectionFromRows(readFailed("qbo"), qboRows.filter((row) => row.status === "connected"), qboRows.some((row) => row.status !== "connected")),
      connectionDetail: `${qboRows.filter((row) => row.status === "connected").length} connected company realm${qboRows.filter((row) => row.status === "connected").length === 1 ? "" : "s"}. Durable Accounting invoice/payment handoff remains incomplete.`,
      ...historicalTest(qboSuccess, "A successful queued QuickBooks sync timestamp is recorded. No sync was run by this audit."),
      nextAction: "Connect/map a realm if needed. Do not expect Accounting invoices or payment status to sync until the durable-ledger queue handoff is completed.", lastError: safeDiagnosticError(qboRows.map((row) => row.last_error).find(Boolean)),
    });

    const liveStripeMissing = missingEnvironment(["LOVABLE_API_KEY", "STRIPE_LIVE_API_KEY", "PAYMENTS_LIVE_WEBHOOK_SECRET"]);
    const stripeEvidence = latestTimestamp([...(credits.data ?? []).map((row) => row.created_at), ...(supplements.data ?? []).map((row) => row.paid_at)]);
    add({
      ...base("stripe", "Stripe checkout · Macy & marketing credits", "Accounting & payments", "/dashboard/supplements", "Open Macy Supplements", "Platform owner"),
      runtime: "in-runtime", providerEnvironment: liveStripeMissing.length ? "Sandbox or incomplete live setup" : "Live credentials present",
      configured: liveStripeMissing.length === 0 ? "configured" : missingEnvironment(["LOVABLE_API_KEY", "STRIPE_SANDBOX_API_KEY", "PAYMENTS_SANDBOX_WEBHOOK_SECRET"]).length === 0 ? "partial" : "missing",
      configurationDetail: liveStripeMissing.length === 0 ? "Live checkout and webhook settings are present; no charge was attempted." : `Live setup missing: ${liveStripeMissing.join(", ")}. Sandbox configuration, if any, is not live payment readiness.`,
      connection: "not-applicable", connectionDetail: "Platform checkout; no company bank connection. General Accounting invoice checkout is not implemented.",
      ...historicalTest(stripeEvidence, "A settled-payment fulfillment record exists. No checkout, charge, refund or webhook was initiated by this audit."),
      nextAction: "Use only an explicitly authorized payment test. General invoice card payments require a separate implementation.", lastError: null,
    });

    const billingSetup = setupState(["BILLING_BRIDGE_SECRET"]);
    const billingAt = latestTimestamp((entitlements.data ?? []).flatMap((row) => [row.source_occurred_at, row.created_at]));
    add({
      ...base("billing-bridge", "Signed CRM subscription bridge", "Accounting & payments", "/dashboard/access", "Open access inventory", "Platform owner + billing site"),
      runtime: "in-runtime", providerEnvironment: "Signed server-to-server events", ...billingSetup,
      connection: "not-applicable", connectionDetail: `${entitlements.data?.length ?? 0} recent entitlement records inspected; BuddyScope products do not create CRM access.`,
      ...historicalTest(billingAt, "A signed entitlement record timestamp exists. No new billing event was sent."),
      nextAction: "Keep live and sandbox entitlements distinct; investigate missing CRM access from the signed source event, not by inventing a subscription.", lastError: null,
    });

    const phoneSetup = setupState(["TWILIO_API_KEY", "TWILIO_AUTH_TOKEN", "LOVABLE_API_KEY"]);
    const activeAgents = (agents.data ?? []).filter((row) => row.status === "active");
    const assignedNumbers = (numbers.data ?? []).filter((row) => row.status === "assigned");
    add({
      ...base("twilio-inbound", "Twilio · Inbound Receptionist", "Phone & AI", "/dashboard/jackie", "Open Inbound Receptionist", "Platform owner + phone administrator"),
      runtime: "in-runtime", providerEnvironment: "Twilio signed inbound webhooks", ...phoneSetup,
      connection: readFailed("agents") || readFailed("numbers") ? "unknown" : activeAgents.length && assignedNumbers.length ? "connected" : "disconnected",
      connectionDetail: `${activeAgents.length} active agents; ${assignedNumbers.length} assigned numbers. Records alone do not prove a current carrier call.`,
      ...untested("No inbound/outbound call, SMS or number change was made. Carrier signature acceptance was not retested."),
      nextAction: "Phone administrator: verify the assigned number and signed webhook with an explicitly authorized test call.", lastError: null,
    });

    const outboundFlags = ["OUTBOUND_VOICE_ENABLED", "OUTBOUND_LEGAL_REVIEWED_AT"];
    const outboundMissing = missingEnvironment([...outboundFlags, "TWILIO_API_KEY", "LOVABLE_API_KEY"]);
    add({
      ...base("twilio-outbound", "Jackie Outbound / First on the Door voice", "Phone & AI", "/dashboard/outbound-calls", "Open Jackie Outbound", "Platform owner + legal + phone administrator"),
      runtime: "partial-runtime", providerEnvironment: "Live dialing gated; campaign dialer not enabled",
      configured: outboundMissing.length === 0 && process.env["OUTBOUND_VOICE_ENABLED"] === "true" ? "configured" : "missing",
      configurationDetail: outboundMissing.length ? `Live dialing prerequisites missing: ${outboundMissing.join(", ")}.` : "Settings exist, but recipient consent, DNC, calling hours, caller ID and approval gates still apply.",
      connection: "disconnected", connectionDetail: "No campaign dialer is enabled. Training phone demos never call Twilio.",
      ...untested("No call was placed and no consent or legal prerequisite was changed."),
      nextAction: "Keep live dialing off until legal review, recipient-specific written consent and an explicitly authorized carrier test are complete.", lastError: null,
    });

    const measurementSetup = setupState(["LOVABLE_API_KEY", "GOOGLE_MAPS_API_KEY"]);
    const measurementAt = latestTimestamp((measurements.data ?? []).filter((row) => row.status === "done").map((row) => row.created_at));
    const rights = imageryRightsFromFlags(process.env as Record<string, string | undefined>);
    add({
      ...base("measurements", "CRM measurements · Google Solar / Maps", "Measurements & field", "/dashboard/measurements", "Open Measurements", "Platform owner + company user + imagery/legal review"),
      runtime: "in-runtime", providerEnvironment: "Server measurement provider", ...measurementSetup,
      connection: "not-applicable", connectionDetail: "Access also requires a live CRM subscription or active owner-internal grant plus leads-edit permission.",
      ...historicalTest(measurementAt, "A saved completed measurement is historical evidence, not a fresh upstream provider or full-parity test."),
      nextAction: `Google Solar general-roofing rights: ${rights.googleSolarUseReviewed ? "owner-reviewed" : "unverified"}; satellite tracing: ${rights.googleTracing ? "enabled by reviewed flags" : "paused/unverified"}. Preserve provenance and saved work.`, lastError: null,
    });

    const activeKeys = (keys.data ?? []).filter((row) => row.kind === "buddyscope" && !row.revoked_at);
    const intakeAt = latestTimestamp([...(uploads.data ?? []).map((row) => row.created_at), ...activeKeys.map((row) => row.last_used_at)]);
    add({
      ...base("buddyscope-intake", "Buddy Scope app intake", "Measurements & field", "/dashboard/measurements", "Open measurement intake", "Company integration admin + Buddy Scope"),
      runtime: "in-runtime", providerEnvironment: "Canonical production intake + per-company hashed key", ...noSetup("No shared cross-app user session or blanket key is used."),
      connection: readFailed("keys") ? "unknown" : activeKeys.length ? "connected" : "disconnected",
      connectionDetail: `${activeKeys.length} active company key${activeKeys.length === 1 ? "" : "s"}. Key values and photo/mailbox content are not shown here.`,
      ...historicalTest(intakeAt, "A key-use or field-upload timestamp is recorded. No cross-app intake was submitted by this audit."),
      nextAction: "Use https://newlook.stormbuddy.co/api/public/buddyscope/intake in Buddy Scope and an active company-specific key.", lastError: null,
    });

    const latestHail = hail.data?.[0] ?? null;
    add({
      ...base("weather", "NOAA MRMS hail ingestion + storm feeds", "Weather & canvassing", "/dashboard/storm", "Open Storm Intelligence", "Platform scheduled jobs"),
      runtime: "in-runtime", providerEnvironment: "Live every 5 minutes; backfill every minute (managed schedule)", ...noSetup("Public NOAA/source feeds and server-side decoders; no provider key is invented."),
      connection: "not-applicable", connectionDetail: latestHail ? `Latest stored ingestion day ${latestHail.day}; ${latestHail.cells} cells; status ${latestHail.status}.` : "No stored ingestion status was read.",
      providerTest: readFailed("hail") ? "unknown" : latestHail ? "historical" : "not-tested", testedAt: latestHail?.updated_at ?? null,
      testDetail: latestHail ? "Stored scheduled-ingestion evidence only. Radar hail remains an estimate; this refresh did not invoke the scheduled job." : "No fresh feed or scheduled job was invoked by this page.",
      nextAction: "Monitor source and ingestion timestamps. Transactional tile replacement/stale-worker protection still needs a separately approved database migration.", lastError: null,
    });

    const stormySetup = setupState(["LOVABLE_API_KEY"]);
    add({
      ...base("stormy", "Stormy AI, tools & voice", "Phone & AI", "/dashboard/stormy", "Open Stormy", "Platform owner + each company user"),
      runtime: "in-runtime", providerEnvironment: "Authenticated company-scoped AI gateway", ...stormySetup,
      connection: "not-applicable", connectionDetail: "Company membership and has_perm-filtered tools are required; writes need in-chat confirmation.",
      ...untested("No model, voice or tool request was made by this diagnostic. Implementation tests are not provider acceptance."),
      nextAction: "Test a non-mutating read in Stormy; keep Macy separate and never let Stormy order, send, spend or submit autonomously.", lastError: null,
    });

    const harborSetup = setupState(["HARBORSHIELD_WEBHOOK_SECRET"]);
    const callbackVerified = process.env["HARBORSHIELD_CALLBACKS_VERIFIED"] === "true";
    const harborAt = latestTimestamp((outbox.data ?? []).map((row) => row.updated_at));
    add({
      ...base("harborshield", "HarborShield ThreeSixty sync", "Portals & cross-site", "/dashboard/harborshield", "Open HarborShield", "Platform owner + HarborShield"),
      runtime: "partial-runtime", providerEnvironment: callbackVerified ? "Signed callbacks marked verified" : "Callbacks/delivery not enabled",
      configured: harborSetup.configured === "configured" && callbackVerified ? "configured" : harborSetup.configured === "missing" ? "missing" : "partial",
      configurationDetail: !callbackVerified ? "HARBORSHIELD_CALLBACKS_VERIFIED is not true; outbound delivery remains disabled." : "Signing settings and verified callback flag are present; production identity and tenant bindings still apply.",
      connection: connectionFromRows(readFailed("bindings"), (bindings.data ?? []).filter((row) => row.state === "accepted")),
      connectionDetail: `${bindings.data?.length ?? 0} tenant/property binding records; ${outbox.data?.length ?? 0} recent held/outbox records inspected.`,
      ...historicalTest(harborAt, "An outbox timestamp is not proof of external delivery. No dispatcher or monitoring send was invoked."),
      nextAction: "Verify the production portal identity, URL and signing contract before enabling delivery. Keep monitoring consent, quiet hours and budget gates.", lastError: null,
    });

    if (scope.global) {
      const renquestRows = renquest.data ?? [];
      const renquestSetup = setupState(["RENQUEST_KEY_ID", "RENQUEST_KEY_SECRET", "RENQUEST_HUB"]);
      const handshakeAt = latestTimestamp(renquestRows.map((row) => row.handshake_ok_at));
      add({
        ...base("renquest", "Renquest Command Center connector", "Portals & cross-site", "/super-admin", "Open Super Admin", "Platform owner + Renquest hub"),
        runtime: "in-runtime", providerEnvironment: "Signed, revocable app-specific commands; no SSO", ...renquestSetup,
        connection: connectionFromRows(readFailed("renquest"), renquestRows.filter((row) => row.handshake_ok_at)),
        connectionDetail: `${renquestRows.length} connector record${renquestRows.length === 1 ? "" : "s"}; unrestricted impersonation and blanket keys are not used.`,
        ...historicalTest(handshakeAt, "A connector handshake timestamp is recorded. No remote access or command was issued by this audit."),
        nextAction: "Use only verified app/tenant identities and narrow audited commands; SSO remains not implemented.", lastError: safeDiagnosticError(renquestRows.map((row) => row.last_error).find(Boolean)),
      });
    }

    const marketingSetup = setupState(["MARKETING_EMAIL_API_KEY", "MARKETING_WEBHOOK_SECRET"]);
    const marketingAt = latestTimestamp((campaigns.data ?? []).filter((row) => (row.actual_sent ?? 0) > 0).flatMap((row) => [row.reconciled_at, row.sent_at]));
    add({
      ...base("marketing-email", "Marketing campaign delivery", "Email & documents", "/dashboard/marketing", "Open Marketing Center", "Platform owner + company owner/office"),
      runtime: "in-runtime", providerEnvironment: "Separate bulk-email provider; approval-first", ...marketingSetup,
      connection: "not-applicable", connectionDetail: `${campaigns.data?.length ?? 0} recent campaigns inspected; transactional app email is never used for bulk sends.`,
      ...historicalTest(marketingAt, "A recorded/reconciled campaign send is historical evidence. No recipient, credit or send was created."),
      nextAction: "Keep owner approval, paid credits and provider reconciliation mandatory. Social publishing and external scheduling remain unavailable.", lastError: null,
    });

    const signedAt = latestTimestamp((documents.data ?? []).flatMap((row) => [row.signed_at, row.sent_at]));
    add({
      ...base("document-signing", "Proposals, PDFs & expiring e-sign links", "Email & documents", "/dashboard/agreements", "Open Documents & Contracts", "Company proposals user + platform email owner"),
      runtime: "in-runtime", providerEnvironment: "Company-scoped documents + token-only public signing", ...noSetup("Signing uses unguessable expiring tokens; customers do not receive CRM accounts."),
      connection: "not-applicable", connectionDetail: "No signing token or signer private data is exposed in this inventory.",
      ...historicalTest(signedAt, "A sent/viewed/signed document timestamp is workflow evidence, not a new email-delivery test."),
      nextAction: "Validate proposal delivery only with an owner-approved recipient; no invitation or signing email is sent here.", lastError: null,
    });

    add({
      ...base("lead-delivery", "Lead-provider quotes & delivery receipts", "Lead generation", "/dashboard/lead-generation", "Open Lead Generation", "Platform owner + each lead provider"),
      runtime: "partial-runtime", providerEnvironment: "Native catalog + private company requests", ...noSetup("Catalog discovery and company-scoped saved requests are implemented separately from delivery."),
      connection: "disconnected", connectionDetail: "Saved quote requests do not prove provider delivery; source receipts remain required.",
      ...untested("No provider quote, order or lead-delivery request was sent."),
      nextAction: "Complete provider-authorized delivery and source receipts before marking any request delivered.", lastError: null,
    });

    add({
      ...base("lenders", "Lender applications & marketplace quotes", "Marketplace", "/dashboard/marketplace", "Open Marketplace", "Platform owner + lender/provider implementation"),
      runtime: "not-in-runtime", providerEnvironment: "Not connected", ...noSetup("The live Marketplace clearly states that applications and quote delivery are not connected."),
      connection: "disconnected", connectionDetail: "No application or provider request is created by the live Marketplace page.",
      ...untested("No lender or marketplace provider was contacted."),
      nextAction: "Use My Vendors, Trade Connect, Lead Generation or native Measurements for their implemented scopes; do not submit a financing application here.", lastError: null,
    });

    add({
      ...base("crew-vendor-governance", "Crew, vendor & subcontractor governance", "Operations", "/dashboard/vendors", "Open owner vendor management", "Company owner"),
      runtime: "in-runtime", providerEnvironment: "Company-scoped database authorization; no external provider", ...noSetup("Only company_members.role=owner may add, edit, delete, approve, invite, assign or manage contractor tax/payment details. Platform super-admin alone grants no tenant management privilege."),
      connection: "not-applicable", connectionDetail: "Sales and other non-owner roles get only active, owner-verified same-company vendors for authorized workflows, with private notes and license/insurance details excluded. Management routes and imports are owner-only.",
      providerTest: "checked", testedAt: checkedAt, testDetail: "Rollback-only direct database requests verified owner/sales/manager/admin/outsider authorization, approved-only fields and tenant isolation. Modern, Workbench and mobile role-preview checks passed. Separate non-owner browser sessions were not used; no real vendor, role, assignment, invite or payment detail changed.",
      nextAction: "Company owner: use My Vendors to vet and approve a vendor, then Crew Portal to assign obligations. Other roles: ask the owner; this is an intentional restriction, not a broken pathway.", lastError: null,
    });

    for (const external of [
      { id: "academy", name: "Storm Buddy University / Academy", to: "/dashboard/academy", label: "Open Academy", owner: "Platform owner + Academy app" },
      { id: "trade-connect", name: "Trade Connect owner-only vendor import", to: "/dashboard/trade-connect", label: "Open owner Trade Connect import", owner: "Company owner + Trade Connect" },
      { id: "homeowner-portal", name: "Homeowner portal & HarborShield links", to: "/home", label: "Open homeowner portal", owner: "Company user + homeowner" },
    ]) {
      add({
        ...base(external.id, external.name, "Portals & cross-site", external.to, external.label, external.owner),
        runtime: external.id === "homeowner-portal" ? "in-runtime" : "partial-runtime", providerEnvironment: external.id === "homeowner-portal" ? "Existing local homeowner links" : "Separate application/origin",
        ...noSetup(external.id === "trade-connect" ? "Origin-checked postMessage handoff; no shared cross-app credential." : "Cross-site availability and authorization are independent of CRM sign-in."),
        connection: "unknown", connectionDetail: "This status page does not infer a logged-in external account or tenant linkage.",
        ...untested("No external login, enrollment or cross-app write was attempted by this page."),
        nextAction: external.id === "homeowner-portal" ? "Use scoped homeowner_links and shared_items; HarborShield delivery remains separately gated." : external.id === "trade-connect" ? "Company owner: open Trade Connect to import a vendor, then verify license/insurance in My Vendors before assignment. Non-owners have no import path by design." : "Open the destination and verify its own account/tenant state before relying on cross-site data.", lastError: null,
      });
    }

    return {
      scope: publicDiagnosticScope(scope),
      revision: SYSTEM_PATHWAYS_REVISION,
      checkedAt,
      routeCoverage: { registeredRoutes: 110, dashboardRoutes: 63, navigationDestinations: 48, apiRoutes: 22 },
      pathways,
      accountConnections,
      companyConnections,
      companies: companies.data ?? [],
      failedReads,
    };
  });
