import { createHash } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json, Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dailyPlanManageScope } from "./daily-plan";
import { isValidMeetingTimeZone, meetingProviderLabel, validateSalesMeeting, zonedTimeToUtc, type SalesMeetingInput, type SalesMeetingWorkspace } from "./sales-meetings";
import { parseZoomTokenBundle, serializeZoomTokenBundle, zoomAuthorizationUrl, zoomTokenNeedsRefresh, type ZoomCredentials } from "./zoom";

const GATEWAY = "https://connector-gateway.lovable.dev";
const TEAMS_SCOPES = ["openid", "profile", "email", "offline_access", "User.Read", "OnlineMeetings.ReadWrite"];
type HostProvider = "microsoft_teams" | "zoom";
type RpcContext = { supabase: SupabaseClient<Database> };
type ProviderMeetingPayload = { title: string; starts_at: string; ends_at: string; timezone: string; agenda: string; audience_type: string; team_id: string | null; member_ids: string[] };
const companySchema = z.string().uuid();
const providerSchema = z.enum(["microsoft_teams", "zoom"]);
const audienceSchema = z.object({ audience_type: z.enum(["company", "team", "members"]), team_id: z.string().uuid().nullable(), member_ids: z.array(z.string().uuid()).max(500) });
const meetingSchema = audienceSchema.extend({ provider: z.enum(["microsoft_teams", "zoom", "manual"]), title: z.string().max(160), date: z.string(), start_time: z.string(), end_time: z.string(), timezone: z.string().max(100), agenda: z.string().max(4000), manual_url: z.string().max(2048) });

function gatewaySubject(userId: string, companyId: string, provider: HostProvider) {
  const hex = createHash("sha256").update(`stormbuddy-sales-meeting:${userId}:${companyId}:${provider}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function meetingReturnUrl(request: Request) {
  const url = new URL(request.url);
  const forwarded = url.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
  const sandboxHost = forwarded && /^[a-z0-9.-]+$/i.test(forwarded) ? forwarded : null;
  return new URL("/api/oauth/meetings/return", sandboxHost ? `https://${sandboxHost}` : url.origin).toString();
}

async function hostScope(context: RpcContext, companyId: string) {
  const { data, error } = await context.supabase.rpc("sales_meeting_host_scope", { _company: companyId });
  if (error) throw new Error("Meeting host access could not be verified"); return String(data ?? "none");
}
async function authorizeHost(context: RpcContext, companyId: string, input: { audience_type: string; team_id: string | null }) {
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
    const teamsKey = process.env['MICROSOFT_TEAMS_APP_USER_CONNECTOR_CLIENT_API_KEY'];
    const zoomConfigured = !!(process.env['ZOOM_CLIENT_ID'] && process.env['ZOOM_CLIENT_SECRET']);
    const teamsConnection = connectionResult.find((row) => row.provider === "microsoft_teams");
    const zoomConnection = connectionResult.find((row) => row.provider === "zoom");
    return {
      currentUserId: context.userId, manageScope, encryptionReady: !!process.env['APP_USER_CONNECTION_KEY_SECRET'],
      members: members.map((member) => ({ user_id: member.user_id, role: member.role, name: profiles?.find((profile) => profile.id === member.user_id)?.display_name || profiles?.find((profile) => profile.id === member.user_id)?.email || "Team member" })),
      teams: teamResult.data ?? [], meetings, recipients: recipientRows ?? [],
      providers: [
        { provider: "microsoft_teams" as const, configured: !!teamsKey, connected: !!teamsConnection, accountLabel: teamsConnection?.account_label ?? null, reconnectRequired: !!teamsConnection?.reconnect_required, message: teamsKey ? "Connect a Microsoft work or school account with OnlineMeetings.ReadWrite. Outlook mail permission alone is not enough." : "Setup required: no Microsoft Teams App User Connector client is registered in this workspace." },
        { provider: "google_meet" as const, configured: false, connected: false, accountLabel: null, reconnectRequired: false, message: "Setup required: Google Meet hosting needs a workspace Google Calendar App User Connector client, which is not registered. Gmail email access does not include calendar or Meet permission." },
        { provider: "zoom" as const, configured: zoomConfigured, connected: !!zoomConnection, accountLabel: zoomConnection?.account_label ?? null, reconnectRequired: !!zoomConnection?.reconnect_required, message: zoomConfigured ? "Connect your own Zoom account. Only your user profile and permission to create your meetings are requested." : "Setup required: the owner must configure a Zoom General OAuth app and save its client credentials in Project Settings → Secrets." },
      ],
    };
  });

