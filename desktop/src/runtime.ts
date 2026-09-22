import { getConfig, type DesktopConfig } from "./core/config";
import { consoleSink, createLogger, memorySink, type Logger } from "./core/logger";
import type {
  CloudAuth,
  CloudSync,
  DesktopShell,
  JobQueue,
  ManualMaskEngine,
  SegmentationEngine,
  TelestrationEngine,
} from "./core/contracts";
import { createShell, runningInTauri } from "./services/shell/tauri-shell";
import { createCanvasTelestrationEngine } from "./services/telestration/canvas-telestration";
import { createRemoteSegmentationEngine } from "./services/segmentation/remote-segmentation";
import { manualMaskEngine } from "./services/segmentation/manual-mask";
import { createCloudAuth, createCloudSync, createSupabaseClient } from "./services/cloud/supabase-cloud";
import { createJobQueue } from "./services/export/still-export";

/**
 * Single composition root. Every engine is created behind its interface so a
 * local GPU segmentation runtime, an FFmpeg media processor or a Python AI
 * service can be swapped in later without touching the UI.
 */
export interface StudioRuntime {
  readonly config: DesktopConfig;
  readonly logger: Logger;
  readonly shell: DesktopShell;
  readonly telestration: TelestrationEngine;
  readonly segmentation: SegmentationEngine;
  readonly manualMask: ManualMaskEngine;
  readonly auth: CloudAuth;
  readonly sync: CloudSync;
  readonly jobs: JobQueue;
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

  runtime = {
    config,
    logger,
    shell: createShell(logger),
    telestration: createCanvasTelestrationEngine(),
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
