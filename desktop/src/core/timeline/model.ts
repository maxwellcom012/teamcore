import { EMPTY_LIBRARY, restoreLibrary, type ClipLibrary, type LibraryClip } from "../../services/export/clip-library";

export type MarkerCategory = "note" | "highlight" | "review";
export interface TimelineMarker {
  readonly id: string;
  readonly sourcePath: string;
  readonly time: number;
  readonly label: string;
  readonly category: MarkerCategory;
  readonly color: string;
}
export interface Playlist {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly clipIds: readonly string[];
  /** Silent gap between clips during playlist preview; 0 = direct cut. */
  readonly gapSeconds: number;
}
export type TimelineTrackKind = "video" | "event" | "graphics" | "pauses" | "markers";
export interface TimelineTrack {
  readonly id: string;
  readonly kind: TimelineTrackKind;
  readonly label: string;
  readonly visible: boolean;
  readonly locked: boolean;
  readonly height: number;
  readonly order: number;
}
export interface TimelineDocument {
  readonly version: 1;
  readonly markers: readonly TimelineMarker[];
  readonly playlists: readonly Playlist[];
  readonly tracks: readonly TimelineTrack[];
  readonly activePlaylistId: string | null;
  readonly snapping: boolean;
}

const BASE_TRACKS: readonly Omit<TimelineTrack, "order">[] = [
  { id: "video", kind: "video", label: "Main video", visible: true, locked: false, height: 30 },
  { id: "markers", kind: "markers", label: "Markers", visible: true, locked: false, height: 28 },
  { id: "pauses", kind: "pauses", label: "Pauses", visible: true, locked: false, height: 28 },
  { id: "graphics", kind: "graphics", label: "Graphics", visible: true, locked: false, height: 28 },
];
const CATEGORIES: readonly MarkerCategory[] = ["note", "highlight", "review"];
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export function createTimelineDocument(library: ClipLibrary = EMPTY_LIBRARY): TimelineDocument {
  return syncTracks({ version: 1, markers: [], playlists: [], tracks: [], activePlaylistId: null, snapping: true }, library);
}

/** Reconcile folder-derived tracks without resetting the user's existing track choices. */
export function syncTracks(document: TimelineDocument, library: ClipLibrary): TimelineDocument {
  const desired: Omit<TimelineTrack, "order">[] = [
    ...BASE_TRACKS,
    ...library.folders.map((folder) => ({ id: `event:${folder.id}`, kind: "event" as const, label: folder.name, visible: true, locked: false, height: 30 })),
  ];
  const tracks = desired.map((track, index) => {
    const old = document.tracks.find((candidate) => candidate.id === track.id);
    return old ? { ...old, label: track.label, kind: track.kind, order: Number.isFinite(old.order) ? old.order : index } : { ...track, order: index };
  }).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)).map((track, order) => ({ ...track, order }));
  return { ...document, tracks };
}

export function orderedTracks(document: TimelineDocument): TimelineTrack[] {
  return [...document.tracks].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}
export function markersForSource(document: TimelineDocument, sourcePath: string | null | undefined): TimelineMarker[] {
  return document.markers.filter((marker) => marker.sourcePath === sourcePath).sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
}

export function addMarker(document: TimelineDocument, marker: TimelineMarker): TimelineDocument {
  if (!marker.id || !marker.sourcePath || !Number.isFinite(marker.time) || marker.time < 0) throw new Error("Invalid marker time.");
  if (!marker.label.trim()) throw new Error("Give the marker a name.");
  return { ...document, markers: [...document.markers.filter((m) => m.id !== marker.id), { ...marker, label: marker.label.trim() }] };
}
export function patchMarker(document: TimelineDocument, id: string, patch: Partial<Pick<TimelineMarker, "time" | "label" | "category" | "color">>): TimelineDocument {
  return { ...document, markers: document.markers.map((marker) => {
    if (marker.id !== id) return marker;
    const next = { ...marker, ...patch };
    if (!Number.isFinite(next.time) || next.time < 0 || !next.label.trim()) return marker;
    return { ...next, label: next.label.trim() };
  }) };
}
export function removeMarker(document: TimelineDocument, id: string): TimelineDocument {
  return { ...document, markers: document.markers.filter((marker) => marker.id !== id) };
}

