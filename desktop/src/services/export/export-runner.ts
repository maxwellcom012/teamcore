import type { LocalMediaFile } from "../../core/contracts";
import type { Annotation, AnnotationScene } from "../../core/contracts/telestration-engine";
import type { ToolResult } from "../../core/contracts/video-engine";
import type { ExportJob } from "./clip-library";
import { isLive, loopPeriod, MOTION_FPS, needsTopPass } from "../../editor/materials";
import { clipPieces, isTracked, pausesOf, piecesDuration, presentedScene, TRACK_FPS, type ClipPiece } from "../../editor/timing";
import type { SequenceClip, SlideCard } from "./sequence";
import { ANIMATION_FPS, stretchBehaviour } from "../../editor/motion";
import {
  concatArgs, concatList, encoderProbeArgs, fitPicture, outputFrameRate, overlayIntervals, probeArgs, parseProbe, progressSeconds, segmentArgs, slideArgs,
  type EncoderChoice, type KeyPlan, type OverlayFile, type SourceInfo,
} from "./native-export";

/** Moment a picture is drawn for: presentation time, and the video frame followed graphics are placed at. */
export interface ExportClock { readonly time: number; readonly fps: number; readonly frame?: number }

/** Seconds a clip's name stays on screen when captions are on. */
export const CAPTION_SECONDS = 3;

export interface ExportDeps {
  runTool(tool: "ffmpeg" | "ffprobe", args: readonly string[], onLine?: (line: string) => void): Promise<ToolResult>;
  /** Writes a working file and returns its full path on disk. */
  writeWorkFile(name: string, bytes: Uint8Array): Promise<string>;
  /** Full path a working file will have (for files FFmpeg writes itself). */
  workPath(name: string): string;
  /** Drawings of this video and the frame rate their frame numbers use. */
  sceneFor(file: LocalMediaFile, info: SourceInfo): Promise<{ scene: AnnotationScene; frameRate: number }>;
  /** The given drawings as a transparent PNG of exactly this size. */
  renderOverlay(annotations: readonly Annotation[], picture: { width: number; height: number }, clock?: ExportClock, calibrations?: AnnotationScene["calibrations"], pass?: "ground" | "top"): Promise<Uint8Array>;
  /** Draw a short, repeating motion cycle offscreen; frames are handed off as they are made, never all kept in memory. */
  renderMotion?: (annotations: readonly Annotation[], picture: { width: number; height: number }, clocks: readonly ExportClock[], receive: (bytes: Uint8Array, index: number) => Promise<void>, calibrations?: AnnotationScene["calibrations"], pass?: "ground" | "top") => Promise<void>;
  /** A title card as a finished picture of exactly the output frame. */
  renderSlide?: (slide: SlideCard, frame: { width: number; height: number }) => Promise<Uint8Array>;
  /** A clip's name as a transparent caption picture of exactly this size. */
  renderCaption?: (text: string, picture: { width: number; height: number }) => Promise<Uint8Array>;
  /** Pitch table (raw Hald RGB) for this part of the video; null = isolation off. */
  pitchTable(file: LocalMediaFile, times: readonly number[]): Promise<{ bytes: Uint8Array; side: number; cleanup: number; tighten: number; despill: number; ramp: readonly [number, number] } | null>;
  onProgress(fraction: number, message: string): void;
  cancelled(): boolean;
}

export interface ExportOutcome {
  readonly files: readonly string[];
  readonly encoder: EncoderChoice;
  readonly seconds: number;
}

export class ExportCancelled extends Error {
  constructor() { super("Export cancelled."); }
}

/** First encoder whose short test encode really works on this computer. */
export async function pickEncoder(candidates: readonly EncoderChoice[], run: ExportDeps["runTool"]): Promise<EncoderChoice> {
  for (const candidate of candidates) {
    if (!candidate.hardware) return candidate;
    try {
      if ((await run("ffmpeg", encoderProbeArgs(candidate))).code === 0) return candidate;
    } catch { /* try the next one */ }
  }
  return candidates[candidates.length - 1]!;
}

