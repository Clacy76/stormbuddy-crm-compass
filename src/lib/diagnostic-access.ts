export interface DiagnosticScope {
  global: boolean;
  companyIds: string[];
}

/** Platform super-admins retain the global view; otherwise only actual company-owner memberships authorize a tenant view. */
export async function requireDiagnosticScope(context: { supabase: any; userId: string }): Promise<DiagnosticScope> {
  const [{ data: superAdmin }, owned] = await Promise.all([
    context.supabase.rpc("is_super_admin"),
    context.supabase.from("company_members").select("company_id").eq("user_id", context.userId).eq("role", "owner"),
  ]);
  if (superAdmin === true) return { global: true, companyIds: [] };
  if (owned.error) throw new Error("Could not verify company-owner access.");
  const ownedRows = (owned.data ?? []) as { company_id: string }[];
  const companyIds = [...new Set(ownedRows.map((row) => row.company_id))];
  if (!companyIds.length) throw new Error("System Status & Connections is limited to platform super-admins and company owners.");
  return { global: false, companyIds };
}

interface InQuery<Q> { in: (column: string, values: string[]) => Q }

/** Apply tenant isolation to privileged reads before they run, rather than fetching everything and hiding rows later. */
export function companyScoped<Q extends InQuery<Q>>(query: Q, scope: DiagnosticScope): Q {
  return scope.global ? query : query.in("company_id", scope.companyIds);
}

export function userScoped<Q extends InQuery<Q>>(query: Q, scope: DiagnosticScope, userIds: string[]): Q {
  return scope.global ? query : query.in("user_id", userIds);
}

/** Platform-private records are not even queried for a company-owner diagnostic. */
export function platformRead<T>(scope: DiagnosticScope, read: () => T): T | { data: never[]; error: null } {
  return scope.global ? read() : { data: [], error: null };
}

export function publicDiagnosticScope(scope: DiagnosticScope) {
  return { kind: scope.global ? "platform" as const : "company" as const, companyIds: scope.global ? [] : scope.companyIds };
}