export function createPlaylist(document: TimelineDocument, playlist: Pick<Playlist, "id" | "name"> & Partial<Pick<Playlist, "description" | "clipIds" | "gapSeconds">>): TimelineDocument {
  const name = playlist.name.trim();
  if (!name) throw new Error("Give the playlist a name.");
  if (document.playlists.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new Error("A playlist with this name already exists.");
  const ids = [...new Set(playlist.clipIds ?? [])];
  const next: Playlist = { id: playlist.id, name, description: playlist.description ?? "", clipIds: ids, gapSeconds: clamp(playlist.gapSeconds ?? 0, 0, 10) };
  return { ...document, playlists: [...document.playlists, next], activePlaylistId: next.id };
}
export function patchPlaylist(document: TimelineDocument, id: string, patch: Partial<Pick<Playlist, "name" | "description" | "gapSeconds">>): TimelineDocument {
  return { ...document, playlists: document.playlists.map((playlist) => {
    if (playlist.id !== id) return playlist;
    const name = patch.name == null ? playlist.name : patch.name.trim();
    if (!name || document.playlists.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) return playlist;
    return { ...playlist, name, description: patch.description ?? playlist.description, gapSeconds: clamp(patch.gapSeconds ?? playlist.gapSeconds, 0, 10) };
  }) };
}
export function removePlaylist(document: TimelineDocument, id: string): TimelineDocument {
  return { ...document, playlists: document.playlists.filter((playlist) => playlist.id !== id), activePlaylistId: document.activePlaylistId === id ? null : document.activePlaylistId };
}
export function setActivePlaylist(document: TimelineDocument, id: string | null): TimelineDocument {
  return { ...document, activePlaylistId: id && document.playlists.some((playlist) => playlist.id === id) ? id : null };
}
export function setPlaylistClips(document: TimelineDocument, id: string, clipIds: readonly string[]): TimelineDocument {
  return { ...document, playlists: document.playlists.map((playlist) => playlist.id === id ? { ...playlist, clipIds: [...new Set(clipIds)] } : playlist) };
}
export function addClipsToPlaylist(document: TimelineDocument, id: string, clipIds: readonly string[]): TimelineDocument {
  const playlist = document.playlists.find((candidate) => candidate.id === id);
  if (!playlist) return document;
  return setPlaylistClips(document, id, [...playlist.clipIds, ...clipIds]);
}
export function removePlaylistClip(document: TimelineDocument, id: string, clipId: string): TimelineDocument {
  const playlist = document.playlists.find((candidate) => candidate.id === id);
  return playlist ? setPlaylistClips(document, id, playlist.clipIds.filter((candidate) => candidate !== clipId)) : document;
}
export function movePlaylistClip(document: TimelineDocument, id: string, clipId: string, direction: -1 | 1): TimelineDocument {
  const playlist = document.playlists.find((candidate) => candidate.id === id);
  if (!playlist) return document;
  const at = playlist.clipIds.indexOf(clipId);
  const to = at + direction;
  if (at < 0 || to < 0 || to >= playlist.clipIds.length) return document;
  const ids = [...playlist.clipIds];
  [ids[at], ids[to]] = [ids[to]!, ids[at]!];
  return setPlaylistClips(document, id, ids);
}
/** Resolve actual clip records in the playlist's stored order; missing records are omitted, never replaced by names. */
export function playlistClips(library: ClipLibrary, playlist: Playlist | null | undefined): LibraryClip[] {
  if (!playlist) return [];
  const byId = new Map(library.clips.map((clip) => [clip.id, clip]));
  return playlist.clipIds.map((id) => byId.get(id)).filter((clip): clip is LibraryClip => clip != null);
}
export function playlistFileName(playlist: Playlist): string {
  const name = playlist.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 70) || "Playlist";
  return `TeamCore-${name}.mp4`;
}

export function patchTrack(document: TimelineDocument, id: string, patch: Partial<Pick<TimelineTrack, "visible" | "locked" | "height">>): TimelineDocument {
  return { ...document, tracks: document.tracks.map((track) => track.id === id ? { ...track, ...patch, height: clamp(patch.height ?? track.height, 24, 96) } : track) };
}
export function moveTrack(document: TimelineDocument, id: string, direction: -1 | 1): TimelineDocument {
  const tracks = orderedTracks(document);
  const at = tracks.findIndex((track) => track.id === id);
  const to = at + direction;
  if (at < 0 || to < 0 || to >= tracks.length) return document;
  [tracks[at], tracks[to]] = [tracks[to]!, tracks[at]!];
  return { ...document, tracks: tracks.map((track, order) => ({ ...track, order })) };
}

