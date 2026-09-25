import { z } from "zod";
import { attempt, fail, StudioError, type Result } from "../../core/errors";
import type { Logger } from "../../core/logger";
import { decodeRle, encodeRle } from "./mask-rle";

/**
 * Client for the local SAM 2 tracker (desktop/ai-service). The service reads
 * the video from disk by path — frames are never uploaded.
 */
export interface TrackedMask {
  readonly trackingId: string;
  readonly frame: number;
  readonly width: number;
  readonly height: number;
  readonly alpha: Uint8Array;
  readonly source: "detector" | "propagated" | "manual";
  readonly empty: boolean;
}

export interface TrackerSession {
  readonly sessionId: string;
  readonly fps: number;
  readonly totalFrames: number;
  readonly workWidth: number;
  readonly workHeight: number;
}

export interface TrackerHealth {
  readonly ok: boolean;
  readonly runtime: "local-gpu" | "local-cpu";
  readonly device: string;
  readonly modelId: string;
  readonly error: string | null;
}

export interface PlayerTracker {
  readonly configured: boolean;
  health(): Promise<Result<TrackerHealth>>;
  open(path: string): Promise<Result<TrackerSession>>;
  close(sessionId: string): Promise<void>;
  addPlayer(sessionId: string, frame: number, points: { x: number; y: number; positive: boolean }[], trackingId?: string): Promise<Result<TrackedMask>>;
  correct(sessionId: string, mask: TrackedMask): Promise<Result<void>>;
  remove(sessionId: string, trackingId: string): Promise<Result<void>>;
  propagate(sessionId: string, frame: number, count: number, reverse?: boolean): Promise<Result<TrackedMask[]>>;
}

const instanceSchema = z.object({
  trackingId: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  rle: z.array(z.number().int().nonnegative()),
  source: z.enum(["detector", "propagated", "manual"]),
});

const toMask = (frame: number, i: z.infer<typeof instanceSchema>): TrackedMask => ({
  trackingId: i.trackingId,
  frame,
  width: i.width,
  height: i.height,
  source: i.source,
  alpha: decodeRle(i.rle, i.width, i.height),
  empty: i.rle.length <= 1,
});

const OFFLINE = "The local player tracker is not running. Start it from desktop/ai-service.";

export function createPlayerTracker(serviceUrl: string, logger: Logger): PlayerTracker {
  const base = serviceUrl.trim().replace(/\/$/, "");
  const log = logger.child("tracker");
  const configured = base !== "";

  const call = async (method: string, path: string, body?: unknown): Promise<unknown> => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => null);
      throw new Error((detail as { detail?: string } | null)?.detail ?? `Tracker returned ${res.status}`);
    }
    return res.json();
  };

  const guard = <T,>(msg: string, work: () => Promise<T>): Promise<Result<T>> =>
    configured ? attempt("segmentation", msg, work) : Promise.resolve(fail(new StudioError("segmentation", "Not configured", OFFLINE)));

  return {
    configured,
    health: () =>
      guard(OFFLINE, async () =>
        z
          .object({ ok: z.boolean(), runtime: z.enum(["local-gpu", "local-cpu"]), device: z.string(), modelId: z.string(), error: z.string().nullable() })
          .parse(await call("GET", "/health")),
      ),
    open: (path) =>
      guard("The tracker could not open this video.", async () =>
        z
          .object({ sessionId: z.string(), fps: z.number(), totalFrames: z.number(), workWidth: z.number(), workHeight: z.number() })
          .parse(await call("POST", "/sessions", { path })),
      ),
    close: async (sessionId) => {
      if (!configured) return;
      await call("DELETE", `/sessions/${sessionId}`).catch((e) => log.warn("close failed", e));
    },
    addPlayer: (sessionId, frame, points, trackingId) =>
      guard("Could not isolate that player.", async () => {
        const body = z.object({ frame: z.number(), instance: instanceSchema }).parse(
          await call("POST", `/sessions/${sessionId}/players`, {
            frame,
            points: points.map((p) => [p.x, p.y]),
            labels: points.map((p) => (p.positive ? 1 : 0)),
            trackingId,
          }),
        );
        return toMask(body.frame, body.instance);
      }),
    correct: (sessionId, mask) =>
      guard("Could not save the corrected mask.", async () => {
        await call("PUT", `/sessions/${sessionId}/players/${mask.trackingId}/mask`, {
          frame: mask.frame,
          width: mask.width,
          height: mask.height,
          rle: encodeRle(mask.alpha),
        });
      }),
    remove: (sessionId, trackingId) =>
      guard("Could not remove the player.", async () => {
        await call("DELETE", `/sessions/${sessionId}/players/${trackingId}`);
      }),
    propagate: (sessionId, frame, count, reverse = false) =>
      guard("Tracking failed.", async () => {
        const body = z
          .object({ frames: z.array(z.object({ frame: z.number(), instances: z.array(instanceSchema) })) })
          .parse(await call("POST", `/sessions/${sessionId}/propagate`, { frame, count, reverse }));
        return body.frames.flatMap((f) => f.instances.map((i) => toMask(f.frame, i)));
      }),
  };
}
