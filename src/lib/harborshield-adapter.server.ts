import { harborSignature, RENQUEST_PATHS, validPortalOrigin } from '@/lib/harborshield-contract';
export type HarborConfig = { origin?: string; secret?: string; deployedAuthVerified: boolean; syncEnabled: boolean };
/** Explicitly invoked only after verified setup. No scheduler or UI dispatch is connected. */
export async function sendRenquest(config: HarborConfig, operation: 'invite' | 'project', payload: Record<string, unknown>, fetcher: typeof fetch = fetch) {
  const origin = validPortalOrigin(config.origin);
  if (!origin || !config.secret || config.secret.length < 32 || !config.deployedAuthVerified || !config.syncEnabled) return { state: 'held' as const, reason: 'Deployed portal auth/configuration not verified' };
  const path = RENQUEST_PATHS[operation]; const body = JSON.stringify(payload); const timestamp = Date.now().toString();
  try {
    const response = await fetcher(`${origin}${path}`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json', 'x-renquest-partner': 'stormbuddy', 'x-renquest-timestamp': timestamp, 'x-renquest-signature': await harborSignature(config.secret, timestamp, 'POST', path, body) }, body });
    if (!response.ok) return { state: response.status >= 500 ? 'ambiguous' as const : 'failed' as const, status: response.status };
    const result: unknown = await response.json();
    if (!result || typeof result !== 'object') return { state: 'ambiguous' as const };
    const receipt = operation === 'invite' ? ('link_id' in result ? result.link_id : null) : ('project_id' in result ? result.project_id : null);
    if (typeof receipt !== 'string' || !receipt) return { state: 'ambiguous' as const };
    return { state: 'delivered' as const, receiptId: receipt };
  } catch { return { state: 'ambiguous' as const }; }
}