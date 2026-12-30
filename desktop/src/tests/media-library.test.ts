import { describe, expect, it } from "vitest";
import { addClip, addSlide, dropClip, duplicateClip, EMPTY_LIBRARY, exportJobs, filterClips, relinkSource, removeSource, renameClip, sourceUse } from "../services/export/clip-library";
import { dropSide } from "../ui/clip-drag";
import { blocksBrowserKey, tidyMenu } from "../ui/context-menu";
import { DEFAULT_LAYOUT, presetLayout } from "../ui/workspace";
import { isVideoName } from "../services/shell/tauri-shell";

const source = (name: string) => ({ path: `/video/${name}.mp4`, name: `${name}.mp4`, sourceUrl: `asset://${name}` });
const clip = (id: string, video: string, folderId: string, start = 1) => ({ id, file: source(video), start, end: start + 4, duration: 60, folderId });
/** a, b from the first match in Build-up; c from the second match in High press. */
const library = () => [clip("a", "first-half", "build-up"), clip("b", "first-half", "build-up", 10), clip("c", "second-half", "high-press")].reduce(addClip, EMPTY_LIBRARY);
const order = (lib: ReturnType<typeof library>) => lib.clips.map((c) => c.id).join("");

describe("clips from several videos in one ordered list", () => {
  it("a clip dropped before or after another takes that place and that folder", () => {
    const before = dropClip(library(), "c", { clipId: "a", after: false });
    expect(order(before)).toBe("cab");
    expect(before.clips[0]!.folderId).toBe("build-up");
    expect(order(dropClip(library(), "a", { clipId: "c", after: true }))).toBe("bca");
    expect(order(dropClip(library(), "a", { clipId: "b", after: false }))).toBe("abc");
  });
  it("in the export order a clip only changes place, never folder", () => {
    const moved = dropClip(library(), "c", { clipId: "a", after: false }, true);
    expect(order(moved)).toBe("cab");
    expect(moved.clips[0]!.folderId).toBe("high-press");
    expect(exportJobs(moved, "merged", "1080p")[0]!.clips.map((c) => c.file.name)).toEqual(["second-half.mp4", "first-half.mp4", "first-half.mp4"]);
  });
  it("a clip dropped on a folder goes to the end of that folder and keeps its video and times", () => {
    const moved = dropClip(library(), "a", { folderId: "high-press", after: true });
    expect(order(moved)).toBe("bca");
    expect(moved.clips[2]).toMatchObject({ folderId: "high-press", start: 1, end: 5, file: { path: "/video/first-half.mp4" } });
    expect(order(dropClip(library(), "a", { folderId: "set-pieces", after: true }))).toBe("bca");
    expect(dropClip(library(), "a", { folderId: "build-up", after: true })).toEqual(library());
    expect(dropClip(library(), "a", { folderId: "nowhere", after: true })).toEqual(library());
    expect(dropClip(library(), "a", { clipId: "a", after: true })).toEqual(library());
  });
  it("the pointer past the middle of a clip means after it", () => {
    const rect = { left: 100, top: 50, width: 200, height: 40 };
    expect(dropSide(rect, 199, 0, "x")).toBe(false);
    expect(dropSide(rect, 201, 0, "x")).toBe(true);
    expect(dropSide(rect, 0, 69, "y")).toBe(false);
    expect(dropSide(rect, 0, 71, "y")).toBe(true);
  });
  it("a copy sits right after its clip with the same video and times", () => {
    const copied = duplicateClip(library(), "a", "a2");
    expect(order(copied)).toBe("aa2bc");
    expect(copied.clips[1]).toMatchObject({ name: "Build-up 01 copy", start: 1, end: 5, folderId: "build-up" });
    expect(() => duplicateClip(library(), "a", "b")).toThrow();
    const slides = duplicateClip(addSlide(EMPTY_LIBRARY, { id: "s", folderId: "build-up", title: "Press" }), "s", "s2");
    expect(slides.clips.map((c) => c.file.path)).toEqual(["slide:s", "slide:s2"]);
  });
  it("renaming needs a name; a title slide's name is its title", () => {
    expect(renameClip(library(), "a", "  Goal kick  ").clips[0]!.name).toBe("Goal kick");
    expect(() => renameClip(library(), "a", "  ")).toThrow("Give the clip a name.");
    const slide = renameClip(addSlide(EMPTY_LIBRARY, { id: "s", folderId: "build-up", title: "Old" }), "s", "New");
    expect(slide.clips[0]).toMatchObject({ name: "New", slide: { title: "New" } });
  });
});

