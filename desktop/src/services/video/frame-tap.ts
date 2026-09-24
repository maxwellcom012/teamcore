import type {
  ComputeBackend,
  FrameConsumer,
  FrameTapOptions,
  VideoEngine,
} from "../../core/contracts";
import type { Logger } from "../../core/logger";

/**
 * Feeds decoded frames to a consumer (future GPU/AI inference) without ever
 * blocking playback: while the consumer is busy, newer frames replace older
 * ones and intermediate frames are dropped.
 */
export function attachFrameTap(
  engine: VideoEngine,
  consumer: FrameConsumer,
  logger: Logger,
  options: FrameTapOptions = {},
): () => void {
  const every = Math.max(1, Math.floor(options.everyNFrames ?? 1));
  let lastFrame = -1;
  let busy = false;
  let pending = false;
  let stopped = false;

  const pump = async () => {
    if (busy || stopped) return;
    busy = true;
    pending = false;
    const captured = await engine.captureFrame({ maxWidth: options.maxWidth });
    if (captured.ok) {
      try {
        await consumer.consume(captured.value, engine.frameClock());
      } catch (cause) {
        logger.warn("Frame consumer failed", { consumer: consumer.id, cause });
      }
    }
    busy = false;
    if (pending) void pump();
  };

  const unsubscribe = engine.store.subscribe((state) => {
    if (state.status !== "ready" || state.scrubbing || state.seeking) return;
    if (state.frame === lastFrame || state.frame % every !== 0) return;
    lastFrame = state.frame;
    if (busy) pending = true;
    else void pump();
  });

  return () => {
    stopped = true;
    unsubscribe();
  };
}

/** Honest capability report of where inference could run on this machine. */
export function detectComputeBackends(): ComputeBackend[] {
  return [
    { kind: "cpu", label: "CPU", available: async () => true },
    {
      kind: "webgpu",
      label: "WebGPU",
      available: async () => {
        const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
        if (!gpu) return false;
        try {
          return (await gpu.requestAdapter()) != null;
        } catch {
          return false;
        }
      },
    },
  ];
}
