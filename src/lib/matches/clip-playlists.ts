// Saved clip playlists (Phase 7.8).
//
// A playlist is an ordered list of items an analyst assembled by hand. An item
// is either a whole SEQUENCE (its ordered member events) or a single EVENT.
// The playlist stores nothing but ids and labels — every clip is resolved at
// playback time by the existing shared video resolver, so no clip is ever
// fabricated and no second timing system exists here.
//
// Playlists live per match in browser storage: they are an analyst's working
// selection, not tagged match data, and nothing here writes to the database.

export type PlaylistItemKind = "sequence" | "event";

export interface PlaylistItem {
  id: string;
  kind: PlaylistItemKind;
  /** Sequence id for a sequence item; event id for an event item. */
  refId: string;
  /** Ordered member event ids — one for an event item. */
  eventIds: string[];
  label: string;
}

export interface ClipPlaylist {
  id: string;
  name: string;
  items: PlaylistItem[];
  createdAt: string;
  updatedAt: string;
}

const STORAGE_PREFIX = "tc.clip-playlists.";

function newId(): string {
  return `pl_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

export function createPlaylist(name: string): ClipPlaylist {
  const now = new Date().toISOString();
  const trimmed = name.trim();
  return {
    id: newId(),
    name: trimmed.length > 0 ? trimmed.slice(0, 80) : "Untitled playlist",
    items: [],
    createdAt: now,
    updatedAt: now,
  };
}

function touch(list: ClipPlaylist, items: PlaylistItem[]): ClipPlaylist {
  return { ...list, items, updatedAt: new Date().toISOString() };
}

export function renamePlaylist(list: ClipPlaylist, name: string): ClipPlaylist {
  const trimmed = name.trim();
  return {
    ...list,
    name: trimmed.length > 0 ? trimmed.slice(0, 80) : list.name,
    updatedAt: new Date().toISOString(),
  };
}

/** Adds an item unless the same reference is already in the playlist. */
export function addItem(
  list: ClipPlaylist,
  item: Omit<PlaylistItem, "id">,
): ClipPlaylist {
  if (item.eventIds.length === 0) return list;
  if (list.items.some((i) => i.kind === item.kind && i.refId === item.refId)) return list;
  return touch(list, [...list.items, { ...item, id: newId() }]);
}

export function removeItem(list: ClipPlaylist, itemId: string): ClipPlaylist {
  return touch(
    list,
    list.items.filter((i) => i.id !== itemId),
  );
}

export function containsRef(list: ClipPlaylist, kind: PlaylistItemKind, refId: string): boolean {
  return list.items.some((i) => i.kind === kind && i.refId === refId);
}

/** Moves an item by `delta` places, clamped to the list bounds. */
export function moveItem(list: ClipPlaylist, itemId: string, delta: number): ClipPlaylist {
  const from = list.items.findIndex((i) => i.id === itemId);
  if (from < 0) return list;
  const to = Math.min(list.items.length - 1, Math.max(0, from + delta));
  if (to === from) return list;
  const items = [...list.items];
  const [moved] = items.splice(from, 1);
  items.splice(to, 0, moved!);
  return touch(list, items);
}

/** Flat, ordered event ids for sequential playback. */
export function playbackEventIds(list: ClipPlaylist): string[] {
  return list.items.flatMap((i) => i.eventIds);
}

// -- Persistence ----------------------------------------------------------

export function storageKeyFor(matchId: string): string {
  return `${STORAGE_PREFIX}${matchId}`;
}

export function parsePlaylists(raw: string | null): ClipPlaylist[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is ClipPlaylist =>
        !!p &&
        typeof (p as ClipPlaylist).id === "string" &&
        typeof (p as ClipPlaylist).name === "string" &&
        Array.isArray((p as ClipPlaylist).items),
    );
  } catch {
    return [];
  }
}

export function loadPlaylists(matchId: string): ClipPlaylist[] {
  if (typeof window === "undefined") return [];
  return parsePlaylists(window.localStorage.getItem(storageKeyFor(matchId)));
}

export function savePlaylists(matchId: string, lists: readonly ClipPlaylist[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKeyFor(matchId), JSON.stringify(lists));
}

/**
 * Export payload. Video files themselves are local to the analyst's machine, so
 * what is technically exportable is the clip list (timestamps + references),
 * not the rendered video.
 */
export function playlistExport(
  list: ClipPlaylist,
  matchLabel: string,
): {
  playlist: string;
  match: string;
  exportedAt: string;
  clips: { order: number; kind: PlaylistItemKind; label: string; eventIds: string[] }[];
} {
  return {
    playlist: list.name,
    match: matchLabel,
    exportedAt: new Date().toISOString(),
    clips: list.items.map((i, index) => ({
      order: index + 1,
      kind: i.kind,
      label: i.label,
      eventIds: i.eventIds,
    })),
  };
}
