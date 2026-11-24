import { encryptConnectionKey, decryptConnectionKey } from "@/lib/connectionKeyCrypto.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function saveConnectionKeyForUser(userId: string, connectorId: string, connectionAPIKey: string, mailboxEmail: string | null) {
  const db = await admin();
  const { error } = await db.from("app_user_connections").upsert({
    user_id: userId, connector_id: connectorId, connection_key_ciphertext: encryptConnectionKey(connectionAPIKey),
    mailbox_email: mailboxEmail, reconnect_required: false, updated_at: new Date().toISOString(),
    ...(connectorId === "google_mail" ? { gmail_send_only_at: new Date().toISOString() } : {}),
  }, { onConflict: "user_id,connector_id" });
  if (error) throw error;
}

export async function getConnectionKeyForUser(userId: string, connectorId: string) {
  const db = await admin();
  const { data, error } = await db.from("app_user_connections").select("connection_key_ciphertext").eq("user_id", userId).eq("connector_id", connectorId).maybeSingle();
  if (error) throw error;
  return data ? decryptConnectionKey(data.connection_key_ciphertext) : null;
}

export async function listConnectionStatus(userId: string) {
  const db = await admin();
  const { data, error } = await db.from("app_user_connections").select("connector_id, mailbox_email, reconnect_required, updated_at, gmail_send_only_at").eq("user_id", userId);
  if (error) throw error;
  return data ?? [];
}

export async function markReconnect(userId: string, connectorId: string) {
  const db = await admin();
  await db.from("app_user_connections").update({ reconnect_required: true }).eq("user_id", userId).eq("connector_id", connectorId);
}

export async function deleteConnection(userId: string, connectorId: string) {
  const db = await admin();
  const { error } = await db.from("app_user_connections").delete().eq("user_id", userId).eq("connector_id", connectorId);
  if (error) throw error;
}
