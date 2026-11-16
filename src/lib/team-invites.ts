import { hasAccess } from "./billing-bridge";

export const TEAM_INVITE_ROLES = ["owner", "sales_manager", "sales", "pm", "office", "crew", "admin"] as const;
export type TeamInviteRole = (typeof TEAM_INVITE_ROLES)[number];
export type TeamDeliveryStatus = "not_sent" | "sent" | "suppressed" | "failed";

/** Company access is role-gated; saved record-permission overrides never grant member administration. */
export function canManageCompanyMembers(role: string): boolean {
  return role === "owner" || role === "admin";
}

/** Hide invitation controls in a sales/crew layout even when an owner is previewing that layout. */
export function canShowTeamInviteAction(actualRole: string, displayedRole: string): boolean {
  return canManageCompanyMembers(actualRole) && canManageCompanyMembers(displayedRole);
}

export interface TeamInvite {
  code: string;
  email: string | null;
  role: string;
  expires_at: string;
  created_at: string;
  used_at: string | null;
  revoked_at: string | null;
  last_sent_at: string | null;
  delivery_status: TeamDeliveryStatus;
  delivery_note: string;
}

export interface TeamOverview {
  companyId: string;
  isSandbox: boolean;
  canManage: boolean;
  members: Array<{ user_id: string; role: string; name: string; email: string; created_at: string }>;
  invites: TeamInvite[];
  seatLimit: number | null;
  entitlementSource: "billing" | "not_synced" | "sandbox";
}

export function normalizeTeamEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function validTeamEmail(value: string): boolean {
  const email = normalizeTeamEmail(value);
  return email.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** 256 bits of server-generated randomness; the database accepts this exact format. */
export function newTeamInviteCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export function teamInviteStatus(invite: Pick<TeamInvite, "used_at" | "revoked_at" | "expires_at">, now = new Date()): "accepted" | "revoked" | "expired" | "pending" {
  if (invite.used_at) return "accepted";
  if (invite.revoked_at) return "revoked";
  if (Date.parse(invite.expires_at) <= now.getTime()) return "expired";
  return "pending";
}

export function usableSeatLimit(rows: Array<{ environment: string; status: string; product_area: string; seat_limit: number; current_period_end: string | null }>, now = Date.now()): number | null {
  const limits = rows.filter((row) => row.environment === "live" && row.product_area === "crm" && hasAccess(row.status, row.current_period_end, now)).map((row) => row.seat_limit);
  return limits.length ? Math.max(...limits) : null;
}

export function workspaceSeatLimit(rows: Array<{ environment: string; status: string; product_area: string; seat_limit: number; current_period_end: string | null }>, isSandbox: boolean, now = Date.now()): number | null {
  return isSandbox ? null : usableSeatLimit(rows, now);
}

export function pendingSeatReservations(invites: TeamInvite[], now = new Date()): number {
  return invites.filter((invite) => teamInviteStatus(invite, now) === "pending").length;
}

export function deliveryLabel(status: TeamDeliveryStatus): string {
  if (status === "sent") return "Email accepted by sender";
  if (status === "suppressed") return "Email blocked by recipient preference";
  if (status === "failed") return "Email not sent";
  return "Email not attempted";
}

/** A safe, actionable explanation without exposing provider responses or credentials. */
export function teamInviteFailureNote(error: unknown): string {
  const failure = typeof error === "object" && error !== null
    ? error as { code?: unknown; status?: unknown }
    : {};
  if (failure.code === "domain_not_verified") {
    return "Invitation saved, but StormBuddy email is unavailable because the sender domain needs repair. Copy the invitation link and send it through your usual email, or resend after the domain is repaired.";
  }
  if (failure.code === "emails_disabled") {
    return "Invitation saved, but StormBuddy email is currently disabled. Copy the invitation link and send it through your usual email, or resend after email is re-enabled.";
  }
  if (failure.code === "rate_limited" || failure.status === 429) {
    return "Invitation saved, but the email sending limit was reached. Wait before resending, or copy the invitation link and send it through your usual email.";
  }
  return "Invitation saved, but the configured sender did not accept the email. Share the invitation link directly or repair email setup before resending.";
}

/** True when the invite was rejected only because the wrong account is signed in. */
export function teamInviteNeedsDifferentAccount(message: string): boolean {
  return /email address that received this invitation|already belongs to a different sandbox/i.test(message);
}

/** One canonical acceptance link shape shared by email and the Copy link buttons. */
export const PUBLIC_APP_ORIGIN = "https://newlook.stormbuddy.co";

/** Shared links must never carry the dev/preview host the request happened to arrive on. */
export function publicInviteOrigin(_requestOrigin?: string): string {
  return PUBLIC_APP_ORIGIN;
}

export function teamInviteLink(code: string): string {
  return new URL(`/team-invite/${code.toUpperCase()}`, PUBLIC_APP_ORIGIN).toString();
}
