import { createHash } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json, Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dailyPlanManageScope } from "./daily-plan";
import { isValidMeetingTimeZone, validateSalesMeeting, zonedTimeToUtc, type SalesMeetingInput, type SalesMeetingWorkspace } from "./sales-meetings";

const GATEWAY = "https://connector-gateway.lovable.dev";
const TEAMS_SCOPES = ["openid", "profile", "email", "offline_access", "User.Read", "OnlineMeetings.ReadWrite"];
const teamsClientKey = () => process.env['MICROSOFT_TEAMS_APP_USER_CONNECTOR_CLIENT_API_KEY'];
type RpcContext = { supabase: SupabaseClient<Database> };
type ProviderMeetingPayload = { title: string; starts_at: string; ends_at: string; timezone: string; agenda: string; audience_type: string; team_id: string | null; member_ids: string[] };
const companySchema = z.string().uuid();
const audienceSchema = z.object({ audience_type: z.enum(["company", "team", "members"]), team_id: z.string().uuid().nullable(), member_ids: z.array(z.string().uuid()).max(500) });
const meetingSchema = audienceSchema.extend({ provider: z.enum(["microsoft_teams", "zoom", "manual"]), title: z.string().max(160), date: z.string(), start_time: z.string(), end_time: z.string(), timezone: z.string().max(100), agenda: z.string().max(4000), manual_url: z.string().max(2048) });

function gatewaySubject(userId: string, companyId: string) {
  const hex = createHash("sha256").update(`stormbuddy-sales-meeting:${userId}:${companyId}:microsoft_teams`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function hostScope(context: RpcContext, companyId: string) {
  const { data, error } = await context.supabase.rpc("sales_meeting_host_scope", { _company: companyId });
  if (error) throw new Error("Meeting host access could not be verified"); return String(data ?? "none");
}
async function authorizeHost(context: Parameters<typeof hostScope>[0], companyId: string, input: { audience_type: string; team_id: string | null }) {
  const { data, error } = await context.supabase.rpc("can_host_sales_meeting", { _company: companyId, _audience: input.audience_type, _team: input.team_id as string });
  if (error || data !== true) throw new Error("Only an owner, administrator or recorded team manager can host for this audience.");
}

export const getSalesMeetingWorkspace = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => ({ companyId: companySchema.parse((input as { companyId: string }).companyId) }))
  .handler(async ({ data, context }): Promise<SalesMeetingWorkspace> => {
    const { data: membership } = await context.supabase.from("company_members").select("role").eq("company_id", data.companyId).eq("user_id", context.userId).maybeSingle();
    if (!membership) throw new Error("You are not a member of this company.");
    const manageScope = dailyPlanManageScope(membership.role);
    const [meetingResult, connectionResult, memberResult, teamResult] = await Promise.all([
      context.supabase.from("sales_meetings").select("*").eq("company_id", data.companyId).order("starts_at", { ascending: false }).limit(100),
      import("./companyMeetingConnections.server").then((module) => module.listCompanyMeetingConnections(data.companyId, context.userId)),
      manageScope !== "none" ? context.supabase.from("company_members").select("user_id,role").eq("company_id", data.companyId) : Promise.resolve({ data: [], error: null }),
      manageScope === "managed_teams" ? context.supabase.from("teams").select("id,name").eq("company_id", data.companyId).eq("manager_id", context.userId) : manageScope === "company" ? context.supabase.from("teams").select("id,name").eq("company_id", data.companyId) : Promise.resolve({ data: [], error: null }),
    ]);
    if (meetingResult.error || memberResult.error || teamResult.error) throw new Error("Sales meetings could not be loaded.");
    const meetings = (meetingResult.data ?? []) as unknown as SalesMeetingWorkspace["meetings"];
    const ids = meetings.map((meeting) => meeting.id);
    const { data: recipientRows, error: recipientError } = ids.length ? await context.supabase.from("sales_meeting_recipients").select("meeting_id,user_id").eq("company_id", data.companyId).in("meeting_id", ids) : { data: [], error: null };
    if (recipientError) throw new Error("Meeting recipients could not be loaded.");
    const members = memberResult.data ?? [];
    const memberIds = members.map((member) => member.user_id);
    const { data: profiles } = memberIds.length ? await context.supabase.from("profiles").select("id,display_name,email").in("id", memberIds) : { data: [] };
    return {
      currentUserId: context.userId, manageScope, encryptionReady: !!process.env['APP_USER_CONNECTION_KEY_SECRET'],
      members: members.map((member) => ({ user_id: member.user_id, role: member.role, name: profiles?.find((profile) => profile.id === member.user_id)?.display_name || profiles?.find((profile) => profile.id === member.user_id)?.email || "Team member" })),
      teams: teamResult.data ?? [], meetings, recipients: recipientRows ?? [],
      providers: [
        { provider: "microsoft_teams" as const, configured: !!teamsClientKey(), connected: !!connectionResult.find((row) => row.provider === "microsoft_teams"), accountLabel: connectionResult.find((row) => row.provider === "microsoft_teams")?.account_label ?? null, reconnectRequired: !!connectionResult.find((row) => row.provider === "microsoft_teams")?.reconnect_required, message: teamsClientKey() ? "Connect a Microsoft work or school account. Personal Microsoft accounts cannot create online meetings." : "Setup required: a workspace Microsoft Teams App User Connector client has not been registered." },
        { provider: "google_meet" as const, configured: false, connected: false, accountLabel: null, reconnectRequired: false, message: "Setup required: Google Meet hosting needs a workspace Google Calendar App User Connector client, which is not registered. Gmail email access does not include calendar or Meet permission." },
        { provider: "zoom" as const, configured: false, connected: false, accountLabel: null, reconnectRequired: false, message: "Setup required: Zoom is not available as an App User Connector in this workspace, and no Zoom app registration is configured." },
      ],
    };
  });

export const startSalesMeetingConnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => ({ companyId: companySchema.parse((input as { companyId: string }).companyId) }))
  .handler(async ({ data, context }) => {
    if (await hostScope(context, data.companyId) === "none") throw new Error("Only an authorized meeting host can connect an account.");
    if (!process.env['APP_USER_CONNECTION_KEY_SECRET']) throw new Error("Secure host-credential storage is unavailable. OAuth cannot start until it is configured.");
    const key = teamsClientKey(); if (!key) throw new Error("Microsoft Teams setup is incomplete. A workspace Teams connector client must be registered before OAuth can start.");
    const request = getRequest(); if (!request) throw new Error("Connection must start from the app.");
    const url = new URL(request.url); const sandboxHost = url.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
    const returnUrl = new URL("/api/oauth/meetings/return", sandboxHost ? `https://${sandboxHost}` : url.origin).toString();
    const subject = gatewaySubject(context.userId, data.companyId);
    const { createCompanyMeetingOAuthState } = await import("./companyMeetingConnections.server");
    const state = await createCompanyMeetingOAuthState({ companyId: data.companyId, userId: context.userId, gatewaySubject: subject });
    const { authorizeAppUserOAuth } = await import("@/integrations/lovable/appUserConnector");
    const { authorizationUrl } = await authorizeAppUserOAuth({ gatewayBaseUrl: GATEWAY, connectorId: "microsoft_teams", appUserId: subject, clientAPIKey: key, returnUrl, credentialsConfiguration: { scopes: TEAMS_SCOPES, domain_hint: "organizations", prompt: "select_account" } });
    return { authorizationUrl, state };
  });