export const startSalesMeetingConnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: companySchema, provider: providerSchema.default("microsoft_teams") }).parse(input))
  .handler(async ({ data, context }) => {
    if (await hostScope(context, data.companyId) === "none") throw new Error("Only an authorized meeting host can connect an account.");
    if (!process.env['APP_USER_CONNECTION_KEY_SECRET']) throw new Error("Secure host-credential storage is unavailable. OAuth cannot start until it is configured.");
    const request = getRequest(); if (!request) throw new Error("Connection must start from the app.");
    const returnUrl = meetingReturnUrl(request);
    const zoomClientId = data.provider === "zoom" ? process.env['ZOOM_CLIENT_ID'] : null;
    const zoomClientSecret = data.provider === "zoom" ? process.env['ZOOM_CLIENT_SECRET'] : null;
    if (data.provider === "zoom" && (!zoomClientId || !zoomClientSecret)) throw new Error("Zoom setup is incomplete. The owner must save ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET in Project Settings → Secrets.");
    const key = data.provider === "microsoft_teams" ? process.env['MICROSOFT_TEAMS_APP_USER_CONNECTOR_CLIENT_API_KEY'] : null;
    if (data.provider === "microsoft_teams" && !key) throw new Error("Microsoft Teams setup is incomplete. A workspace Teams connector client must be registered before OAuth can start.");
    const subject = gatewaySubject(context.userId, data.companyId, data.provider);
    const { createCompanyMeetingOAuthState } = await import("./companyMeetingConnections.server");
    const state = await createCompanyMeetingOAuthState({ companyId: data.companyId, userId: context.userId, provider: data.provider, gatewaySubject: subject });
    if (data.provider === "zoom") return { authorizationUrl: zoomAuthorizationUrl({ clientId: zoomClientId!, redirectUri: returnUrl, state }), state };
    const { authorizeAppUserOAuth } = await import("@/integrations/lovable/appUserConnector");
    const { authorizationUrl } = await authorizeAppUserOAuth({ gatewayBaseUrl: GATEWAY, connectorId: "microsoft_teams", appUserId: subject, clientAPIKey: key!, returnUrl, credentialsConfiguration: { scopes: TEAMS_SCOPES, domain_hint: "organizations", prompt: "select_account" } });
    return { authorizationUrl, state };
  });

export const completeSalesMeetingConnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: companySchema, provider: providerSchema.default("microsoft_teams"), state: z.string().uuid(), code: z.string().min(1).max(2000) }).parse(input))
  .handler(async ({ data, context }) => {
    if (await hostScope(context, data.companyId) === "none") throw new Error("Only an authorized meeting host can connect an account.");
    if (!process.env['APP_USER_CONNECTION_KEY_SECRET']) throw new Error("Secure host-credential storage is unavailable. Complete it before connecting.");
    const { consumeCompanyMeetingOAuthState, saveCompanyMeetingConnection } = await import("./companyMeetingConnections.server");
    const subject = await consumeCompanyMeetingOAuthState(data.state, data.companyId, context.userId, data.provider);
    if (data.provider === "zoom") {
      const clientId = process.env['ZOOM_CLIENT_ID']; const clientSecret = process.env['ZOOM_CLIENT_SECRET'];
      if (!clientId || !clientSecret) throw new Error("Zoom setup is incomplete. The owner must save both Zoom client credentials before connecting.");
      const request = getRequest(); if (!request) throw new Error("Connection must finish in the app.");
      const zoom = await import("./zoom.server");
      const tokens = await zoom.exchangeZoomAuthorizationCode({ clientId, clientSecret }, data.code, meetingReturnUrl(request));
      const accountLabel = await zoom.verifyZoomHost(tokens);
      await saveCompanyMeetingConnection({ companyId: data.companyId, userId: context.userId, provider: "zoom", gatewaySubject: subject, key: serializeZoomTokenBundle(tokens), accountLabel });
      return { ok: true, accountLabel };
    }
    const { exchangeAppUserOAuthCode, callAsAppUser } = await import("@/integrations/lovable/appUserConnector");
    const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode(GATEWAY, data.code);
    if (connectorId !== "microsoft_teams") throw new Error("Connection returned the wrong provider.");
    const response = await callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey, connectorId, path: "/me?$select=id,displayName,mail,userPrincipalName", requiredScopes: TEAMS_SCOPES });
    if (!response.ok) { const body = await response.text(); throw new Error(`Microsoft account verification failed [${response.status}]: ${body.slice(0, 300)}`); }
    const profile = await response.json(); const accountLabel = profile.displayName || profile.mail || profile.userPrincipalName || "Microsoft Teams host";
    await saveCompanyMeetingConnection({ companyId: data.companyId, userId: context.userId, provider: "microsoft_teams", gatewaySubject: subject, key: connectionAPIKey, accountLabel });
    return { ok: true, accountLabel };
  });

