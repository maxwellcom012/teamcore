// Key-moment bookmarks ("star") for a live session. Stored on the device so
// they work offline; moved to the cloud session id when a device session uploads.
import type { LivePeriod } from "./taxonomy";

export type LiveBookmark = { id: string; period: LivePeriod; minute: number; second: number; note: string };

const PREFIX = "shabana_live_bookmarks_v1:";

export function listBookmarks(sessionId: string): LiveBookmark[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(PREFIX + sessionId) ?? "[]") as LiveBookmark[];
  } catch {
    return [];
  }
}

function save(sessionId: string, rows: LiveBookmark[]) {
  localStorage.setItem(PREFIX + sessionId, JSON.stringify(rows));
}

export function addBookmark(sessionId: string, b: Omit<LiveBookmark, "id">) {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());
  save(sessionId, [...listBookmarks(sessionId), { ...b, id }]);
}

export function updateBookmarkNote(sessionId: string, id: string, note: string) {
  save(sessionId, listBookmarks(sessionId).map((b) => (b.id === id ? { ...b, note } : b)));
}

export function removeBookmark(sessionId: string, id: string) {
  save(sessionId, listBookmarks(sessionId).filter((b) => b.id !== id));
}

export function moveBookmarks(fromId: string, toId: string) {
  const rows = listBookmarks(fromId);
  if (rows.length === 0) return;
  save(toId, [...listBookmarks(toId), ...rows]);
  localStorage.removeItem(PREFIX + fromId);
}