export const completeSalesMeetingConnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: companySchema, state: z.string().uuid(), code: z.string().min(1).max(2000) }).parse(input))
  .handler(async ({ data, context }) => {
    if (await hostScope(context, data.companyId) === "none") throw new Error("Only an authorized meeting host can connect an account.");
    if (!process.env['APP_USER_CONNECTION_KEY_SECRET']) throw new Error("Secure host-credential storage is unavailable. Complete it before connecting.");
    const { exchangeAppUserOAuthCode, callAsAppUser } = await import("@/integrations/lovable/appUserConnector");
    const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode(GATEWAY, data.code);
    if (connectorId !== "microsoft_teams") throw new Error("Connection returned the wrong provider.");
    const { consumeCompanyMeetingOAuthState, saveCompanyMeetingConnection } = await import("./companyMeetingConnections.server");
    const subject = await consumeCompanyMeetingOAuthState(data.state, data.companyId, context.userId);
    const response = await callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey, connectorId, path: "/me?$select=id,displayName,mail,userPrincipalName", requiredScopes: TEAMS_SCOPES });
    if (!response.ok) { const body = await response.text(); throw new Error(`Microsoft account verification failed [${response.status}]: ${body.slice(0, 300)}`); }
    const profile = await response.json(); const accountLabel = profile.displayName || profile.mail || profile.userPrincipalName || "Microsoft Teams host";
    await saveCompanyMeetingConnection({ companyId: data.companyId, userId: context.userId, provider: "microsoft_teams", gatewaySubject: subject, key: connectionAPIKey, accountLabel });
    return { ok: true, accountLabel };
  });