export const disconnectSalesMeetingHost = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: companySchema, provider: providerSchema.default("microsoft_teams") }).parse(input))
  .handler(async ({ data, context }) => {
    if (await hostScope(context, data.companyId) === "none") throw new Error("Only an authorized meeting host can disconnect an account.");
    const { getCompanyMeetingConnection, deleteCompanyMeetingConnection } = await import("./companyMeetingConnections.server");
    const connection = await getCompanyMeetingConnection(data.companyId, context.userId, data.provider);
    if (data.provider === "zoom") {
      if (connection) {
        const clientId = process.env['ZOOM_CLIENT_ID']; const clientSecret = process.env['ZOOM_CLIENT_SECRET'];
        if (!clientId || !clientSecret) throw new Error("Zoom app credentials are missing, so provider revocation could not be attempted. The connection was kept.");
        const zoom = await import("./zoom.server");
        try {
          let tokens = parseZoomTokenBundle(connection.key);
          if (zoomTokenNeedsRefresh(tokens)) tokens = await zoom.refreshZoomAccessToken({ clientId, clientSecret }, tokens.refreshToken);
          await zoom.revokeZoomAccessToken({ clientId, clientSecret }, tokens.accessToken);
        } catch (cause) {
          const alreadyInvalid = zoom.zoomReconnectRequired(cause) || (cause instanceof Error && cause.message.startsWith("RECONNECT:"));
          if (!alreadyInvalid) {
            if (cause instanceof zoom.ZoomRequestError) throw new Error(`Zoom revocation failed [${cause.status}]: ${cause.providerCode}. The connection was kept.`);
            throw new Error("Zoom could not confirm access revocation. The connection was kept; try again.");
          }
          await deleteCompanyMeetingConnection(data.companyId, context.userId, "zoom");
          return { ok: true, providerRevoked: false };
        }
      }
      await deleteCompanyMeetingConnection(data.companyId, context.userId, "zoom");
      return { ok: true, providerRevoked: !!connection };
    }
    if (connection) { const { disconnectAppUser } = await import("@/integrations/lovable/appUserConnector"); await disconnectAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: connection.key, connectorId: "microsoft_teams" }); }
    await deleteCompanyMeetingConnection(data.companyId, context.userId, "microsoft_teams"); return { ok: true, providerRevoked: !!connection };
  });

async function saveProviderMeeting(context: { userId: string }, companyId: string, payload: ProviderMeetingPayload, provider: HostProvider, providerMeetingId: string, joinUrl: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row, error } = await supabaseAdmin.rpc("create_provider_sales_meeting", { _host: context.userId, _company: companyId, _payload: { ...payload, provider, provider_meeting_id: providerMeetingId, join_url: joinUrl } as unknown as Json });
  if (error || !row) throw new Error(error?.message ?? `The ${meetingProviderLabel(provider)} meeting was created but could not be saved. Check the host account before retrying.`);
  return row as unknown as SalesMeetingWorkspace["meetings"][number];
}

async function createTeamsMeeting(context: { userId: string }, companyId: string, payload: ProviderMeetingPayload) {
  const { getCompanyMeetingConnection, markCompanyMeetingReconnect } = await import("./companyMeetingConnections.server");
  const connection = await getCompanyMeetingConnection(companyId, context.userId, "microsoft_teams");
  if (!connection || connection.reconnectRequired) throw new Error("RECONNECT: Connect your own Microsoft Teams host account for this company first.");
  const { callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
  const response = await callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: connection.key, connectorId: "microsoft_teams", path: "/me/onlineMeetings", requiredScopes: TEAMS_SCOPES, init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject: payload.title, startDateTime: payload.starts_at, endDateTime: payload.ends_at }) } });
  if (await appUserReconnectRequired(response)) { await markCompanyMeetingReconnect(companyId, context.userId, "microsoft_teams"); throw new Error("RECONNECT: Your Teams host access needs to be renewed for this company."); }
  if (!response.ok) { const body = await response.text(); throw new Error(`Teams meeting creation failed [${response.status}]: ${body.slice(0, 400)}`); }
  const created = await response.json();
  if (typeof created.id !== "string" || typeof created.joinWebUrl !== "string" || !created.joinWebUrl.startsWith("https://")) throw new Error("Teams did not return a verified meeting ID and HTTPS join link. No meeting was saved.");
  return saveProviderMeeting(context, companyId, payload, "microsoft_teams", created.id, created.joinWebUrl);
}

