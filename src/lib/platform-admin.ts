export type PlatformRole = 'super_admin' | 'partner';
export function canReadPlatform(role: string | null | undefined) { return role === 'super_admin' || role === 'partner'; }
export function canManagePlatform(role: string | null | undefined) { return role === 'super_admin'; }
export function summarizeStatuses(rows: { status: string }[]) {
  return rows.reduce<Record<string, number>>((counts, row) => { counts[row.status] = (counts[row.status] ?? 0) + 1; return counts; }, {});
}