import type { LocalMediaFile } from "../../core/contracts";
import { exportRangeError } from "./video-export";
import type { SequenceClip, SlideCard } from "./sequence";
import type { ClipTiming } from "../../core/timeline/time";

/** A tactical folder (Build-up, High press…) that groups saved clips. */
export interface ClipFolder {
  readonly id: string;
  readonly name: string;
}

/** A saved range of a local video. Only the file reference is stored, never footage. */
export interface LibraryClip extends SequenceClip {
  readonly folderId: string;
  readonly name: string;
  /** Ticked for the next export. */
  readonly selected: boolean;
  readonly description?: string;
  readonly category?: string;
  /** Explicit timing basis; absent on legacy clips. */
  readonly timing?: ClipTiming;
}

export interface ClipLibrary {
  readonly folders: readonly ClipFolder[];
  readonly clips: readonly LibraryClip[];
}

export type ExportMode = "merged" | "separate";

export const DEFAULT_FOLDERS: readonly ClipFolder[] = [
  { id: "build-up", name: "Build-up" },
  { id: "high-press", name: "High press" },
  { id: "defensive-line", name: "Defensive line" },
  { id: "transition", name: "Transition" },
  { id: "set-pieces", name: "Set pieces" },
];

export const EMPTY_LIBRARY: ClipLibrary = { folders: DEFAULT_FOLDERS, clips: [] };

export function addFolder(library: ClipLibrary, id: string, name: string): ClipLibrary {
  const clean = name.trim();
  if (!clean) throw new Error("Give the folder a name.");
  if (library.folders.some((f) => f.name.toLowerCase() === clean.toLowerCase())) throw new Error("A folder with this name already exists.");
  return { ...library, folders: [...library.folders, { id, name: clean }] };
}

export function renameFolder(library: ClipLibrary, folderId: string, name: string): ClipLibrary {
  const clean = name.trim();
  if (!clean) throw new Error("Give the folder a name.");
  if (library.folders.some((f) => f.id !== folderId && f.name.toLowerCase() === clean.toLowerCase())) throw new Error("A folder with this name already exists.");
  return { ...library, folders: library.folders.map((f) => (f.id === folderId ? { ...f, name: clean } : f)) };
}

/** Removing a folder removes its clips too (the caller confirms first). */
export function removeFolder(library: ClipLibrary, folderId: string): ClipLibrary {
  return { folders: library.folders.filter((f) => f.id !== folderId), clips: library.clips.filter((c) => c.folderId !== folderId) };
}

export function addClip(
  library: ClipLibrary,
  clip: { id: string; file: LocalMediaFile; start: number; end: number; duration: number; folderId: string; name?: string; slide?: SlideCard; description?: string; category?: string; timing?: ClipTiming },
): ClipLibrary {
  const error = exportRangeError(clip.start, clip.end, clip.duration);
  if (error) throw new Error(error);
  const folder = library.folders.find((f) => f.id === clip.folderId);
  if (!folder) throw new Error("Choose a folder for this clip.");
  const index = library.clips.filter((c) => c.folderId === folder.id).length + 1;
  const name = clip.name?.trim() || `${folder.name} ${String(index).padStart(2, "0")}`;
  return { ...library, clips: [...library.clips, { ...clip, name, selected: true }] };
}

export const SLIDE_PREFIX = "slide:";
export const isSlide = (clip: { slide?: SlideCard }) => clip.slide != null;

/** A title card placed among the clips; it is exported in its place in the order. */
export function addSlide(library: ClipLibrary, slide: { id: string; folderId: string; title: string; subtitle?: string; seconds?: number }): ClipLibrary {
  const seconds = Math.min(15, Math.max(1, slide.seconds ?? 3));
  const title = slide.title.trim() || "Title";
  return addClip(library, {
    id: slide.id, folderId: slide.folderId, name: title, start: 0, end: seconds, duration: seconds,
    file: { path: SLIDE_PREFIX + slide.id, name: "Title slide", sourceUrl: "" },
    slide: { title, subtitle: (slide.subtitle ?? "").trim() },
  });
}

