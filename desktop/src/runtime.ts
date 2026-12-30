import { createPerformanceManager, type PerformanceManager } from "./services/performance/manager";
import { createNativePerformance } from "./services/performance/native";
import type { ProxyTransport } from "./core/proxy/model";
import { createNativeProxyTransport } from "./services/video/proxy-native";
import { getConfig, type DesktopConfig } from "./core/config";
import { consoleSink, createLogger, memorySink, type Logger } from "./core/logger";
import type {
  CloudAuth,
  CloudSync,
  DesktopShell,
  JobQueue,
  MediaProcessor,
  ManualMaskEngine,
  SegmentationEngine,
  PlayerForegroundProvider,
} from "./core/contracts";
import { createShell, runningInTauri } from "./services/shell/tauri-shell";
import { noPlayerForeground } from "./editor/scene-persistence";
import { createRemoteSegmentationEngine } from "./services/segmentation/remote-segmentation";
import { manualMaskEngine } from "./services/segmentation/manual-mask";
import { createCloudAuth, createCloudSync, createSupabaseClient } from "./services/cloud/supabase-cloud";
import { createJobQueue } from "./services/export/still-export";
import { createMediaIndex, shellKeyValueStore, type MediaIndex } from "./services/video/media-index";
import { createFfmpegMediaProcessor } from "./services/video/media-processor";

/**
 * Single composition root. Every engine is created behind its interface so a
 * local GPU segmentation runtime, an FFmpeg media processor or a Python AI
 * service can be swapped in later without touching the UI.
 */
export interface StudioRuntime {
  readonly config: DesktopConfig;
  readonly logger: Logger;
  readonly shell: DesktopShell;
  /** Player isolation slot painted between ground and above-player drawings. */
  readonly foreground: PlayerForegroundProvider;
  readonly segmentation: SegmentationEngine;
  readonly manualMask: ManualMaskEngine;
  readonly auth: CloudAuth;
  readonly sync: CloudSync;
  readonly jobs: JobQueue;
  readonly mediaIndex: MediaIndex;
  readonly mediaProcessor: MediaProcessor;
  readonly performance: PerformanceManager;
  readonly proxyTransport?: ProxyTransport;
  readonly native: boolean;
  recentLogs(): ReturnType<typeof memorySink.all>;
}

let runtime: StudioRuntime | null = null;

export function getRuntime(): StudioRuntime {
  if (runtime) return runtime;

  const config = getConfig();
  const logger = createLogger({
    scope: "studio",
    level: config.logLevel,
    sinks: [consoleSink, memorySink],
  });
  const client = createSupabaseClient(config);

  logger.info("Desktop Studio starting", {
    mode: config.mode,
    native: runningInTauri(),
    cloudEnabled: config.cloudEnabled,
    segmentationConfigured: config.segmentationConfigured,
  });

  const shell = createShell(logger);
  const mediaIndex = createMediaIndex(shellKeyValueStore(shell), logger);
  void mediaIndex.load();

  runtime = {
    config,
    logger,
    shell,
    mediaIndex,
    mediaProcessor: createFfmpegMediaProcessor(logger),
    performance: createPerformanceManager(createNativePerformance(), logger),
    proxyTransport: createNativeProxyTransport(),
    foreground: noPlayerForeground,
    segmentation: createRemoteSegmentationEngine(config.segmentationServiceUrl, logger),
    manualMask: manualMaskEngine,
    auth: createCloudAuth(client, logger),
    sync: createCloudSync(client, logger),
    jobs: createJobQueue(),
    native: runningInTauri(),
    recentLogs: () => memorySink.all(),
  };
  return runtime;
}
