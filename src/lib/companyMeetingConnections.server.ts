import { decryptConnectionKey, encryptConnectionKey } from "./connectionKeyCrypto.server";

export type MeetingHostProvider = "microsoft_teams" | "zoom";

async function admin() { const { supabaseAdmin } = await import("@/integrations/supabase/client.server"); return supabaseAdmin; }

export async function saveCompanyMeetingConnection(input: { companyId: string; userId: string; provider: MeetingHostProvider; gatewaySubject: string; key: string; accountLabel: string | null }) {
  const db = await admin();
  const { error } = await db.from("company_meeting_connections").upsert({ company_id: input.companyId, host_user_id: input.userId, provider: input.provider, gateway_subject: input.gatewaySubject, connection_key_ciphertext: encryptConnectionKey(input.key), account_label: input.accountLabel, reconnect_required: false, updated_at: new Date().toISOString() }, { onConflict: "company_id,host_user_id,provider" });
  if (error) throw error;
}

export async function getCompanyMeetingConnection(companyId: string, userId: string, provider: MeetingHostProvider) {
  const db = await admin();
  const { data, error } = await db.from("company_meeting_connections").select("connection_key_ciphertext,gateway_subject,account_label,reconnect_required").eq("company_id", companyId).eq("host_user_id", userId).eq("provider", provider).maybeSingle();
  if (error) throw error;
  return data ? { key: decryptConnectionKey(data.connection_key_ciphertext), gatewaySubject: data.gateway_subject, accountLabel: data.account_label, reconnectRequired: data.reconnect_required } : null;
}

export async function listCompanyMeetingConnections(companyId: string, userId: string) {
  const db = await admin();
  const { data, error } = await db.from("company_meeting_connections").select("provider,account_label,reconnect_required,updated_at").eq("company_id", companyId).eq("host_user_id", userId);
  if (error) throw error;
  return data ?? [];
}

export async function markCompanyMeetingReconnect(companyId: string, userId: string, provider: MeetingHostProvider) {
  const db = await admin();
  const { error } = await db.from("company_meeting_connections").update({ reconnect_required: true, updated_at: new Date().toISOString() }).eq("company_id", companyId).eq("host_user_id", userId).eq("provider", provider);
  if (error) throw error;
}

export async function deleteCompanyMeetingConnection(companyId: string, userId: string, provider: MeetingHostProvider) {
  const db = await admin(); const { error } = await db.from("company_meeting_connections").delete().eq("company_id", companyId).eq("host_user_id", userId).eq("provider", provider); if (error) throw error;
}

export async function createCompanyMeetingOAuthState(input: { companyId: string; userId: string; provider: MeetingHostProvider; gatewaySubject: string }) {
  const db = await admin(); const state = crypto.randomUUID();
  const { error } = await db.from("company_meeting_oauth_states").insert({ state, company_id: input.companyId, host_user_id: input.userId, provider: input.provider, gateway_subject: input.gatewaySubject, expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() });
  if (error) throw error; return state;
}

export async function consumeCompanyMeetingOAuthState(state: string, companyId: string, userId: string, provider: MeetingHostProvider) {
  const db = await admin();
  const { data, error } = await db.from("company_meeting_oauth_states").update({ used_at: new Date().toISOString() }).eq("state", state).eq("company_id", companyId).eq("host_user_id", userId).eq("provider", provider).is("used_at", null).gt("expires_at", new Date().toISOString()).select("gateway_subject").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This connection attempt expired or was already used. Start again from this company.");
  return data.gateway_subject;
}