async function createZoomMeeting(context: { userId: string }, companyId: string, payload: ProviderMeetingPayload, credentials: ZoomCredentials) {
  const { getCompanyMeetingConnection, saveCompanyMeetingConnection, markCompanyMeetingReconnect } = await import("./companyMeetingConnections.server");
  const connection = await getCompanyMeetingConnection(companyId, context.userId, "zoom");
  if (!connection || connection.reconnectRequired) throw new Error("RECONNECT: Connect your own Zoom host account for this company first.");
  const zoom = await import("./zoom.server");
  let tokens = parseZoomTokenBundle(connection.key);
  if (zoomTokenNeedsRefresh(tokens)) {
    try {
      tokens = await zoom.refreshZoomAccessToken(credentials, tokens.refreshToken);
      await saveCompanyMeetingConnection({ companyId, userId: context.userId, provider: "zoom", gatewaySubject: connection.gatewaySubject, key: serializeZoomTokenBundle(tokens), accountLabel: connection.accountLabel });
    } catch (cause) {
      if (zoom.zoomReconnectRequired(cause) || (cause instanceof Error && cause.message.startsWith("ZOOM_SCOPE:"))) {
        await markCompanyMeetingReconnect(companyId, context.userId, "zoom");
        throw new Error("RECONNECT: Your Zoom host access needs to be renewed for this company.");
      }
      throw new Error("Zoom credentials could not be refreshed. No meeting was requested; try again.");
    }
  }
  try {
    const created = await zoom.createZoomApiMeeting(tokens, payload);
    return await saveProviderMeeting(context, companyId, payload, "zoom", created.id, created.joinUrl);
  } catch (cause) {
    if (zoom.zoomReconnectRequired(cause)) {
      await markCompanyMeetingReconnect(companyId, context.userId, "zoom");
      throw new Error("RECONNECT: Your Zoom host access needs to be renewed for this company.");
    }
    if (cause instanceof zoom.ZoomRequestError) throw new Error(`Zoom meeting creation failed [${cause.status}]: ${cause.providerCode}. No meeting was confirmed; check Zoom before retrying.`);
    throw cause;
  }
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
    if (input.provider === "zoom") {
      const clientId = process.env['ZOOM_CLIENT_ID']; const clientSecret = process.env['ZOOM_CLIENT_SECRET'];
      if (!clientId || !clientSecret) throw new Error("Zoom app credentials are not configured.");
      const meeting = await createZoomMeeting(context, data.companyId, payload, { clientId, clientSecret }); return { meeting, published: false };
    }
    const meeting = await createTeamsMeeting(context, data.companyId, payload); return { meeting, published: false };
  });

export const createInstantSalesMeeting = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: companySchema, provider: providerSchema.default("microsoft_teams"), title: z.string().trim().min(1).max(160), timezone: z.string().max(100), agenda: z.string().max(4000), ...audienceSchema.shape }).parse(input))
  .handler(async ({ data, context }) => {
    await authorizeHost(context, data.companyId, data);
    if (!isValidMeetingTimeZone(data.timezone)) throw new Error("Enter a valid IANA timezone.");
    if (data.provider === "zoom" && data.agenda.length > 2000) throw new Error("Zoom agendas must be 2,000 characters or fewer.");
    const start = new Date(); const end = new Date(start.getTime() + 60 * 60 * 1000);
    const payload = { title: data.title, starts_at: start.toISOString(), ends_at: end.toISOString(), timezone: data.timezone, agenda: data.agenda, audience_type: data.audience_type, team_id: data.audience_type === "team" ? data.team_id : null, member_ids: data.audience_type === "members" ? data.member_ids : [] };
    const meeting = data.provider === "zoom"
      ? await (async () => {
        const clientId = process.env['ZOOM_CLIENT_ID']; const clientSecret = process.env['ZOOM_CLIENT_SECRET'];
        if (!clientId || !clientSecret) throw new Error("Zoom app credentials are not configured.");
        return createZoomMeeting(context, data.companyId, payload, { clientId, clientSecret });
      })()
      : await createTeamsMeeting(context, data.companyId, payload);
    const { data: published, error } = await context.supabase.rpc("publish_sales_meeting", { _meeting: meeting.id });
    if (error) throw new Error(`The real ${meetingProviderLabel(data.provider)} meeting was created and saved as a draft, but publishing failed: ${error.message}`);
    return { meeting: published, published: true };
  });

export const publishSalesMeeting = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: companySchema, meetingId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.rpc("publish_sales_meeting", { _meeting: data.meetingId });
    if (error || !row || row.company_id !== data.companyId) throw new Error(error?.message ?? "Meeting could not be published"); return { meeting: row, published: true };
  });