/** Changes a title card's words or how long it shows. */
export function patchSlide(library: ClipLibrary, id: string, patch: { title?: string; subtitle?: string; seconds?: number }): ClipLibrary {
  return { ...library, clips: library.clips.map((c) => {
    if (c.id !== id || !c.slide) return c;
    const seconds = patch.seconds == null ? c.end : Math.min(15, Math.max(1, patch.seconds));
    const title = patch.title ?? c.slide.title;
    return { ...c, name: title.trim() || "Title", end: seconds, duration: seconds, slide: { title, subtitle: patch.subtitle ?? c.slide.subtitle } };
  }) };
}

export function patchClip(library: ClipLibrary, id: string, patch: Partial<Pick<LibraryClip, "name" | "folderId" | "selected" | "description" | "category">>): ClipLibrary {
  return { ...library, clips: library.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)) };
}

/** Moves a clip's start and/or end; the new range must still be a valid clip. */
export function retimeClip(library: ClipLibrary, id: string, range: { start?: number; end?: number }, timing?: ClipTiming): ClipLibrary {
  return {
    ...library,
    clips: library.clips.map((c) => {
      if (c.id !== id) return c;
      const start = range.start ?? c.start;
      const end = range.end ?? c.end;
      const error = exportRangeError(start, end, c.duration);
      if (error) throw new Error(error);
      // A range edit must never leave stale frame metadata behind.
      const { timing: _oldTiming, ...withoutTiming } = c;
      return timing ? { ...withoutTiming, start, end, timing } : { ...withoutTiming, start, end };
    }),
  };
}

export function removeClip(library: ClipLibrary, id: string): ClipLibrary {
  return { ...library, clips: library.clips.filter((c) => c.id !== id) };
}

/** Tick or untick every clip, or every clip of one folder. */
export function selectClips(library: ClipLibrary, selected: boolean, folderId?: string): ClipLibrary {
  return { ...library, clips: library.clips.map((c) => (folderId == null || c.folderId === folderId ? { ...c, selected } : c)) };
}

export function selectedClips(library: ClipLibrary): LibraryClip[] {
  return library.clips.filter((c) => c.selected);
}

/** Moves a ticked clip one place among the ticked clips; unticked clips keep their slots. */
export function moveSelectedClip(library: ClipLibrary, id: string, direction: -1 | 1): ClipLibrary {
  const slots = library.clips.map((c, i) => (c.selected ? i : -1)).filter((i) => i >= 0);
  const at = slots.findIndex((i) => library.clips[i]!.id === id);
  const from = slots[at];
  const to = slots[at + direction];
  if (from == null || to == null) return library;
  const clips = [...library.clips];
  [clips[from], clips[to]] = [clips[to]!, clips[from]!];
  return { ...library, clips };
}

export interface ExportJob {
  /** File name without folders, always ending in .mp4. */
  readonly fileName: string;
  readonly clips: readonly SequenceClip[];
}

function safeName(value: string): string {
  return value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Clip";
}

