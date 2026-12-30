import { describe, expect, it } from "vitest";
import { addClip, EMPTY_LIBRARY, patchClip, retimeClip, splitClip } from "../services/export/clip-library";
import { addClipsToPlaylist, addMarker, createPlaylist, createTimelineDocument, markersForSource, movePlaylistClip, moveTrack, patchMarker, patchPlaylist, patchTrack, playlistClips, playlistFileName, removeMarker, removePlaylistClip, restoreProjectSnapshot, restoreTimeline, serializeProjectSnapshot, setActivePlaylist, syncTracks } from "../core/timeline/model";
import { createTimelineStore } from "../core/timeline/store";
import { fitViewport, frameRange, panViewport, rangeWithBasis, revealTime, snapRange, snapTime, timeRange, zoomViewport } from "../core/timeline/time";

const file = { path: "/match.mp4", name: "match.mp4", sourceUrl: "asset://match" };
const library = () => {
  let value = addClip(EMPTY_LIBRARY, { id: "a", file, start: 2, end: 5, duration: 60, folderId: "build-up" });
  value = addClip(value, { id: "b", file, start: 10, end: 14, duration: 60, folderId: "high-press" });
  return addClip(value, { id: "c", file, start: 20, end: 24, duration: 60, folderId: "build-up" });
};

describe("phase 5 frame and viewport maths", () => {
  it("stores integer frame boundaries and preserves a non-zero source start", () => {
    const range = frameRange(10.02, 12.04, 25, 60);
    expect(range.timing).toEqual({ basis: "frame", frameRate: 25, startFrame: 251, endFrameExclusive: 301 });
    expect(range.start).toBe(10.04);
    expect(range.end).toBe(12.04);
  });
  it("keeps a time-based fallback explicitly different from frame-based timing", () => {
    expect(timeRange(1.23456789, 2.3456789).timing).toEqual({ basis: "time" });
    expect(rangeWithBasis({ start: 1, end: 2 }, 25, 60, false).timing.basis).toBe("time");
  });
  it("snaps the dragged edge, or the nearest edge of a moved block", () => {
    expect(snapTime(10.04, [0, 10, 20], 0.05)).toBe(10);
    expect(snapRange({ start: 9.96, end: 12 }, "start", [10], 0.05)).toEqual({ start: 10, end: 12 });
    expect(snapRange({ start: 9.96, end: 12.04 }, "move", [10, 12], 0.05)).toEqual({ start: 10, end: 12.08 });
  });
  it("zooms around an anchor, pans within the source and reveals the playhead", () => {
    const view = { start: 100, length: 60 };
    const zoomed = zoomViewport(view, 2, 130, 1000);
    expect(zoomed.length).toBe(30);
    expect(zoomed.start).toBe(115);
    expect(panViewport(zoomed, 20, 1000)).toEqual({ start: 135, length: 30 });
    expect(revealTime(zoomed, 400, 1000).start).toBe(385);
    expect(fitViewport(90)).toEqual({ start: 0, length: 90 });
  });
});

