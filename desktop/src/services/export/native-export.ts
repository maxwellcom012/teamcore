import type { Annotation, AnnotationScene } from "../../core/contracts/telestration-engine";
import { entrancePhase } from "../../editor/presentation";
import { hasMotion } from "../../core/motion/model";
import { motionCuts } from "../../editor/motion";
import { GROW_STEPS, MATTE_SCALE, SEED_RADIUS, seedShare } from "../video/pitch-model";

/**
 * Native export planning. Every clip is cut, composited and encoded by the
 * bundled FFmpeg on this computer in one pass: drawings are still pictures laid
 * over the frames they are visible on, and players are put back in front with
 * the pitch table. No frame is ever captured from the app window.
 */

export interface EncoderChoice {
  readonly id: string;
  readonly label: string;
  /** True when the graphics card does the encoding. */
  readonly hardware: boolean;
  readonly args: readonly string[];
}

const SOFTWARE: EncoderChoice = { id: "libx264", label: "Processor", hardware: false, args: ["-c:v", "libx264", "-preset", "veryfast", "-crf", "19"] };

/** Encoders worth trying on this system, fastest first; the processor one always works. */
export function encoderCandidates(platform: string): EncoderChoice[] {
  const system = platform.toLowerCase();
  if (system.includes("mac")) {
    return [{ id: "h264_videotoolbox", label: "Apple graphics", hardware: true, args: ["-c:v", "h264_videotoolbox", "-b:v", "14M", "-allow_sw", "1"] }, SOFTWARE];
  }
  if (system.includes("win") || system.includes("linux")) {
    return [
      { id: "h264_nvenc", label: "NVIDIA graphics", hardware: true, args: ["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", "21", "-b:v", "0"] },
      { id: "h264_qsv", label: "Intel graphics", hardware: true, args: ["-c:v", "h264_qsv", "-preset", "veryfast", "-global_quality", "21"] },
      { id: "h264_amf", label: "AMD graphics", hardware: true, args: ["-c:v", "h264_amf", "-quality", "speed", "-rc", "cqp", "-qp_i", "20", "-qp_p", "22"] },
      SOFTWARE,
    ];
  }
  return [SOFTWARE];
}

/** A half-second test encode: an encoder is used only if this really succeeds. */
export function encoderProbeArgs(encoder: EncoderChoice): string[] {
  return ["-hide_banner", "-v", "error", "-f", "lavfi", "-i", "color=c=black:s=640x360:r=30", "-frames:v", "15", "-pix_fmt", "yuv420p", ...encoder.args, "-f", "null", "-"];
}

export interface SourceInfo {
  readonly width: number;
  readonly height: number;
  readonly frameRate: number;
  readonly hasAudio: boolean;
}

/** Reads `ffprobe -show_entries stream=codec_type,width,height,avg_frame_rate -of json`. */
export function parseProbe(json: string): SourceInfo {
  const parsed = JSON.parse(json) as { streams?: Array<Record<string, unknown>> };
  const streams = parsed.streams ?? [];
  const video = streams.find((s) => s["codec_type"] === "video");
  if (!video) throw new Error("This file has no video picture.");
  const [numerator, denominator] = String(video["avg_frame_rate"] ?? "0/1").split("/").map(Number);
  const rate = denominator ? (numerator ?? 0) / denominator : 0;
  return {
    width: Number(video["width"]) || 0,
    height: Number(video["height"]) || 0,
    frameRate: Number.isFinite(rate) && rate > 0 ? rate : 0,
    hasAudio: streams.some((s) => s["codec_type"] === "audio"),
  };
}

export function probeArgs(path: string): string[] {
  return ["-v", "error", "-show_entries", "stream=codec_type,width,height,avg_frame_rate", "-of", "json", path];
}

/** Output frame rate: the source's own, never above 60 (no invented frames). */
export function outputFrameRate(sourceRate: number): number {
  if (!(sourceRate > 0)) return 30;
  return Math.min(60, Math.round(sourceRate * 100) / 100);
}

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

/** Largest even-sized picture with the source's shape inside the output frame. */
export function fitPicture(source: { width: number; height: number }, frame: { width: number; height: number }) {
  const scale = Math.min(frame.width / source.width, frame.height / source.height);
  const width = Math.min(frame.width, even(source.width * scale));
  const height = Math.min(frame.height, even(source.height * scale));
  return { width, height, x: Math.floor((frame.width - width) / 2), y: Math.floor((frame.height - height) / 2) };
}