/** One merged file, or one file per clip with unique, folder-prefixed names. */
export function exportJobs(library: ClipLibrary, mode: ExportMode, quality: string): ExportJob[] {
  const clips = selectedClips(library);
  if (!clips.length) return [];
  if (mode === "merged") return [{ fileName: `TeamCore-${quality}.mp4`, clips }];
  const used = new Set<string>();
  return clips.map((clip, index) => {
    const folder = library.folders.find((f) => f.id === clip.folderId)?.name ?? "Clips";
    const base = safeName(`${String(index + 1).padStart(2, "0")} ${folder} - ${clip.name}`);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${base} (${n})`;
    used.add(name.toLowerCase());
    return { fileName: `${name}.mp4`, clips: [clip] };
  });
}

export function joinPath(directory: string, fileName: string): string {
  const separator = directory.includes("\\") ? "\\" : "/";
  return directory.endsWith(separator) ? directory + fileName : directory + separator + fileName;
}

function slideOf(value: unknown): SlideCard | null {
  const v = value as Record<string, unknown> | null;
  return v && typeof v["title"] === "string" && typeof v["subtitle"] === "string" ? { title: v["title"], subtitle: v["subtitle"] } : null;
}

function savedTiming(value: unknown): ClipTiming | null {
  const v = value as Record<string, unknown> | null;
  if (!v) return null;
  if (v["basis"] === "time") return { basis: "time" };
  if (v["basis"] === "frame" && typeof v["frameRate"] === "number" && v["frameRate"] > 0 && typeof v["startFrame"] === "number" && Number.isInteger(v["startFrame"]) && typeof v["endFrameExclusive"] === "number" && Number.isInteger(v["endFrameExclusive"]) && v["endFrameExclusive"] > v["startFrame"]) {
    return { basis: "frame", frameRate: v["frameRate"], startFrame: v["startFrame"], endFrameExclusive: v["endFrameExclusive"] };
  }
  return null;
}

/** Reads a saved library; throws on anything that is not a valid local reference. */
export function restoreLibrary(raw: string): ClipLibrary {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") throw new Error("Invalid saved library");
  const data = parsed as Record<string, unknown>;
  if (!Array.isArray(data["folders"]) || !Array.isArray(data["clips"])) throw new Error("Invalid saved library");
  const folders = data["folders"].map((value: unknown) => {
    const f = value as Record<string, unknown> | null;
    if (!f || typeof f["id"] !== "string" || typeof f["name"] !== "string") throw new Error("Invalid saved folder");
    return { id: f["id"], name: f["name"] };
  });
  let library: ClipLibrary = { folders, clips: [] };
  for (const value of data["clips"] as unknown[]) {
    const c = value as Record<string, unknown> | null;
    const f = c?.["file"] as Record<string, unknown> | undefined;
    if (
      !c || !f || typeof c["id"] !== "string" || typeof c["start"] !== "number" || typeof c["end"] !== "number" ||
      typeof c["duration"] !== "number" || typeof c["folderId"] !== "string" || typeof c["name"] !== "string" ||
      typeof f["path"] !== "string" || typeof f["name"] !== "string" || typeof f["sourceUrl"] !== "string"
    ) throw new Error("Invalid saved clip");
    const timing = savedTiming(c["timing"]);
    library = addClip(library, {
      id: c["id"], start: c["start"], end: c["end"], duration: c["duration"], folderId: c["folderId"], name: c["name"],
      ...(slideOf(c["slide"]) ? { slide: slideOf(c["slide"])! } : {}),
      ...(typeof c["description"] === "string" ? { description: c["description"] } : {}),
      ...(typeof c["category"] === "string" ? { category: c["category"] } : {}),
      ...(timing ? { timing } : {}),
      file: {
        path: f["path"], name: f["name"], sourceUrl: f["sourceUrl"],
        ...(typeof f["sizeBytes"] === "number" ? { sizeBytes: f["sizeBytes"] } : {}),
        ...(typeof f["modifiedAt"] === "number" ? { modifiedAt: f["modifiedAt"] } : {}),
      },
    });
    library = patchClip(library, c["id"], { selected: c["selected"] !== false });
  }
  return library;
}

/** Insert a selected clip before or after another clip, leaving all sources and ranges unchanged. */
export function placeClip(library: ClipLibrary, id: string, target: string, after = false): ClipLibrary {
  if (id === target) return library;
  const clip = library.clips.find(c => c.id === id);
  if (!clip || !library.clips.some(c => c.id === target)) return library;
  const clips = library.clips.filter(c => c.id !== id);
  const at = clips.findIndex(c => c.id === target);
  clips.splice(at + (after ? 1 : 0), 0, clip);
  return { ...library, clips };
}
/** Split a tagged clip without changing or copying its original video. */
export function splitClip(library: ClipLibrary, id: string, time: number, newId: string): ClipLibrary {
  const clip = library.clips.find(c => c.id === id);
  if (!clip) return library;
  if (!Number.isFinite(time) || time - clip.start < 0.5 || clip.end - time < 0.5) throw new Error("Split inside the clip, leaving at least half a second on each side.");
  if (library.clips.some(c => c.id === newId)) throw new Error("The new clip id already exists.");
  const splitFrame = clip.timing?.basis === "frame" ? clip.timing.startFrame + Math.round((time - clip.start) * clip.timing.frameRate) : null;
  const timing = splitFrame == null || clip.timing?.basis !== "frame" ? null : {
    first: { ...clip.timing, endFrameExclusive: splitFrame },
    second: { ...clip.timing, startFrame: splitFrame },
  };
  return { ...library, clips: library.clips.flatMap(c => c.id === id ? [
    { ...c, end: time, name: c.name + " A", ...(timing ? { timing: timing.first } : {}) },
    { ...c, id: newId, start: time, name: c.name + " B", ...(timing ? { timing: timing.second } : {}) },
  ] : [c]) };
}

/** Where a dragged clip is let go: beside another clip, or on a folder. */
export interface DropPlace {
  readonly clipId?: string;
  readonly folderId?: string;
  readonly after: boolean;
}

/**
 * Drops a clip beside another clip or into a folder. Beside a clip it takes that
 * place in the order and, unless `keepFolder`, that clip's folder; on a folder it
 * goes to the end of that folder. Its video and times never change.
 */
export function dropClip(library: ClipLibrary, id: string, place: DropPlace, keepFolder = false): ClipLibrary {
  const clip = library.clips.find((c) => c.id === id);
  if (!clip) return library;
  if (place.clipId != null) {
    const target = library.clips.find((c) => c.id === place.clipId);
    if (!target || target.id === id) return library;
    const moved = keepFolder || target.folderId === clip.folderId ? library : patchClip(library, id, { folderId: target.folderId });
    return placeClip(moved, id, target.id, place.after);
  }
  if (place.folderId == null || !library.folders.some((f) => f.id === place.folderId)) return library;
  if (clip.folderId === place.folderId) return library;
  const rest = library.clips.filter((c) => c.id !== id);
  let at = -1;
  rest.forEach((c, i) => { if (c.folderId === place.folderId) at = i; });
  const moved = { ...clip, folderId: place.folderId };
  const clips = at < 0 ? [...rest, moved] : [...rest.slice(0, at + 1), moved, ...rest.slice(at + 1)];
  return { ...library, clips };
}

/** A second copy of a clip right after it: same video and times, its own place in the export. */
export function duplicateClip(library: ClipLibrary, id: string, newId: string): ClipLibrary {
  const at = library.clips.findIndex((c) => c.id === id);
  const clip = library.clips[at];
  if (!clip) return library;
  if (library.clips.some((c) => c.id === newId)) throw new Error("The new clip id already exists.");
  const copy: LibraryClip = { ...clip, id: newId, name: `${clip.name} copy`, ...(clip.slide ? { file: { ...clip.file, path: SLIDE_PREFIX + newId } } : {}) };
  return { ...library, clips: [...library.clips.slice(0, at + 1), copy, ...library.clips.slice(at + 1)] };
}

export function renameClip(library: ClipLibrary, id: string, name: string): ClipLibrary {
  const clean = name.trim();
  if (!clean) throw new Error("Give the clip a name.");
  const clip = library.clips.find((c) => c.id === id);
  if (clip?.slide) return patchSlide(library, id, { title: clean });
  return patchClip(library, id, { name: clean });
}

/** One imported video and what was cut from it. */
export interface SourceUse {
  readonly path: string;
  readonly clips: number;
  readonly seconds: number;
}

export function sourceUse(library: ClipLibrary, path: string): SourceUse {
  const clips = library.clips.filter((c) => !c.slide && c.file.path === path);
  return { path, clips: clips.length, seconds: clips.reduce((sum, c) => sum + (c.end - c.start), 0) };
}

/** Removes every clip cut from one video (the caller confirms first). Title slides stay. */
export function removeSource(library: ClipLibrary, path: string): ClipLibrary {
  return { ...library, clips: library.clips.filter((c) => c.slide || c.file.path !== path) };
}

/**
 * Points the clips of a moved or renamed video at its new file. Clips that would
 * run past the end of a shorter file are refused, so no clip silently changes.
 */
export function relinkSource(library: ClipLibrary, oldPath: string, file: LocalMediaFile, duration?: number): ClipLibrary {
  const clips = library.clips.filter((c) => !c.slide && c.file.path === oldPath);
  if (duration != null && clips.some((c) => c.end > duration + 0.05)) throw new Error("This file is shorter than the clips cut from the original video. Choose the same recording.");
  return { ...library, clips: library.clips.map((c) => (!c.slide && c.file.path === oldPath ? { ...c, file, ...(duration != null ? { duration } : {}) } : c)) };
}

export interface ClipFilter {
  readonly query?: string;
  readonly sourcePath?: string | null;
}

/** The clips a search shows: by words in the clip, folder or video name, and by one video. */
export function filterClips(library: ClipLibrary, filter: ClipFilter): LibraryClip[] {
  const words = (filter.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const folders = new Map(library.folders.map((f) => [f.id, f.name.toLowerCase()]));
  return library.clips.filter((c) => {
    if (filter.sourcePath && (c.slide || c.file.path !== filter.sourcePath)) return false;
    const text = `${c.name} ${folders.get(c.folderId) ?? ""} ${c.file.name}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
