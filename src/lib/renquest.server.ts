import type { RqConfig } from './renquest';
export function rqConfig(): RqConfig | null {
  const keyId = process.env['RENQUEST_KEY_ID'], secret = process.env['RENQUEST_KEY_SECRET'], hub = process.env['RENQUEST_HUB'];
  if (!keyId || !secret || !hub || !/^https:\/\//.test(hub)) return null;
  return { keyId, secret, hub };
}
export async function rqAdmin() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  return supabaseAdmin;
}
export async function storeNonce(nonce: string, direction: string) {
  const db = await rqAdmin();
  await db.from('renquest_nonces').delete().lt('created_at', new Date(Date.now() - 15 * 60_000).toISOString());
  const { error } = await db.from('renquest_nonces').insert({ nonce, direction });
  return !error;
}
export const NOT_CONFIGURED = { ok: false, error: 'not_configured', remaining_steps: ['Add RENQUEST_KEY_ID, RENQUEST_KEY_SECRET and RENQUEST_HUB in project secrets', 'Run the capability handshake from the Command Center'] };