function failure(result: ToolResult): Error {
  const lines = result.stderr.trim().split("\n").filter(Boolean);
  return new Error(`The video processor stopped: ${lines.slice(-2).join(" ") || "unknown error"}`);
}

interface ClipPlan {
  readonly clip: SequenceClip;
  /** Missing for a title card. */
  readonly video?: { readonly info: SourceInfo; readonly scene: AnnotationScene; readonly sceneRate: number; readonly pieces: readonly ClipPiece[] };
  readonly seconds: number;
}

/**
 * Renders every job on this computer. A clip is played in pieces: running
 * video, and stills held for its pause blocks. A job that ends up as one piece
 * is written straight to its file; otherwise the pieces are rendered one by
 * one and joined without a second encode.
 */
export async function runExport(
  jobs: readonly ExportJob[],
  options: { frame: { width: number; height: number }; frameRate?: number; outputFor: (job: ExportJob) => string; encoders: readonly EncoderChoice[]; captions?: boolean },
  deps: ExportDeps,
): Promise<ExportOutcome> {
  const started = Date.now();
  const stop = () => { if (deps.cancelled()) throw new ExportCancelled(); };
  deps.onProgress(0, "Preparing…");
  let encoder = await pickEncoder(options.encoders, deps.runTool);
  const software = options.encoders[options.encoders.length - 1]!;
  const files: string[] = [];
  const infos = new Map<string, SourceInfo>();
  const infoFor = async (file: LocalMediaFile) => {
    const known = infos.get(file.path);
    if (known) return known;
    const probed = await deps.runTool("ffprobe", probeArgs(file.path));
    if (probed.code !== 0) throw new Error(`"${file.name}" could not be read. Check that the video is still in the same place.`);
    const info = parseProbe(probed.stdout);
    infos.set(file.path, info);
    return info;
  };

  // What every clip is made of, before anything is rendered.
  const planned: Array<{ job: ExportJob; plans: ClipPlan[] }> = [];
  for (const job of jobs) {
    const plans: ClipPlan[] = [];
    for (const clip of job.clips) {
      stop();
      if (clip.slide) { plans.push({ clip, seconds: clip.end - clip.start }); continue; }
      const info = await infoFor(clip.file);
      const { scene, frameRate: sceneRate } = await deps.sceneFor(clip.file, info);
      const pieces = clipPieces(pausesOf(scene), sceneRate, clip.start, clip.end);
      plans.push({ clip, video: { info, scene: presentedScene(scene, sceneRate), sceneRate, pieces }, seconds: piecesDuration(pieces) });
    }
    planned.push({ job, plans });
  }
  const total = planned.reduce((sum, p) => sum + p.plans.reduce((s, c) => s + c.seconds, 0), 0) || 1;
  const count = jobs.reduce((sum, job) => sum + job.clips.length, 0);
  let finished = 0;
  let index = 0;
  let part = 0;

  const encode = async (build: (choice: EncoderChoice) => string[], length: number, label: string) => {
    const render = (choice: EncoderChoice) => deps.runTool("ffmpeg", build(choice), (line) => {
      const done = progressSeconds(line);
      if (done != null) deps.onProgress(Math.min(0.99, (finished + Math.min(length, done)) / total), `${label}: rendering…`);
    });
    stop();
    let result = await render(encoder);
    if (result.code !== 0 && !deps.cancelled() && encoder !== software) {
      // The graphics-card encoder refused this piece: finish the export on the processor.
      encoder = software;
      result = await render(encoder);
    }
    stop();
    if (result.code !== 0) throw failure(result);
    finished += length;
  };

  for (const { job, plans } of planned) {
    const output = options.outputFor(job);
    const normalizePath = (path: string) => path.replace(/\\/g, "/").toLowerCase();
    if (jobs.some((j) => j.clips.some((c) => normalizePath(c.file.path) === normalizePath(output)))) throw new Error("Choose an export filename different from the source video.");
    const joined = plans.reduce((sum, p) => sum + (p.video ? p.video.pieces.length : 1), 0) > 1;
    const segments: string[] = [];
    // Joined pieces must share one frame rate: the first video clip sets it.
    const lead = plans.find((p) => p.video)?.video;
    const frameRate = options.frameRate ?? (lead ? outputFrameRate(lead.info.frameRate) : 30);
    for (const plan of plans) {
      stop();
      index += 1;
      const label = `Clip ${index} of ${count}`;
      deps.onProgress(finished / total, `${label}: preparing…`);
      const target = () => { part += 1; return joined ? deps.workPath(`segment${part}.mp4`) : output; };
      if (!plan.video) {
        if (!deps.renderSlide) throw new Error("Title slides cannot be drawn here. Untick the slide or restart the program.");
        const image = await deps.writeWorkFile(`slide${index}.png`, await deps.renderSlide(plan.clip.slide!, options.frame));
        const file = target();
        await encode((choice) => slideArgs({ image, seconds: plan.seconds, frame: options.frame, frameRate, encoder: choice, sound: joined, output: file }), plan.seconds, label);
        segments.push(file);
        continue;
      }
      const { info, scene, sceneRate, pieces } = plan.video;
      const picture = fitPicture(info, options.frame);
      for (const [k, piece] of pieces.entries()) {
        stop();
        const length = piece.kind === "play" ? piece.to - piece.from : piece.seconds;
        const videoStart = piece.kind === "play" ? piece.from : piece.at;
        // Video frame shown `local` seconds into this piece: followed graphics are placed by it.
        const frameAt = (local: number) => (piece.kind === "play" ? (piece.from + local) * sceneRate : piece.frame);
        const intervals = overlayIntervals(scene, piece.present, piece.present + length, sceneRate);
        const overlays: OverlayFile[] = [];
        for (const [n, interval] of intervals.entries()) {
          for (const layer of ["ground", "top"] as const) {
            // Spotlight darkening and raised name cards of ground graphics belong to the pass painted over the players.
            const shown = interval.visible ?? [...interval.ground, ...interval.top];
            if (layer === "ground" ? !interval.ground.length : !needsTopPass(shown)) continue;
            stop();
            const prefix = `clip${index}${k ? `p${k}` : ""}-${n}-${layer}`;
            const follows = piece.kind === "play" && shown.some(isTracked);
            // Animation data: is this stretch still, repeating, or different at every moment?
            const behaviour = stretchBehaviour(shown, piece.present + interval.from, piece.present + interval.to, sceneRate);
            const livePeriod = loopPeriod(shown);
            // Two repeating motions only share one cycle when the longer is a whole number of the shorter.
            const cycles = typeof behaviour === "number" && livePeriod > 0 ? Math.max(behaviour, livePeriod) / Math.min(behaviour, livePeriod) : 1;
            const changing = behaviour === "changing" || Math.abs(cycles - Math.round(cycles)) > 1e-6;
            const repeating = typeof behaviour === "number" && !changing;
            if ((changing || repeating) && !deps.renderMotion) throw new Error("The motion renderer is unavailable, so animated graphics cannot be exported. Restart the program.");
            if ((changing || repeating) && deps.renderMotion) {
              // Every moment of a changing stretch is drawn; a repeating one is drawn for one cycle and repeated by the video processor.
              const cycle = Math.max(typeof behaviour === "number" ? behaviour : 0, livePeriod);
              const whole = changing || follows || Math.abs(cycle * ANIMATION_FPS - Math.round(cycle * ANIMATION_FPS)) > 1e-6;
              const rate = Math.max(ANIMATION_FPS, Math.min(60, frameRate));
              const span = whole ? interval.to - interval.from : Math.min(interval.to - interval.from, Math.max(behaviour as number, livePeriod));
              const frames = Math.max(1, Math.ceil(span * rate - 1e-6));
              const clocks = Array.from({ length: frames }, (_, i) => ({ time: piece.present + interval.from + i / rate, fps: sceneRate, frame: frameAt(interval.from + (follows ? i / rate : 0)) }));
              await deps.renderMotion(shown, picture, clocks, async (bytes, i) => { stop(); await deps.writeWorkFile(`${prefix}-${String(i).padStart(4, "0")}.png`, bytes); }, scene.calibrations, layer);
              overlays.push({ path: deps.workPath(`${prefix}-%04d.png`), from: interval.from, to: interval.to, layer, motionFps: rate, ...(whole ? { loop: false } : {}) });
            } else if ((follows || shown.some(isLive)) && deps.renderMotion) {
              // Looping motion: one complete cycle is drawn and FFmpeg repeats it, so a minute costs no more drawing than two seconds.
              // A graphic following a player is different every moment, so its whole stretch is drawn.
              const rate = Math.max(follows ? TRACK_FPS : MOTION_FPS, Math.min(60, frameRate));
              const span = follows ? interval.to - interval.from : Math.min(interval.to - interval.from, loopPeriod(shown));
              const frames = Math.max(1, Math.ceil(span * rate - 1e-6));
              const clocks = Array.from({ length: frames }, (_, i) => ({ time: piece.present + interval.from + i / rate, fps: sceneRate, frame: frameAt(interval.from + (follows ? i / rate : 0)) }));
              await deps.renderMotion(shown, picture, clocks, async (bytes, i) => { stop(); await deps.writeWorkFile(`${prefix}-${String(i).padStart(4, "0")}.png`, bytes); }, scene.calibrations, layer);
              overlays.push({ path: deps.workPath(`${prefix}-%04d.png`), from: interval.from, to: interval.to, layer, motionFps: rate, ...(follows ? { loop: false } : {}) });
            } else {
              if (follows || shown.some(isLive)) throw new Error("The motion renderer is unavailable. Switch off Continuous motion and Follow player, or restart the program.");
              const clock = { time: interval.sampleTime ?? piece.present + interval.from, fps: sceneRate, frame: frameAt(interval.from) };
              const path = await deps.writeWorkFile(`${prefix}.png`, await deps.renderOverlay(shown, picture, clock, scene.calibrations, layer));
              overlays.push({ path, from: interval.from, to: interval.to, layer });
            }
          }
        }
        if (k === 0 && options.captions && deps.renderCaption && plan.clip.name?.trim()) {
          const path = await deps.writeWorkFile(`clip${index}-caption.png`, await deps.renderCaption(plan.clip.name.trim(), picture));
          overlays.push({ path, from: 0, to: Math.min(CAPTION_SECONDS, length), layer: "top" });
        }
        let key: KeyPlan | null = null;
        if (overlays.some((o) => o.layer === "ground")) {
          const times = piece.kind === "play" ? [piece.from + length * 0.1, piece.from + length * 0.5, piece.from + length * 0.9] : [piece.at];
          const table = await deps.pitchTable(plan.clip.file, times);
          if (table) key = { tablePath: await deps.writeWorkFile(`clip${index}${k ? `p${k}` : ""}-pitch.rgb`, table.bytes), tableSide: table.side, cleanup: table.cleanup, tighten: table.tighten, despill: table.despill, ramp: table.ramp };
        }
        const file = target();
        await encode((choice) => segmentArgs({ input: plan.clip.file.path, start: videoStart, duration: length, source: info, frame: options.frame, frameRate, overlays, key, encoder: choice, silenceIfMute: joined, output: file, ...(piece.kind === "hold" ? { hold: true } : {}) }), length, label);
        segments.push(file);
      }
    }
    if (joined) {
      stop();
      deps.onProgress(Math.min(0.99, finished / total), "Joining the clips…");
      const list = await deps.writeWorkFile("join.txt", new TextEncoder().encode(concatList(segments)));
      const result = await deps.runTool("ffmpeg", concatArgs(list, output));
      stop();
      if (result.code !== 0) throw failure(result);
    }
    // A zero exit code is not proof that the destination is a readable video.
    // Probe the actual output (not the source or a planned path) before reporting success.
    const checked = await deps.runTool("ffprobe", probeArgs(output));
    if (checked.code !== 0) throw new Error(`The exported file could not be checked: ${output}`);
    try { parseProbe(checked.stdout); } catch { throw new Error(`The exported file has no readable video picture: ${output}`); }
    files.push(output);
  }
  deps.onProgress(1, "Done");
  return { files, encoder, seconds: (Date.now() - started) / 1000 };
}
