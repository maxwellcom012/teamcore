import { fail, StudioError, type Result } from "../../core/errors";
import type { MediaProcessor, MediaProcessorStatus } from "../../core/contracts";
import type { Logger } from "../../core/logger";
import { runningInTauri } from "../shell/tauri-shell";

interface HostInfo {
  ffmpeg: boolean;
  ffmpeg_version: string | null;
}

/**
 * FFmpeg slot. The native shell reports whether FFmpeg is installed; the
 * processing commands (probe, proxy, cut, frame extract) land in the export
 * phase. Until then every call says so plainly instead of pretending.
 */
export function createFfmpegMediaProcessor(logger: Logger): MediaProcessor {
  const log = logger.child("media-processor");
  let cached: MediaProcessorStatus | null = null;

  const notReady = <T,>(): Result<T> =>
    fail(
      new StudioError(
        "export",
        "FFmpeg processing not implemented yet",
        "Video processing (clips, proxies, video export) is not available yet.",
      ),
    );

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
          : { available: false, version: null, reason: "FFmpeg is not installed on this computer." };
      } catch (cause) {
        log.warn("host_info failed", cause);
        cached = { available: false, version: null, reason: "Could not check for FFmpeg." };
      }
      return cached;
    },
    probe: async () => notReady(),
    makeProxy: async () => notReady(),
    cutClip: async () => notReady(),
    extractFrame: async () => notReady(),
  };
}
