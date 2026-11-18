// Pure rules for Chat unread counts and customer progress updates.
import { MILESTONES } from "@/lib/phase2";

export interface RoomMsg { room_id: string; author_id: string; created_at: string; body?: string | null; attachment_name?: string | null }

/** Messages from other people newer than my last read; my own messages never count. */
export function unreadCount(msgs: RoomMsg[], roomId: string, myId: string, lastReadAt: string | null | undefined) {
  const since = lastReadAt ? Date.parse(lastReadAt) : 0;
  return msgs.filter((m) => m.room_id === roomId && m.author_id !== myId && Date.parse(m.created_at) > since).length;
}

export function readTimeByRoom(reads: { room_id: string; last_read_at: string }[]) {
  return new Map(reads.map((read) => [read.room_id, read.last_read_at]));
}

/** Opening a room clears only its visible badge; the chat persists the read timestamp. */
export function clearOpenRoomUnread<T extends { id: string; unread: boolean }>(rooms: T[], roomId: string) {
  return rooms.map((room) => room.id === roomId ? { ...room, unread: false } : room);
}

export function lastMessage(msgs: RoomMsg[], roomId: string) {
  let best: RoomMsg | undefined;
  for (const m of msgs) if (m.room_id === roomId && (!best || m.created_at > best.created_at)) best = m;
  return best;
}

/** Customer-facing update text: never includes money. */
export function progressUpdateText(reached: number) {
  const done = MILESTONES[reached - 1];
  const next = MILESTONES[reached];
  if (!done) return "";
  return next ? `Project update: "${done}" is complete. Next step: ${next}.` : `Project update: "${done}" is complete. Your project is closed out — thank you!`;
}

export type PortalState = "none" | "invited" | "active" | "expired";
export function portalState(links: { accepted_at: string | null; revoked_at: string | null; expires_at: string | null }[], now = Date.now()): PortalState {
  const live = links.filter((l) => !l.revoked_at);
  if (live.some((l) => l.accepted_at)) return "active";
  if (live.some((l) => !l.expires_at || Date.parse(l.expires_at) > now)) return "invited";
  return live.length || links.length ? "expired" : "none";
}