export const disconnectSalesMeetingHost = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => ({ companyId: companySchema.parse((input as { companyId: string }).companyId) }))
  .handler(async ({ data, context }) => {
    if (await hostScope(context, data.companyId) === "none") throw new Error("Only an authorized meeting host can disconnect an account.");
    const { getCompanyMeetingConnection, deleteCompanyMeetingConnection } = await import("./companyMeetingConnections.server");
    const connection = await getCompanyMeetingConnection(data.companyId, context.userId, "microsoft_teams");
    if (connection) { const { disconnectAppUser } = await import("@/integrations/lovable/appUserConnector"); await disconnectAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: connection.key, connectorId: "microsoft_teams" }); }
    await deleteCompanyMeetingConnection(data.companyId, context.userId, "microsoft_teams"); return { ok: true };
  });

async function createTeamsMeeting(context: { userId: string }, companyId: string, payload: ProviderMeetingPayload) {
  const { getCompanyMeetingConnection, markCompanyMeetingReconnect } = await import("./companyMeetingConnections.server");
  const connection = await getCompanyMeetingConnection(companyId, context.userId, "microsoft_teams");
  if (!connection) throw new Error("Connect your own Microsoft Teams host account for this company first.");
  const { callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
  const response = await callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: connection.key, connectorId: "microsoft_teams", path: "/me/onlineMeetings", requiredScopes: TEAMS_SCOPES, init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject: payload.title, startDateTime: payload.starts_at, endDateTime: payload.ends_at }) } });
  if (await appUserReconnectRequired(response)) { await markCompanyMeetingReconnect(companyId, context.userId, "microsoft_teams"); throw new Error("RECONNECT: Your Teams host access needs to be renewed for this company."); }
  if (!response.ok) { const body = await response.text(); throw new Error(`Teams meeting creation failed [${response.status}]: ${body.slice(0, 400)}`); }
  const created = await response.json();
  if (typeof created.id !== "string" || typeof created.joinWebUrl !== "string" || !created.joinWebUrl.startsWith("https://")) throw new Error("Teams did not return a verified meeting ID and HTTPS join link. No meeting was saved.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row, error } = await supabaseAdmin.rpc("create_provider_sales_meeting", { _host: context.userId, _company: companyId, _payload: { ...payload, provider: "microsoft_teams", provider_meeting_id: created.id, join_url: created.joinWebUrl } as unknown as Json });
  if (error || !row) throw new Error(error?.message ?? "The provider meeting was created but could not be saved. Do not retry until you check the host calendar.");
  return row as unknown as SalesMeetingWorkspace["meetings"][number];
}

export const createSalesMeeting = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: companySchema, meeting: meetingSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const input = data.meeting as SalesMeetingInput; const errors = validateSalesMeeting(input); if (errors.length) throw new Error(errors[0]);
    await authorizeHost(context, data.companyId, input);
    const payload = { title: input.title.trim(), starts_at: zonedTimeToUtc(input.date, input.start_time, input.timezone), ends_at: zonedTimeToUtc(input.date, input.end_time, input.timezone), timezone: input.timezone, agenda: input.agenda, audience_type: input.audience_type, team_id: input.audience_type === "team" ? input.team_id : null, member_ids: input.audience_type === "members" ? input.member_ids : [] };
    if (input.provider === "manual") {
      const { data: row, error } = await context.supabase.rpc("create_manual_sales_meeting", { _company: data.companyId, _payload: { ...payload, join_url: input.manual_url } as unknown as Json });
      if (error || !row) throw new Error(error?.message ?? "Manual meeting could not be saved"); return { meeting: row, published: false };
    }
    const meeting = await createTeamsMeeting(context, data.companyId, payload); return { meeting, published: false };
  });

export const createInstantSalesMeeting = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: companySchema, title: z.string().trim().min(1).max(160), timezone: z.string().max(100), agenda: z.string().max(4000), ...audienceSchema.shape }).parse(input))
  .handler(async ({ data, context }) => {
    await authorizeHost(context, data.companyId, data);
    if (!isValidMeetingTimeZone(data.timezone)) throw new Error("Enter a valid IANA timezone.");
    const start = new Date(); const end = new Date(start.getTime() + 60 * 60 * 1000);
    const payload = { title: data.title, starts_at: start.toISOString(), ends_at: end.toISOString(), timezone: data.timezone, agenda: data.agenda, audience_type: data.audience_type, team_id: data.audience_type === "team" ? data.team_id : null, member_ids: data.audience_type === "members" ? data.member_ids : [] };
    const meeting = await createTeamsMeeting(context, data.companyId, payload);
    const { data: published, error } = await context.supabase.rpc("publish_sales_meeting", { _meeting: meeting.id });
    if (error) throw new Error(`The real Teams meeting was created and saved as a draft, but publishing failed: ${error.message}`);
    return { meeting: published, published: true };
  });

export const publishSalesMeeting = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: companySchema, meetingId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.rpc("publish_sales_meeting", { _meeting: data.meetingId });
    if (error || !row || row.company_id !== data.companyId) throw new Error(error?.message ?? "Meeting could not be published"); return { meeting: row, published: true };
  });
