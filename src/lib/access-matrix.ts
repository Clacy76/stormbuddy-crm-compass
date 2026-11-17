/** Pure helpers for the owner-only Access & Connections view. No secrets, hashes or tokens ever pass through here. */

export const norm = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}

/** Same mailbox name with a near-identical domain (e.g. a typo). Flagged for a human; never used to grant or merge. */
export function nearMissEmail(invite: string, known: readonly string[]): string | null {
  const [local, domain] = norm(invite).split("@");
  if (!local || !domain) return null;
  for (const k of known) {
    const [kl, kd] = norm(k).split("@");
    if (kl === local && kd && kd !== domain && editDistance(kd, domain) <= 3) return norm(k);
  }
  return null;
}

export type InviteState = "pending" | "accepted" | "revoked" | "expired";
export function inviteState(i: { accepted_at?: string | null; used_at?: string | null; revoked_at?: string | null; expires_at?: string | null }, now = Date.now()): InviteState {
  if (i.revoked_at) return "revoked";
  if (i.accepted_at || i.used_at) return "accepted";
  if (i.expires_at && Date.parse(i.expires_at) < now) return "expired";
  return "pending";
}

export interface DemoPreflightInput {
  isMember: boolean; canEditLeads: boolean; isSandbox: boolean;
  hasSubscription: boolean; hasOwnerGrant: boolean; providerKeyConfigured: boolean;
}
/** Exact blocker for running a real address measurement, in the order the server checks them. */
export function measurementBlocker(x: DemoPreflightInput): { ready: boolean; reason: string; next: string } {
  if (!x.isMember) return { ready: false, reason: "Not a member of this company", next: "Accept a company invitation sent to this exact sign-in email." };
  if (!x.canEditLeads) return { ready: false, reason: "Role cannot edit leads", next: "A company owner/admin must assign a role with lead edit access." };
  if (x.isSandbox) return { ready: true, reason: "Demo workspace: labeled sample roofs only", next: "Use a real company for real measurements." };
  if (!x.hasSubscription && !x.hasOwnerGrant) return { ready: false, reason: "No verified active CRM subscription or owner-internal grant", next: "Activate a StormBuddy subscription, or a company owner who is a platform super-admin can grant internal access." };
  if (!x.providerKeyConfigured) return { ready: false, reason: "Measurement provider connection not configured", next: "Platform owner must connect the measurement provider." };
  return { ready: true, reason: x.hasSubscription ? "Active CRM subscription" : "Owner-internal grant (not a subscription)", next: "Provider success is confirmed only when a measurement actually completes." };
}

/** Mirrors SQL my_scope()/has_perm(): disabled account -> none; owner -> company; else company override, then default_scope. */
export function effectiveScope(x: { role: string; operational: boolean; override: string | null | undefined; defaultScope: string | null | undefined }): string {
  if (!x.operational) return "none";
  if (x.role === "owner") return "company";
  return x.override ?? x.defaultScope ?? "none";
}
export const scopeAllows = (scope: string) => scope !== "none";

/** Account is operational unless a global or company-specific control disables it (SQL account_operational()). */
export function accountOperational(controls: readonly { scope: string; company_id: string | null; account_enabled: boolean }[], companyId: string): boolean {
  return !controls.some((c) => (c.scope === "global" || c.company_id === companyId) && !c.account_enabled);
}
