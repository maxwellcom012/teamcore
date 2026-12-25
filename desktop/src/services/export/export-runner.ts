import type { LocalMediaFile } from "../../core/contracts";
import type { Annotation, AnnotationScene } from "../../core/contracts/telestration-engine";
import type { ToolResult } from "../../core/contracts/video-engine";
import type { ExportJob } from "./clip-library";
import { isLive, loopPeriod, MOTION_FPS, needsTopPass } from "../../editor/materials";
import {
  concatArgs, concatList, encoderProbeArgs, fitPicture, outputFrameRate, overlayIntervals, probeArgs, parseProbe, progressSeconds, segmentArgs,
  type EncoderChoice, type KeyPlan, type OverlayFile, type SourceInfo,
} from "./native-export";

export interface ExportDeps {
  runTool(tool: "ffmpeg" | "ffprobe", args: readonly string[], onLine?: (line: string) => void): Promise<ToolResult>;
  /** Writes a working file and returns its full path on disk. */
  writeWorkFile(name: string, bytes: Uint8Array): Promise<string>;
  /** Full path a working file will have (for files FFmpeg writes itself). */
  workPath(name: string): string;
  /** Drawings of this video and the frame rate their frame numbers use. */
  sceneFor(file: LocalMediaFile, info: SourceInfo): Promise<{ scene: AnnotationScene; frameRate: number }>;
  /** The given drawings as a transparent PNG of exactly this size. */
  renderOverlay(annotations: readonly Annotation[], picture: { width: number; height: number }, clock?: { time: number; fps: number }, calibrations?: AnnotationScene["calibrations"], pass?: "ground" | "top"): Promise<Uint8Array>;
  /** Draw a short, repeating motion cycle offscreen; frames are handed off as they are made, never all kept in memory. */
  renderMotion?: (annotations: readonly Annotation[], picture: { width: number; height: number }, clocks: readonly { time: number; fps: number }[], receive: (bytes: Uint8Array, index: number) => Promise<void>, calibrations?: AnnotationScene["calibrations"], pass?: "ground" | "top") => Promise<void>;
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

/**
 * Renders every job on this computer. A job with one clip is written straight
 * to its file; a job with several clips is rendered clip by clip and joined
 * without a second encode.
 */
export async function runExport(
  jobs: readonly ExportJob[],
  options: { frame: { width: number; height: number }; frameRate?: number; outputFor: (job: ExportJob) => string; encoders: readonly EncoderChoice[] },
  deps: ExportDeps,
): Promise<ExportOutcome> {
  const started = Date.now();
  const stop = () => { if (deps.cancelled()) throw new ExportCancelled(); };
  deps.onProgress(0, "Preparing…");
  let encoder = await pickEncoder(options.encoders, deps.runTool);
  const software = options.encoders[options.encoders.length - 1]!;
  const total = jobs.reduce((sum, job) => sum + job.clips.reduce((s, c) => s + (c.end - c.start), 0), 0) || 1;
  const count = jobs.reduce((sum, job) => sum + job.clips.length, 0);
  let finished = 0;
  let index = 0;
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

  for (const job of jobs) {
    const output = options.outputFor(job);
    const normalizePath = (path: string) => path.replace(/\\/g, "/").toLowerCase();
    if (jobs.some((j) => j.clips.some((c) => normalizePath(c.file.path) === normalizePath(output)))) throw new Error("Choose an export filename different from the source video.");
    const joined = job.clips.length > 1;
    const segments: string[] = [];
    let frameRate = 0;
    for (const clip of job.clips) {
      stop();
      index += 1;
      const label = `Clip ${index} of ${count}`;
      deps.onProgress(finished / total, `${label}: preparing…`);
      const info = await infoFor(clip.file);
      // Joined clips must share one frame rate: the first clip sets it.
      if (!frameRate || !joined) frameRate = options.frameRate ?? outputFrameRate(info.frameRate);
      const { scene, frameRate: sceneRate } = await deps.sceneFor(clip.file, info);
      const intervals = overlayIntervals(scene, clip.start, clip.end, sceneRate);
      const picture = fitPicture(info, options.frame);
      const overlays: OverlayFile[] = [];
      for (const [n, interval] of intervals.entries()) {
        for (const layer of ["ground", "top"] as const) {
          // Spotlight darkening and raised name cards of ground graphics belong to the pass painted over the players.
          const shown = interval.visible ?? [...interval.ground, ...interval.top];
          if (layer === "ground" ? !interval.ground.length : !needsTopPass(shown)) continue;
          stop();
          const prefix = `clip${index}-${n}-${layer}`;
          if (shown.some(isLive) && deps.renderMotion) {
            // Only one complete cycle is drawn. FFmpeg repeats it, so a minute costs no more drawing than four seconds.
            const length = Math.min(interval.to-interval.from, loopPeriod(shown));
            const count = Math.max(1,Math.ceil(length*MOTION_FPS-1e-6));
            const clocks = Array.from({length:count},(_,i) => ({time:clip.start+interval.from+i/MOTION_FPS,fps:sceneRate}));
            await deps.renderMotion(shown,picture,clocks,async (bytes,i) => { stop(); await deps.writeWorkFile(`${prefix}-${String(i).padStart(4,"0")}.png`,bytes); },scene.calibrations,layer);
            overlays.push({ path:deps.workPath(`${prefix}-%04d.png`),from:interval.from,to:interval.to,layer,motionFps:MOTION_FPS });
          } else {
            if (shown.some(isLive)) throw new Error("The motion renderer is unavailable. Switch off Continuous motion or restart the program.");
            const path = await deps.writeWorkFile(`${prefix}.png`, await deps.renderOverlay(shown, picture, { time: interval.sampleTime ?? clip.start + interval.from, fps: sceneRate }, scene.calibrations, layer));
            overlays.push({ path, from: interval.from, to: interval.to, layer });
          }
        }
      }
      let key: KeyPlan | null = null;
      if (overlays.some((o) => o.layer === "ground")) {
        const length = clip.end - clip.start;
        const table = await deps.pitchTable(clip.file, [clip.start + length * 0.1, clip.start + length * 0.5, clip.start + length * 0.9]);
        if (table) key = { tablePath: await deps.writeWorkFile(`clip${index}-pitch.rgb`, table.bytes), tableSide: table.side, cleanup: table.cleanup, tighten: table.tighten, despill: table.despill, ramp: table.ramp };
      }
      const target = joined ? deps.workPath(`segment${index}.mp4`) : output;
      const length = clip.end - clip.start;
      const render = (choice: EncoderChoice) => deps.runTool(
        "ffmpeg",
        segmentArgs({ input: clip.file.path, start: clip.start, duration: length, source: info, frame: options.frame, frameRate, overlays, key, encoder: choice, silenceIfMute: joined, output: target }),
        (line) => {
          const done = progressSeconds(line);
          if (done != null) deps.onProgress(Math.min(0.99, (finished + Math.min(length, done)) / total), `${label}: rendering…`);
        },
      );
      stop();
      let result = await render(encoder);
      if (result.code !== 0 && !deps.cancelled() && encoder !== software) {
        // The graphics-card encoder refused this clip: finish the export on the processor.
        encoder = software;
        result = await render(encoder);
      }
      stop();
      if (result.code !== 0) throw failure(result);
      segments.push(target);
      finished += length;
    }
    if (joined) {
      stop();
      deps.onProgress(Math.min(0.99, finished / total), "Joining the clips…");
      const list = await deps.writeWorkFile("join.txt", new TextEncoder().encode(concatList(segments)));
      const result = await deps.runTool("ffmpeg", concatArgs(list, output));
      stop();
      if (result.code !== 0) throw failure(result);
    }
    files.push(output);
  }
  deps.onProgress(1, "Done");
  return { files, encoder, seconds: (Date.now() - started) / 1000 };
}
