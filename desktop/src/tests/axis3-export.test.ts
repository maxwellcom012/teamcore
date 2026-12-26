import { describe, expect, it } from "vitest";
import type { Annotation } from "../core/contracts/telestration-engine";
import { emptyScene } from "../editor/document";
import { retimed } from "../editor/timing";
import { createAnnotation, DEFAULT_STYLE } from "../editor/tools";
import { addSlide, EMPTY_LIBRARY, exportJobs, patchSlide, restoreLibrary } from "../services/export/clip-library";
import { runExport, type ExportDeps } from "../services/export/export-runner";
import { encoderCandidates, segmentArgs, slideArgs } from "../services/export/native-export";

const file = { path: "/video/match.mp4", name: "match.mp4", sourceUrl: "asset://match" };
const still = { ...DEFAULT_STYLE, live: false, motionSeconds: 0 };
const software = encoderCandidates("other");
const probe = JSON.stringify({ streams: [{ codec_type: "video", width: 1920, height: 1080, avg_frame_rate: "25/1" }, { codec_type: "audio" }] });

function harness(scene = emptyScene("clip")) {
  const ffmpeg: string[][] = [];
  const written: string[] = [];
  const clocks: Array<{ time: number; frame?: number }> = [];
  const deps: ExportDeps = {
    runTool: async (tool, args) => { if (tool === "ffmpeg") ffmpeg.push([...args]); return { code: 0, stdout: tool === "ffprobe" ? probe : "", stderr: "" }; },
    writeWorkFile: async (name) => { written.push(name); return `/cache/${name}`; },
    workPath: (name) => `/cache/${name}`,
    sceneFor: async () => ({ scene, frameRate: 25 }),
    renderOverlay: async (_a, _p, clock) => { if (clock) clocks.push(clock); return new Uint8Array(); },
    renderMotion: async (_a, _p, list, receive) => { for (const [i, c] of list.entries()) { clocks.push(c); await receive(new Uint8Array(), i); } },
    renderSlide: async () => new Uint8Array(),
    renderCaption: async () => new Uint8Array(),
    pitchTable: async () => null,
    onProgress: () => undefined,
    cancelled: () => false,
  };
  const options = { frame: { width: 1920, height: 1080 }, outputFor: () => "/out/final.mp4", encoders: software };
  return { ffmpeg, written, clocks, deps, options };
}

describe("pause blocks in the exported video", () => {
  it("holds the paused frame for its length, silently, between the two parts of the clip", async () => {
    const scene = { ...emptyScene("clip"), pauses: [{ id: "p", frame: 50, seconds: 3 }] };
    const h = harness(scene);
    await runExport([{ fileName: "final.mp4", clips: [{ id: "c", file, start: 1, end: 4, duration: 10 }] }], h.options, h.deps);
    const [before, hold, after, join] = h.ffmpeg.slice(-4);
    expect(before!.slice(0, 8)).toEqual(["-hide_banner", "-y", "-ss", "1.000", "-t", "1.000", "-i", file.path]);
    const graph = hold![hold!.indexOf("-filter_complex") + 1]!;
    expect(hold!.slice(2, 4)).toEqual(["-ss", "2.000"]);
    expect(graph).toContain("trim=end_frame=1");
    expect(graph).toContain("tpad=stop_mode=clone:stop_duration=3.000");
    expect(hold).toContain("anullsrc=channel_layout=stereo:sample_rate=48000");
    expect(hold).not.toContain("0:a:0");
    expect(hold![hold!.lastIndexOf("-t") + 1]).toBe("3.000");
    expect(after!.slice(2, 6)).toEqual(["-ss", "2.000", "-t", "2.000"]);
    expect(join).toContain("concat");
    expect([before, hold, after].map((a) => a!.at(-1))).toEqual(["/cache/segment1.mp4", "/cache/segment2.mp4", "/cache/segment3.mp4"]);
  });
  it("a graphic drawn on the paused frame is shown during the pause, from its delay", async () => {
    const text = { ...createAnnotation("text", [{ x: 0.2, y: 0.2 }], { style: still, frame: 50, count: 0 })!, endFrame: 50, startHold: 1 } as Annotation;
    const h = harness({ ...emptyScene("clip"), annotations: [text], pauses: [{ id: "p", frame: 50, seconds: 3 }] });
    await runExport([{ fileName: "final.mp4", clips: [{ id: "c", file, start: 1, end: 4, duration: 10 }] }], h.options, h.deps);
    const hold = h.ffmpeg.find((a) => a[a.indexOf("-filter_complex") + 1]!.includes("tpad"))!;
    expect(hold[hold.indexOf("-filter_complex") + 1]).toContain("between(t,1.000,3.000)");
    expect(h.ffmpeg[0]![h.ffmpeg[0]!.indexOf("-filter_complex") + 1]).not.toContain("overlay=");
  });
  it("a clip without pauses is still written straight to its file", async () => {
    const h = harness();
    await runExport([{ fileName: "final.mp4", clips: [{ id: "c", file, start: 1, end: 4, duration: 10 }] }], h.options, h.deps);
    expect(h.ffmpeg.filter((a) => a.includes("-filter_complex"))).toHaveLength(1);
    expect(h.ffmpeg.at(-1)!.at(-1)).toBe("/out/final.mp4");
  });
});

