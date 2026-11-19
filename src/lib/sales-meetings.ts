import type { DailyPlanAudience, DailyPlanMember, DailyPlanTeam } from "./daily-plan";

export type MeetingProvider = "microsoft_teams" | "zoom" | "manual";
export type SalesMeetingInput = {
  provider: MeetingProvider;
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  timezone: string;
  agenda: string;
  audience_type: DailyPlanAudience;
  team_id: string | null;
  member_ids: string[];
  manual_url: string;
};
export type SalesMeeting = {
  id: string; company_id: string; host_user_id: string; provider: MeetingProvider;
  provider_meeting_id: string | null; join_url: string; title: string; starts_at: string; ends_at: string;
  timezone: string; agenda: string; status: "draft" | "published"; audience_type: DailyPlanAudience;
  team_id: string | null; member_ids: string[]; created_at: string; updated_at: string;
};
export type MeetingProviderStatus = {
  provider: Exclude<MeetingProvider, "manual"> | "google_meet"; configured: boolean; connected: boolean; accountLabel: string | null;
  reconnectRequired: boolean; message: string;
};
export type SalesMeetingWorkspace = {
  currentUserId: string; manageScope: "company" | "managed_teams" | "none"; encryptionReady: boolean;
  members: DailyPlanMember[]; teams: DailyPlanTeam[]; meetings: SalesMeeting[];
  recipients: { meeting_id: string; user_id: string }[]; providers: MeetingProviderStatus[];
};

export function isValidMeetingTimeZone(value: string) {
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(); return true; } catch { return false; }
}

function localParts(value: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(value);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
}

/** Convert a wall-clock time in an IANA zone to UTC and reject nonexistent local times. */
export function zonedTimeToUtc(date: string, time: string, timezone: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || !isValidMeetingTimeZone(timezone)) throw new Error("Enter a valid date, time and timezone.");
  const [year, month, day] = date.split("-").map(Number);
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  if (hour > 23 || minute > 59) throw new Error("Enter a valid meeting time.");
  const desired = Date.UTC(year!, month! - 1, day!, hour, minute);
  if (new Date(desired).toISOString().slice(0, 10) !== date) throw new Error("Enter a valid meeting date.");
  let guess = desired;
  for (let index = 0; index < 3; index += 1) guess += desired - localParts(new Date(guess), timezone);
  if (localParts(new Date(guess), timezone) !== desired) throw new Error("That local time does not exist in the selected timezone.");
  return new Date(guess).toISOString();
}

export function validManualMeetingUrl(value: string) {
  try { const url = new URL(value); return url.protocol === "https:" && !!url.hostname && value.length <= 2048; } catch { return false; }
}

export function validateSalesMeeting(input: SalesMeetingInput) {
  const errors: string[] = [];
  if (!input.title.trim() || input.title.trim().length > 160) errors.push("Enter a meeting title of 160 characters or fewer.");
  if (input.agenda.length > 4000) errors.push("Keep the agenda to 4,000 characters or fewer.");
  if (input.audience_type === "team" && !input.team_id) errors.push("Choose a team.");
  if (input.audience_type === "members" && input.member_ids.length === 0) errors.push("Select at least one teammate.");
  if (input.provider === "manual" && !validManualMeetingUrl(input.manual_url)) errors.push("Manual links must be a complete HTTPS URL.");
  if (input.provider === "zoom" && input.agenda.length > 2000) errors.push("Zoom agendas must be 2,000 characters or fewer.");
  try {
    const start = zonedTimeToUtc(input.date, input.start_time, input.timezone);
    const end = zonedTimeToUtc(input.date, input.end_time, input.timezone);
    if (Date.parse(end) <= Date.parse(start)) errors.push("End time must be after start time.");
  } catch (cause) { errors.push(cause instanceof Error ? cause.message : "Enter a valid schedule."); }
  return errors;
}

export function meetingProviderLabel(provider: MeetingProvider | "google_meet") {
  return provider === "microsoft_teams" ? "Microsoft Teams" : provider === "zoom" ? "Zoom" : provider === "google_meet" ? "Google Meet" : "Manual link";
}