export interface OverlayInterval {
  /** Seconds from the start of the clip. */
  readonly from: number;
  readonly to: number;
  readonly sampleTime?: number;
  readonly ground: readonly Annotation[];
  readonly top: readonly Annotation[];
  /** Everything shown in this stretch, in paint order. */
  readonly visible?: readonly Annotation[];
}

/**
 * Splits a clip into stretches during which the same drawings are visible.
 * Stretches with no drawings are left out.
 */
export function overlayIntervals(scene: AnnotationScene, clipStart: number, clipEnd: number, frameRate: number): OverlayInterval[] {
  const fps = frameRate > 0 ? frameRate : 30;
  const shown = scene.annotations.filter((a) => !a.hidden && scene.layerVisibility[a.layer]);
  const span = (a: Annotation) => [a.startFrame / fps, a.endFrame == null ? Number.POSITIVE_INFINITY : (a.endFrame + 1) / fps] as const;
  const cuts = new Set<number>([clipStart, clipEnd]);
  for (const a of shown) {
    for (const t of span(a)) if (t > clipStart && t < clipEnd) cuts.add(t);
    // Animated graphics are cut where their motion starts and stops changing; older ones at their entrance steps.
    if (hasMotion(a.motion)) { for (const t of motionCuts(a, fps)) if (t > clipStart && t < clipEnd) cuts.add(t); continue; }
    const duration = a.style.motionSeconds ?? 0;
    if (duration > 0) for (let step = 1; step <= 12; step++) {
      const time = a.startFrame / fps + duration * step / 12;
      if (time > clipStart && time < clipEnd) cuts.add(time);
    }
  }
  const times = [...cuts].sort((a, b) => a - b);
  const out: OverlayInterval[] = [];
  const same = (a: readonly Annotation[], b: readonly Annotation[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  for (let i = 0; i + 1 < times.length; i += 1) {
    const from = times[i]!, to = times[i + 1]!;
    if (to - from < 1e-6) continue;
    const middle = (from + to) / 2;
    const visible = shown.filter((a) => { const [s, e] = span(a); return middle >= s && middle < e; });
    if (!visible.length) continue;
    const ground = visible.filter((a) => a.layer === "ground");
    const top = visible.filter((a) => a.layer !== "ground");
    const last = out[out.length - 1];
    if (last && Math.abs(last.to - (from - clipStart)) < 1e-6 && same(last.ground, ground) && same(last.top, top) && visible.every(a => hasMotion(a.motion) ? false : entrancePhase(a, middle, fps) === entrancePhase(a, last.sampleTime ?? middle, fps))) {
      out[out.length - 1] = { ...last, to: to - clipStart };
    } else out.push({ from: from - clipStart, to: to - clipStart, ground, top, visible, sampleTime: middle });
  }
  return out;
}

export interface OverlayFile {
  readonly path: string;
  readonly from: number;
  readonly to: number;
  readonly layer: "ground" | "top";
  /** Numbered PNG sequence, repeated by the local video processor; static overlays have none. */
  readonly motionFps?: number;
  /** False for a sequence that covers its whole stretch (a graphic following a player) and must not repeat. */
  readonly loop?: boolean;
}

export interface KeyPlan {
  /** Raw RGB24 Hald table written by the pitch model. */
  readonly tablePath: string;
  readonly tableSide: number;
  /** Speck removal: 0 off, 1 normal, 2 strong. */
  readonly cleanup: number;
  /** Pixels shaved off every player edge (0..2). */
  readonly tighten: number;
  /** Edge-only green reflection removal, 0..1. */
  readonly despill: number;
  /** Edge ramp in 0..1. */
  readonly ramp: readonly [number, number];
}

export interface SegmentPlan {
  readonly input: string;
  readonly start: number;
  readonly duration: number;
  readonly source: SourceInfo;
  readonly frame: { width: number; height: number };
  readonly frameRate: number;
  readonly overlays: readonly OverlayFile[];
  readonly key: KeyPlan | null;
  readonly encoder: EncoderChoice;
  /** Add silence when the source has no sound, so joined clips all match. */
  readonly silenceIfMute: boolean;
  /** Pause block: the single frame at `start` is held for `duration` seconds. */
  readonly hold?: boolean;
  readonly output: string;
}

const seconds = (value: number) => value.toFixed(6).replace(/000$/, "");
const between = (o: { from: number; to: number }) => `between(t,${seconds(o.from)},${seconds(o.to)})`;

/** The FFmpeg command for one clip: cut, scale, drawings, players in front, encode. */
export function segmentArgs(plan: SegmentPlan): string[] {
  const fit = fitPicture(plan.source, plan.frame);
  const args = ["-hide_banner", "-y", "-ss", seconds(plan.start), "-t", seconds(plan.hold ? 1 : plan.duration), "-i", plan.input];
  let next = 1;
  const ground = plan.overlays.filter((o) => o.layer === "ground").map((o) => ({ ...o, index: next++ }));
  const top = plan.overlays.filter((o) => o.layer === "top").map((o) => ({ ...o, index: next++ }));
  for (const o of [...ground, ...top]) {
    if (o.motionFps) args.push(...(o.loop === false ? [] : ["-stream_loop", "-1"]), "-framerate", String(o.motionFps), "-start_number", "0");
    args.push("-i", o.path);
  }
  const keyed = plan.key && ground.length ? plan.key : null;
  let tableIndex = -1;
  if (keyed) {
    tableIndex = next++;
    args.push("-f", "rawvideo", "-pixel_format", "rgb24", "-video_size", `${keyed.tableSide}x${keyed.tableSide}`, "-i", keyed.tablePath);
  }
  let silenceIndex = -1;
  // A held frame has no sound of its own: it is silent whenever the video around it has a sound track.
  if (plan.hold ? plan.source.hasAudio || plan.silenceIfMute : !plan.source.hasAudio && plan.silenceIfMute) {
    silenceIndex = next++;
    args.push("-f", "lavfi", "-t", seconds(plan.duration), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000");
  }

  const graph: string[] = [plan.hold
    ? `[0:v]${DEINTERLACE},trim=end_frame=1,setpts=PTS-STARTPTS,scale=${fit.width}:${fit.height}:flags=bicubic,setsar=1,tpad=stop_mode=clone:stop_duration=${seconds(plan.duration)},fps=${plan.frameRate},trim=duration=${seconds(plan.duration)}[v0]`
    : `[0:v]${DEINTERLACE},scale=${fit.width}:${fit.height}:flags=bicubic,setsar=1,fps=${plan.frameRate}[v0]`];
  let current = "v0";
  let step = 0;
  const overlay = (input: string, enable: string) => {
    const label = `s${step++}`;
    graph.push(`[${current}]${input}overlay=enable='${enable}':eof_action=repeat[${label}]`);
    current = label;
  };
  if (keyed) {
    const low = Math.round(keyed.ramp[0] * 255), high = Math.max(low + 1, Math.round(keyed.ramp[1] * 255));
    const matte = { width: even(fit.width * MATTE_SCALE), height: even(fit.height * MATTE_SCALE) };
    // Same matte steps as the preview (pitch-model refineMatte): certain + generous tables,
    // speck removal, growth into touching uncertain colours, edge tighten, feather.
    graph.push(
      "[v0]split=2[bg][ks]",
      "[ks]split=2[kc0][km0]",
      "[kc0]format=gbrp[kc]",
      `[km0]scale=${matte.width}:${matte.height}:flags=bilinear,format=gbrp[km]`,
      `[km][${tableIndex}:v]haldclut,split=2[kh1][kh2]`,
      "[kh1]extractplanes=r[kst]",
      `[kh2]extractplanes=g,split=${GROW_STEPS}${Array.from({ length: GROW_STEPS }, (_, i) => `[kw${i}]`).join("")}`,
    );
    const share = seedShare(keyed.cleanup);
    if (share > 0) {
      graph.push(
        "[kst]split=2[ksa][ksb]",
        `[ksb]avgblur=sizeX=${SEED_RADIUS}:sizeY=${SEED_RADIUS},lut=y='if(gte(val,${Math.round(share * 255)}),255,0)'[ksp]`,
        "[ksa][ksp]blend=all_mode=darken[kx0]",
      );
    } else graph.push("[kst]null[kx0]");
    for (let i = 0; i < GROW_STEPS; i += 1) {
      graph.push(
        `[kx${i}]split=2[ka${i}][kb${i}]`,
        `[kb${i}]dilation[kd${i}]`,
        `[kd${i}][kw${i}]blend=all_mode=darken[kg${i}]`,
        `[ka${i}][kg${i}]blend=all_mode=lighten[kx${i + 1}]`,
      );
    }
    const tighten = "erosion,".repeat(Math.min(2, Math.max(0, Math.round(keyed.tighten))));
    graph.push(
      `[kx${GROW_STEPS}]${tighten}avgblur=sizeX=1:sizeY=1,scale=${fit.width}:${fit.height}:flags=bilinear,lut=y='clip((val-${low})*255/${high - low},0,255)'[matte]`,
    );
    if (keyed.despill > 0) {
      const strength = Math.min(1, keyed.despill);
      graph.push(
        "[matte]split=2[finalmatte][edge0]",
        `[edge0]lut=y='4*val*(255-val)/255*${strength}'[edge]`,
        "[kc]split=2[original][correct0]",
        "[correct0]format=rgba,despill=type=green:mix=0.5:expand=0:red=0:green=-1:blue=0:brightness=0:alpha=0,format=gbrp[corrected]",
        "[original][corrected][edge]maskedmerge[color]",
        "[color][finalmatte]alphamerge[fg]",
      );
    } else graph.push("[kc][matte]alphamerge[fg]");
    current = "bg";
  }
  const pictureInput = (o: typeof ground[number]) => {
    if (!o.motionFps) return `[${o.index}:v]`;
    const label = `motion${o.index}`;
    graph.push(`[${o.index}:v]setpts=PTS+${seconds(o.from)}/TB[${label}]`);
    return `[${label}]`;
  };
  for (const o of ground) overlay(pictureInput(o), between(o));
  if (keyed) overlay("[fg]", ground.map(between).join("+"));
  for (const o of top) overlay(pictureInput(o), between(o));
  graph.push(`[${current}]pad=${plan.frame.width}:${plan.frame.height}:${fit.x}:${fit.y}:color=0x05090c,format=yuv420p[v]`);

  args.push("-filter_complex", graph.join(";"), "-map", "[v]");
  const sourceSound = plan.source.hasAudio && !plan.hold;
  if (sourceSound) args.push("-map", "0:a:0");
  else if (silenceIndex >= 0) args.push("-map", `${silenceIndex}:a:0`);
  args.push(...plan.encoder.args, "-g", String(Math.round(plan.frameRate * 2)), "-video_track_timescale", "90000");
  if (sourceSound || silenceIndex >= 0) args.push("-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2");
  args.push("-t", seconds(plan.duration), "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", plan.output);
  return args;
}

export interface SlidePlan {
  /** Finished picture of the title card, already the size of the output frame. */
  readonly image: string;
  readonly seconds: number;
  readonly frame: { width: number; height: number };
  readonly frameRate: number;
  readonly encoder: EncoderChoice;
  /** Silent sound track, so it joins clips that have sound. */
  readonly sound: boolean;
  readonly output: string;
}

/** Rebuilds whole pictures only for frames the file marks as interlaced; progressive footage passes through untouched. */
export const DEINTERLACE = "bwdif=mode=send_frame:parity=auto:deint=interlaced";

/** The FFmpeg command for a title card: one picture shown for a few seconds. */
export function slideArgs(plan: SlidePlan): string[] {
  const args = ["-hide_banner", "-y", "-loop", "1", "-framerate", String(plan.frameRate), "-t", seconds(plan.seconds), "-i", plan.image];
  if (plan.sound) args.push("-f", "lavfi", "-t", seconds(plan.seconds), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000");
  args.push("-filter_complex", `[0:v]scale=${plan.frame.width}:${plan.frame.height}:flags=bicubic,setsar=1,fps=${plan.frameRate},format=yuv420p[v]`, "-map", "[v]");
  if (plan.sound) args.push("-map", "1:a:0");
  args.push(...plan.encoder.args, "-g", String(Math.round(plan.frameRate * 2)), "-video_track_timescale", "90000");
  if (plan.sound) args.push("-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2");
  args.push("-t", seconds(plan.seconds), "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", plan.output);
  return args;
}

/** List file for joining finished clips without encoding them again. */
export function concatList(paths: readonly string[]): string {
  return paths.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'\n`).join("");
}

export function concatArgs(listPath: string, output: string): string[] {
  return ["-hide_banner", "-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", "-movflags", "+faststart", output];
}

/** Seconds encoded so far, from one line of FFmpeg's `-progress` output. */
export function progressSeconds(line: string): number | null {
  const match = /^out_time_(us|ms)=(\d+)/.exec(line.trim());
  return match ? Number(match[2]) / 1_000_000 : null;
}