describe("a graphic that follows a player", () => {
  it("is drawn for every moment of its stretch, at the frame it is shown on, and never repeated", async () => {
    const ring = { ...createAnnotation("ring", [{ x: 0.4, y: 0.4 }, { x: 0.5, y: 0.5 }], { style: still, frame: 25, count: 0 })!, endFrame: 74, track: [{ frame: 25, dx: 0, dy: 0 }, { frame: 74, dx: 0.2, dy: 0 }] } as Annotation;
    const h = harness({ ...emptyScene("clip"), annotations: [ring] });
    await runExport([{ fileName: "final.mp4", clips: [{ id: "c", file, start: 0, end: 4, duration: 10 }] }], h.options, h.deps);
    expect(h.clocks).toHaveLength(50);
    expect(h.clocks[0]).toMatchObject({ time: 1, frame: 25 });
    expect(h.clocks.at(-1)!.frame).toBeCloseTo(74);
    const args = h.ffmpeg.at(-1)!;
    expect(args).not.toContain("-stream_loop");
    expect(args.slice(args.indexOf("-framerate"), args.indexOf("-framerate") + 2)).toEqual(["-framerate", "25"]);
  });
  it("moving its block on the timeline carries its key points; trimming an edge does not", () => {
    const ring = { ...createAnnotation("ring", [{ x: 0.4, y: 0.4 }, { x: 0.5, y: 0.5 }], { style: still, frame: 25, count: 0 })!, endFrame: 74, startHold: 1, track: [{ frame: 25, dx: 0, dy: 0 }] } as Annotation;
    const moved = retimed(ring, "move", { start: 2, end: 4 }, 25);
    expect(moved).toMatchObject({ startFrame: 50, endFrame: 99, track: [{ frame: 50, dx: 0, dy: 0 }] });
    expect(moved.startHold).toBeUndefined();
    const trimmed = retimed(ring, "end", { start: 1, end: 2 }, 25);
    expect(trimmed).toMatchObject({ startFrame: 25, endFrame: 49, startHold: 1, track: [{ frame: 25 }] });
    const open = retimed({ ...ring, endFrame: null }, "start", { start: 2, end: 10 }, 25);
    expect(open.endFrame).toBeNull();
  });
});

describe("title slides and clip names", () => {
  it("a slide is saved with the clips, restored, and exported in its place with a silent sound track", async () => {
    let library = addSlide(EMPTY_LIBRARY, { id: "s", folderId: "build-up", title: " Pressing ", seconds: 99 });
    library = patchSlide(library, "s", { subtitle: "First half", seconds: 4 });
    const restored = restoreLibrary(JSON.stringify(library));
    expect(restored.clips[0]).toMatchObject({ name: "Pressing", end: 4, slide: { title: "Pressing", subtitle: "First half" } });
    const jobs = exportJobs({ ...restored, clips: [...restored.clips, { id: "c", file, start: 1, end: 3, duration: 10, folderId: "build-up", name: "Build-up 01", selected: true }] }, "merged", "1080p");
    const h = harness();
    await runExport(jobs, { ...h.options, captions: true }, h.deps);
    const slide = h.ffmpeg.find((a) => a.includes("-loop"))!;
    expect(slide.slice(0, 10)).toEqual(["-hide_banner", "-y", "-loop", "1", "-framerate", "25", "-t", "4.000", "-i", "/cache/slide1.png"]);
    expect(slide).toContain("1:a:0");
    expect(h.written).toContain("clip2-caption.png");
    const clip = h.ffmpeg.find((a) => a.includes(file.path))!;
    expect(clip[clip.indexOf("-filter_complex") + 1]).toContain("between(t,0.000,2.000)");
  });
  it("clip names are left out unless asked for", async () => {
    const h = harness();
    await runExport([{ fileName: "final.mp4", clips: [{ id: "c", file, start: 1, end: 4, duration: 10, name: "Build-up 01" }] }], h.options, h.deps);
    expect(h.written.some((n) => n.includes("caption"))).toBe(false);
  });
  it("builds complete commands for a held frame and for a slide", () => {
    const source = { width: 1920, height: 1080, frameRate: 25, hasAudio: false };
    const mute = segmentArgs({ input: file.path, start: 2, duration: 3, source, frame: { width: 1920, height: 1080 }, frameRate: 25, overlays: [], key: null, encoder: software[0]!, silenceIfMute: false, output: "o.mp4", hold: true });
    expect(mute.join(" ")).not.toContain("anullsrc");
    expect(slideArgs({ image: "s.png", seconds: 3, frame: { width: 1280, height: 720 }, frameRate: 30, encoder: software[0]!, sound: false, output: "o.mp4" }).join(" ")).toContain("scale=1280:720");
  });
});
