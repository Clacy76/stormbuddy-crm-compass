import { SANDBOX_BLOCKED, SANDBOX_DAILY_STORMY_LIMIT, stormyCapReached } from "./sandbox-rules";

async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }

/** The demo company of this user, or null for real accounts. */
export async function sandboxCompanyOf(userId: string): Promise<string | null> {
  const db = await admin();
  const { data } = await db.from("sandbox_users").select("company_id").eq("user_id", userId).maybeSingle();
  return data?.company_id ?? null;
}
export async function isSandboxCompany(companyId: string) {
  const db = await admin();
  const { data } = await db.from("companies").select("is_sandbox").eq("id", companyId).maybeSingle();
  return !!data?.is_sandbox;
}
export async function logSandbox(userId: string, companyId: string, event: string, detail: Record<string, unknown> = {}) {
  const db = await admin();
  await db.from("sandbox_events").insert({ user_id: userId, company_id: companyId, event, detail: detail as never });
}
/** Refuses any paid, outbound or provider action for demo accounts or demo companies. */
export async function denySandbox(userId: string, label: string, companyId?: string | null) {
  const own = await sandboxCompanyOf(userId);
  const flagged = own ?? (companyId && (await isSandboxCompany(companyId)) ? companyId : null);
  if (!flagged) return;
  await logSandbox(userId, flagged, "blocked", { action: label });
  throw new Error(SANDBOX_BLOCKED);
}
/** Stormy daily cap for demo accounts; returns null for real accounts. */
export async function sandboxStormyGate(userId: string): Promise<string | null> {
  const company = await sandboxCompanyOf(userId);
  if (!company) return null;
  const db = await admin();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await db.from("sandbox_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("event", "stormy").gte("created_at", since);
  if (stormyCapReached(count ?? 0)) return `Demo limit reached: ${SANDBOX_DAILY_STORMY_LIMIT} Stormy messages per day.`;
  await logSandbox(userId, company, "stormy");
  return null;
}