export function serializeTimeline(document: TimelineDocument): string { return JSON.stringify(document); }

/** Defensive, forward-compatible restore. Old projects simply start with an empty timeline document. */
export function restoreTimeline(raw: string | null, library: ClipLibrary): TimelineDocument {
  const base = createTimelineDocument(library);
  if (!raw) return base;
  try {
    const value = JSON.parse(raw) as Record<string, unknown> | null;
    if (!value || value["version"] !== 1) return base;
    const clipIds = new Set(library.clips.map((clip) => clip.id));
    const markers = Array.isArray(value["markers"]) ? value["markers"].flatMap((entry: unknown) => {
      const m = entry as Record<string, unknown> | null;
      if (!m || typeof m["id"] !== "string" || typeof m["sourcePath"] !== "string" || typeof m["time"] !== "number" || !Number.isFinite(m["time"]) || m["time"] < 0 || typeof m["label"] !== "string" || !m["label"].trim() || typeof m["color"] !== "string" || !CATEGORIES.includes(m["category"] as MarkerCategory)) return [];
      return [{ id: m["id"], sourcePath: m["sourcePath"], time: m["time"], label: m["label"], category: m["category"] as MarkerCategory, color: m["color"] } satisfies TimelineMarker];
    }) : [];
    const playlists = Array.isArray(value["playlists"]) ? value["playlists"].flatMap((entry: unknown) => {
      const p = entry as Record<string, unknown> | null;
      if (!p || typeof p["id"] !== "string" || typeof p["name"] !== "string" || !p["name"].trim() || !Array.isArray(p["clipIds"])) return [];
      const ids = [...new Set(p["clipIds"].filter((id): id is string => typeof id === "string" && clipIds.has(id)))];
      return [{ id: p["id"], name: p["name"], description: typeof p["description"] === "string" ? p["description"] : "", clipIds: ids, gapSeconds: typeof p["gapSeconds"] === "number" && Number.isFinite(p["gapSeconds"]) ? clamp(p["gapSeconds"], 0, 10) : 0 } satisfies Playlist];
    }) : [];
    let document: TimelineDocument = { ...base, markers, playlists, snapping: typeof value["snapping"] === "boolean" ? value["snapping"] : true };
    if (Array.isArray(value["tracks"])) {
      const saved = value["tracks"] as unknown[];
      document = { ...document, tracks: document.tracks.map((track) => {
        const candidate = saved.map((entry) => entry as Record<string, unknown> | null).find((entry) => entry?.["id"] === track.id);
        if (!candidate) return track;
        return { ...track,
          visible: typeof candidate["visible"] === "boolean" ? candidate["visible"] : track.visible,
          locked: typeof candidate["locked"] === "boolean" ? candidate["locked"] : track.locked,
          height: typeof candidate["height"] === "number" && Number.isFinite(candidate["height"]) ? clamp(candidate["height"], 24, 96) : track.height,
          order: typeof candidate["order"] === "number" && Number.isFinite(candidate["order"]) ? candidate["order"] : track.order,
        };
      }) };
    }
    document = syncTracks(document, library);
    const active = value["activePlaylistId"];
    return setActivePlaylist(document, typeof active === "string" ? active : null);
  } catch { return base; }
}

export interface TimelineProjectSnapshot { readonly version: 1; readonly savedAt: string; readonly library: ClipLibrary; readonly timeline: TimelineDocument }
export function serializeProjectSnapshot(library: ClipLibrary, timeline: TimelineDocument): string {
  return JSON.stringify({ version: 1, savedAt: new Date().toISOString(), library, timeline } satisfies TimelineProjectSnapshot);
}
/** Restore the single-file recovery snapshot; null asks the caller to try legacy files. */
export function restoreProjectSnapshot(raw: string | null): { library: ClipLibrary; timeline: TimelineDocument } | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (value["version"] !== 1 || !value["library"] || !value["timeline"]) return null;
    const library = restoreLibrary(JSON.stringify(value["library"]));
    const timeline = restoreTimeline(JSON.stringify(value["timeline"]), library);
    return { library, timeline };
  } catch { return null; }
}