describe("match videos in the library", () => {
  it("counts the clips and seconds cut from one video", () => {
    expect(sourceUse(library(), "/video/first-half.mp4")).toEqual({ path: "/video/first-half.mp4", clips: 2, seconds: 8 });
    expect(sourceUse(library(), "/video/other.mp4").clips).toBe(0);
  });
  it("removing a video removes only its clips; title slides stay", () => {
    const withSlide = addSlide(library(), { id: "s", folderId: "build-up", title: "Press" });
    expect(order(removeSource(withSlide, "/video/first-half.mp4"))).toBe("cs");
  });
  it("a moved video takes its clips with it, and a shorter file is refused", () => {
    const moved = relinkSource(library(), "/video/first-half.mp4", source("renamed"), 60);
    expect(moved.clips.map((c) => c.file.name)).toEqual(["renamed.mp4", "renamed.mp4", "second-half.mp4"]);
    expect(moved.clips[1]).toMatchObject({ start: 10, end: 14 });
    expect(() => relinkSource(library(), "/video/first-half.mp4", source("short"), 12)).toThrow(/shorter/);
    expect(relinkSource(library(), "/video/first-half.mp4", source("unknown")).clips[0]!.duration).toBe(60);
  });
  it("search matches clip, folder and video names, and can be limited to one video", () => {
    const ids = (query: string, sourcePath?: string) => filterClips(library(), { query, sourcePath }).map((c) => c.id).join("");
    expect(ids("")).toBe("abc");
    expect(ids("BUILD 02")).toBe("b");
    expect(ids("second-half")).toBe("c");
    expect(ids("press")).toBe("c");
    expect(ids("", "/video/first-half.mp4")).toBe("ab");
    expect(ids("press", "/video/first-half.mp4")).toBe("");
  });
  it("only video files are imported from a drop", () => {
    expect(["match.MP4", "half.mov", "a.b.mkv"].every(isVideoName)).toBe(true);
    expect(["notes.pdf", "mp4", ".mp4", "clip.mp4.txt"].some(isVideoName)).toBe(false);
  });
});

describe("the window behaves like a program, not a web page", () => {
  it("browser keys are blocked", () => {
    for (const key of ["r", "p", "f", "u", "+", "-", "0"]) expect(blocksBrowserKey(key, true, false)).toBe(true);
    expect(blocksBrowserKey("F5", false, false)).toBe(true);
    expect(blocksBrowserKey("ArrowLeft", false, false, true)).toBe(true);
  });
  it("the studio's own keys pass", () => {
    for (const key of ["z", "y", "d", "a", "s", "c", "v"]) expect(blocksBrowserKey(key, true, false)).toBe(false);
    for (const key of ["f", "p", " ", "o", "[", "ArrowLeft", "0"]) expect(blocksBrowserKey(key, false, false)).toBe(false);
  });
  it("menus never open, close or double up on a separator", () => {
    const item = { label: "x", run: () => undefined };
    const sep = { separator: true as const };
    expect(tidyMenu([sep, item, sep, sep, item, sep])).toEqual([item, sep, item]);
    expect(tidyMenu([sep, sep])).toEqual([]);
  });
  it("a workspace's factory arrangement shows its panels and keeps the widths the user dragged", () => {
    const mine = { ...DEFAULT_LAYOUT, mediaWidth: 333, inspectorWidth: 400, focus: true };
    expect(presetLayout(mine, "analysis")).toMatchObject({ media: true, tagging: true, timeline: true, inspector: false, tools: false, mediaWidth: 333, focus: false });
    expect(presetLayout(mine, "annotation")).toMatchObject({ media: false, tagging: false, inspector: true, tools: true, panel: "inspector", inspectorWidth: 400 });
    expect(presetLayout(mine, "tactical")).toMatchObject({ tools: true, inspector: true, panel: "settings", tagging: false });
    expect(presetLayout(mine, "performance")).toMatchObject({ inspector: true, panel: "monitor", tools: false, tagging: false, timeline: true });
  });
});