export function safeMeetingAuthorizationUrl(provider: "microsoft_teams" | "zoom", value: string) {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("The provider returned an invalid authorization address."); }
  const zoom = provider === "zoom" && url.origin === "https://zoom.us" && url.pathname === "/oauth/authorize";
  const teams = provider === "microsoft_teams" && url.protocol === "https:" && (url.hostname === "login.microsoftonline.com" || url.hostname === "connector-gateway.lovable.dev");
  if (!zoom && !teams) throw new Error("The provider returned an unrecognized authorization address. Nothing was opened.");
  return url.toString();
}

/** Safe host-connection guidance from provider codes; never echoes provider descriptions or credentials. */
export function meetingConnectError(failure: unknown, provider: "microsoft_teams" | "zoom" = "microsoft_teams") {
  const raw = failure instanceof Error ? failure.message : String(failure ?? "");
  const code = raw.replace(/^MEETING_OAUTH:/, "").toLowerCase();
  if (provider === "zoom") {
    if (code.includes("closed before")) return "The connection window closed before Zoom finished. No host account was saved.";
    if (code.includes("access_denied")) return "Zoom access was denied or cancelled. No host account was saved.";
    if (code.includes("redirect_uri") || code.includes("4709")) return `Zoom does not recognize the callback. Register ${"https://newlook.stormbuddy.co/api/oauth/meetings/return"} as the OAuth redirect URL and in the OAuth allow list. No host account was saved.`;
    if (code.includes("invalid_client") || code.includes("4702") || code.includes("4704") || code.includes("4706")) return "Zoom rejected the app credentials. The owner must check ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET in Project Settings → Secrets. No host account was saved.";
    if (code.includes("invalid_grant") || code.includes("4733") || code.includes("4734")) return "The Zoom authorization expired or was already used. Start Connect Zoom again. No new host account was saved.";
    if (raw.startsWith("ZOOM_SCOPE:") || raw.startsWith("RECONNECT:")) return raw;
    if (raw && !raw.startsWith("MEETING_OAUTH:") && !raw.startsWith("ZOOM_PROVIDER:")) return raw;
    return "Zoom could not connect this host account. No host account was saved.";
  }
  if (code.includes("aadsts65001") || code.includes("consent_required") || code.includes("admin")) return "Microsoft requires administrator approval for this app in your organization. Your Microsoft 365 administrator must grant consent for OnlineMeetings.ReadWrite, then connect again. No host account was saved.";
  if (code.includes("aadsts50194")) return "The Microsoft app is single-tenant. The workspace Teams client needs the exact tenant ID, or the app must allow other organizations. No host account was saved.";
  if (code.includes("redirect_uri")) return "Microsoft does not recognize the callback. The Microsoft app owner must register https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback. No host account was saved.";
  if (code.includes("access_denied")) return "Microsoft denied the connection (cancelled, or not allowed for this account). Personal Microsoft accounts cannot host Teams meetings. No host account was saved.";
  if (code.includes("closed before")) return "The connection window closed before Microsoft finished. No host account was saved.";
  return raw && !raw.startsWith("MEETING_OAUTH:") ? raw : "Microsoft could not connect this host account. No host account was saved.";
}

/** Host plus explicitly assigned recipients only; managers do not turn company visibility into an assignment. */
export function meetingAssignedToUser(meeting: SalesMeeting, recipients: { meeting_id: string; user_id: string }[], userId: string) {
  return meeting.host_user_id === userId || recipients.some((row) => row.meeting_id === meeting.id && row.user_id === userId);
}

export function meetingsForBriefing(meetings: SalesMeeting[], recipients: { meeting_id: string; user_id: string }[], userId: string, now: Date) {
  const current = now.getTime();
  return meetings.filter((meeting) => {
    const start = Date.parse(meeting.starts_at); const end = Date.parse(meeting.ends_at);
    return meeting.status === "published" && meetingAssignedToUser(meeting, recipients, userId) && Number.isFinite(start) && Number.isFinite(end) && start <= current + 24 * 60 * 60 * 1000 && end >= current - 60 * 60 * 1000;
  }).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}
