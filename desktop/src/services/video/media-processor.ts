import { attempt, fail, ok, StudioError, type Result } from "../../core/errors";
import type {
  LocalMediaFile,
  MediaProcessor,
  MediaProcessorStatus,
  MediaProbe,
} from "../../core/contracts";
import type { Logger } from "../../core/logger";
import { runningInTauri } from "../shell/tauri-shell";

interface HostInfo {
  ffmpeg: boolean;
  ffmpeg_version: string | null;
}

function desktopOnly<T>(): Result<T> {
  return fail(new StudioError(
    "export",
    "Native processing unavailable",
    "Open the installed TeamCore Desktop Studio to process and export MP4 video.",
  ));
}

/** Real local FFmpeg sidecars: no uploads and no system installation required. */
export function createFfmpegMediaProcessor(logger: Logger): MediaProcessor {
  const log = logger.child("media-processor");
  let cached: MediaProcessorStatus | null = null;
  const running = new Set<{ kill(): Promise<void> }>();

  const nativeFile = async (path: string, name: string): Promise<LocalMediaFile> => {
    const { convertFileSrc } = await import("@tauri-apps/api/core");
    return {
      path,
      name,
      sourceUrl: convertFileSrc(path),
      sizeBytes: 0,
      modifiedAt: Date.now(),
    };
  };

  return {
    id: "ffmpeg-media-processor",
    async status() {
      if (cached) return cached;
      if (!runningInTauri()) {
        cached = { available: false, version: null, reason: "Video processing needs the desktop app." };
        return cached;
      }
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const info = await invoke<HostInfo>("host_info");
        cached = info.ffmpeg
          ? { available: true, version: info.ffmpeg_version, reason: null }
          : { available: false, version: null, reason: "The bundled video processor could not be found." };
      } catch (cause) {
        log.warn("host_info failed", cause);
        cached = { available: false, version: null, reason: "Could not start the bundled video processor." };
      }
      return cached;
    },

    async probe(file) {
      if (!runningInTauri()) return desktopOnly();
      return attempt("video", "The video metadata could not be read.", async () => {
        const { invoke } = await import("@tauri-apps/api/core");
        return invoke<MediaProbe>("probe_media", { path: file.path });
      });
    },

    async makeProxy(file, height) {
      if (!runningInTauri()) return desktopOnly();
      return attempt("video", "The playback proxy could not be created.", async () => {
        const { invoke } = await import("@tauri-apps/api/core");
        const { appCacheDir } = await import("@tauri-apps/api/path");
        const { PROXY_DEFAULTS } = await import("../../core/proxy/model");
        const output = await invoke<import("../../core/proxy/model").ProxyOutput>("proxy_generate", { id: crypto.randomUUID(), inputPath: file.path, base: await appCacheDir(), settings: { ...PROXY_DEFAULTS, height }, onProgress: new (await import("@tauri-apps/api/core")).Channel() });
        log.info("Created video proxy", { height });
        return { ...await nativeFile(output.path, `${file.name.replace(/\.[^.]+$/, "")}-proxy.mp4`), sizeBytes: output.sizeBytes };
      });
    },

    async cutClip(file, startSeconds, endSeconds) {
      if (!runningInTauri()) return desktopOnly();
      if (endSeconds <= startSeconds) {
        return fail(new StudioError("export", "Invalid clip range", "The clip end must be after its start."));
      }
      return attempt("export", "The clip could not be cut.", async () => {
        const { invoke } = await import("@tauri-apps/api/core");
        const path = await invoke<string>("cut_clip", { inputPath: file.path, startSeconds, endSeconds });
        return nativeFile(path, `${file.name.replace(/\.[^.]+$/, "")}-clip.mp4`);
      });
    },

    async extractFrame(file, frame, frameRate) {
      if (!runningInTauri()) return desktopOnly();
      return attempt("video", "The frame could not be extracted.", async () => {
        const { invoke } = await import("@tauri-apps/api/core");
        const bytes = await invoke<number[]>("extract_frame", { inputPath: file.path, frame, frameRate });
        return new Uint8Array(bytes);
      });
    },

    async pickExportFile(suggestedName) {
      if (!runningInTauri()) return desktopOnly();
      return attempt("export", "The export file could not be chosen.", async () => {
        const { save } = await import("@tauri-apps/plugin-dialog");
        return save({ defaultPath: suggestedName, filters: [{ name: "MP4 video", extensions: ["mp4"] }] });
      });
    },

    async pickExportFolder() {
      if (!runningInTauri()) return desktopOnly();
      return attempt("export", "The export folder could not be chosen.", async () => {
        const { open } = await import("@tauri-apps/plugin-dialog");
        const picked = await open({ directory: true, multiple: false, title: "Choose a folder for the exported clips" });
        return typeof picked === "string" ? picked : null;
      });
    },

    async convertSequenceToMp4(cachePaths, suggestedName, audioSources, chosenPath) {
      if (!runningInTauri()) return desktopOnly();
      let outputPath = chosenPath ?? null;
      if (!outputPath) {
        const { save } = await import("@tauri-apps/plugin-dialog");
        outputPath = await save({ defaultPath: suggestedName, filters: [{ name: "MP4 video", extensions: ["mp4"] }] });
      }
      if (!outputPath) return ok("");
      return attempt("export", "The sequence could not be exported to MP4.", async () => {
        const { invoke } = await import("@tauri-apps/api/core");
        return invoke<string>("convert_sequence_to_mp4", { cachePaths, outputPath, audioSources });
      });
    },

    async runTool(tool, args, onLine) {
      if (!runningInTauri()) return desktopOnly();
      return attempt("export", "The bundled video processor could not be started.", async () => {
        const { Command } = await import("@tauri-apps/plugin-shell");
        const command = Command.sidecar(`binaries/${tool}`, [...args]);
        let stdout = "";
        let stderr = "";
        command.stdout.on("data", (line) => {
          const text = String(line).replace(/[\r\n]+$/, "");
          if (stdout.length < 2_000_000) stdout += `${text}\n`;
          onLine?.(text);
        });
        command.stderr.on("data", (line) => { stderr = (stderr + String(line).replace(/[\r\n]+$/, "") + "\n").slice(-6000); });
        return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
          let child: { kill(): Promise<void> } | null = null;
          const done = () => { if (child) running.delete(child); };
          command.on("close", (payload) => { done(); resolve({ code: payload.code, stdout, stderr }); });
          command.on("error", (reason) => { done(); reject(new Error(String(reason))); });
          command.spawn().then((spawned) => { child = spawned; running.add(spawned); }, reject);
        });
      });
    },

    async stopTools() {
      await Promise.all([...running].map((child) => child.kill().catch(() => undefined)));
      running.clear();
    },

    async convertWebmToMp4(cachePath, suggestedName) {
      if (!runningInTauri()) return desktopOnly();
      const { save } = await import("@tauri-apps/plugin-dialog");
      const outputPath = await save({
        defaultPath: suggestedName,
        filters: [{ name: "MP4 video", extensions: ["mp4"] }],
      });
      if (!outputPath) return ok("");
      return attempt("export", "FFmpeg could not create the MP4 file.", async () => {
        const { invoke } = await import("@tauri-apps/api/core");
        const path = await invoke<string>("convert_webm_to_mp4", { cachePath, outputPath });
        log.info("Exported annotated MP4", { path });
        return path;
      });
    },
  };
}