describe("phase 5 timeline document", () => {
  it("adds, edits, orders and removes source-scoped markers", () => {
    let doc = createTimelineDocument(library());
    doc = addMarker(doc, { id: "m", sourcePath: file.path, time: 12, label: "Review press", category: "review", color: "#fff" });
    doc = addMarker(doc, { id: "other", sourcePath: "/other.mp4", time: 2, label: "Other", category: "note", color: "#fff" });
    doc = patchMarker(doc, "m", { time: 11, label: "  Final  " });
    expect(markersForSource(doc, file.path)).toEqual([expect.objectContaining({ id: "m", time: 11, label: "Final" })]);
    expect(removeMarker(doc, "m").markers).toHaveLength(1);
  });
  it("keeps a playlist as real ordered clip references and supports editing", () => {
    let doc = createPlaylist(createTimelineDocument(library()), { id: "p", name: "Highlights", clipIds: ["a", "c"] });
    doc = addClipsToPlaylist(doc, "p", ["b", "a"]);
    doc = movePlaylistClip(doc, "p", "b", -1);
    expect(playlistClips(library(), doc.playlists[0]).map((clip) => clip.id)).toEqual(["a", "b", "c"]);
    doc = removePlaylistClip(doc, "p", "a");
    doc = patchPlaylist(doc, "p", { name: "Review", description: "For staff", gapSeconds: 1.5 });
    expect(doc.playlists[0]).toMatchObject({ name: "Review", description: "For staff", gapSeconds: 1.5, clipIds: ["b", "c"] });
    expect(setActivePlaylist(doc, "p").activePlaylistId).toBe("p");
    expect(playlistFileName(doc.playlists[0]!)).toBe("TeamCore-Review.mp4");
  });
  it("keeps track visibility, lock, height and order durable", () => {
    let doc = createTimelineDocument(library());
    doc = patchTrack(doc, "event:build-up", { visible: false, locked: true, height: 44 });
    doc = moveTrack(doc, "event:build-up", -1);
    const restored = restoreTimeline(JSON.stringify(doc), library());
    expect(restored.tracks.find((track) => track.id === "event:build-up")).toMatchObject({ visible: false, locked: true, height: 44 });
    expect(restored.tracks.findIndex((track) => track.id === "event:build-up")).toBeLessThan(restored.tracks.length - 1);
  });
  it("restores a single recovery snapshot and rejects malformed data", () => {
    const lib = patchClip(library(), "a", { selected: false });
    const doc = createPlaylist(createTimelineDocument(lib), { id: "p", name: "Clips", clipIds: ["a"] });
    const restored = restoreProjectSnapshot(serializeProjectSnapshot(lib, doc));
    expect(restored?.library).toEqual(lib);
    expect(restored?.timeline.playlists[0]?.clipIds).toEqual(["a"]);
    expect(restoreProjectSnapshot("{bad")).toBeNull();
    expect(restoreTimeline(JSON.stringify({ version: 1, markers: [{ id: "bad" }] }), lib).markers).toEqual([]);
  });
  it("adds tracks for newly restored folders without dropping saved tracks", () => {
    const doc = syncTracks(createTimelineDocument(), library());
    expect(doc.tracks.some((track) => track.id === "event:build-up")).toBe(true);
  });
});

describe("phase 5 real timeline history", () => {
  it("undoes and redoes actual clip data, not only visual selection", () => {
    const store = createTimelineStore(library());
    store.commitLibrary("Move clip", (lib) => ({ ...lib, clips: lib.clips.map((clip) => clip.id === "a" ? { ...clip, start: 3, end: 6 } : clip) }));
    expect(store.get().library.clips[0]?.start).toBe(3);
    store.undo();
    expect(store.get().library.clips[0]?.start).toBe(2);
    store.redo();
    expect(store.get().library.clips[0]?.start).toBe(3);
    expect(store.get().dirty).toBe(true);
    store.markSaved(store.get().revision);
    expect(store.get().dirty).toBe(false);
  });
  it("restores marker and playlist deletion and clears redo after a new edit", () => {
    const store = createTimelineStore(library());
    store.commitDocument("Add marker", (doc) => addMarker(doc, { id: "m", sourcePath: file.path, time: 4, label: "Moment", category: "note", color: "#fff" }));
    store.commitDocument("Remove marker", (doc) => removeMarker(doc, "m"));
    store.undo();
    expect(store.get().document.markers).toHaveLength(1);
    store.undo();
    expect(store.get().document.markers).toHaveLength(0);
    store.redo();
    store.commitDocument("New playlist", (doc) => createPlaylist(doc, { id: "p", name: "New" }));
    expect(store.get().canRedo).toBe(false);
  });
  it("splits frame-based clips at the same frame boundary", () => {
    const timed = retimeClip(library(), "a", { start: 10, end: 12 }, { basis: "frame", frameRate: 30, startFrame: 300, endFrameExclusive: 360 });
    const split = splitClip(timed, "a", 11, "split");
    expect(split.clips[0]!.timing).toEqual({ basis: "frame", frameRate: 30, startFrame: 300, endFrameExclusive: 330 });
    expect(split.clips[1]!.timing).toEqual({ basis: "frame", frameRate: 30, startFrame: 330, endFrameExclusive: 360 });
    expect(split.clips[0]!.end).toBe(11);
  });
});
