import { PUBLIC_APP_ORIGIN } from './team-invites';

export type PlatformRole = 'super_admin' | 'partner';

/** Shared administrator invitations always open the canonical public app, never a local/preview host. */
export function platformInviteLink(token: string) {
  return new URL(`/admin-invite/${token}`, PUBLIC_APP_ORIGIN).toString();
}
export function canReadPlatform(role: string | null | undefined) { return role === 'super_admin' || role === 'partner'; }
export function canManagePlatform(role: string | null | undefined) { return role === 'super_admin'; }
export function canOpenPlatformCrm(role: string | null | undefined) { return canManagePlatform(role); }

/** Server-side guard for platform-private diagnostics; company owner/admin roles never satisfy it. */
export async function requirePlatformSuperAdmin(context: { supabase: any }) {
  const { data, error } = await context.supabase.rpc('is_super_admin');
  if (error || data !== true) throw new Error('Platform Super Admin access required');
}

export function summarizeStatuses(rows: { status: string }[]) {
  return rows.reduce<Record<string, number>>((counts, row) => { counts[row.status] = (counts[row.status] ?? 0) + 1; return counts; }, {});
}

/** Platform-only partners belong in administration, not company activation. */
export function signedInDestination(requested: string, platformRole: string | null | undefined, companyCount: number) {
  if (requested !== '/dashboard') return requested;
  return companyCount === 0 && canReadPlatform(platformRole) ? '/super-admin' : requested;
}

export type InviteStatus = 'accepted' | 'revoked' | 'expired' | 'pending';
export function platformInviteStatus(invite: { accepted_at: string | null; revoked_at: string | null; expires_at: string }, now = new Date()): InviteStatus {
  if (invite.accepted_at) return 'accepted';
  if (invite.revoked_at) return 'revoked';
  return new Date(invite.expires_at) < now ? 'expired' : 'pending';
}