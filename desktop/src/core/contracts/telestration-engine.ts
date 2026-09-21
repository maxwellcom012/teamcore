import type { Result } from "../errors";
import type { PlayerInstanceMask } from "./segmentation-engine";

export type RenderLayer = "behind_players" | "above_players" | "screen_space";

export type ShapeKind =
  | "arrow"
  | "curved_arrow"
  | "zone"
  | "rectangle"
  | "circle"
  | "player_ring"
  | "line"
  | "text"
  | "spotlight"
  | "measurement";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Keyframe {
  readonly timeSeconds: number;
  readonly points?: readonly Point[];
  readonly opacity?: number;
  readonly scale?: number;
  readonly rotation?: number;
}

export interface TelestrationShape {
  readonly id: string;
  readonly kind: ShapeKind;
  /** Normalised 0..1 coordinates so drawings survive any window size. */
  readonly points: readonly Point[];
  readonly color: string;
  readonly width: number;
  readonly opacity: number;
  readonly fillOpacity?: number;
  readonly dash?: "solid" | "dashed" | "dotted";
  readonly layer: RenderLayer;
  readonly label?: string;
  readonly chainId?: string;
  readonly chainIndex?: number;
  readonly startTime?: number;
  readonly endTime?: number;
  readonly keyframes?: readonly Keyframe[];
}

export interface TelestrationScene {
  readonly id: string;
  readonly clipPath: string;
  readonly matchId?: string;
  readonly eventId?: string;
  readonly shapes: readonly TelestrationShape[];
  readonly updatedAt: string;
}

export interface CompositeRequest {
  readonly scene: TelestrationScene;
  readonly timeSeconds: number;
  readonly masks: readonly PlayerInstanceMask[];
  readonly occlusionEnabled: boolean;
  readonly size: { width: number; height: number };
}

/**
 * Layer 3 — telestration / editor engine.
 * Compositing order is fixed: video -> ground shapes -> player foreground
 * -> above-player shapes -> screen-space text. Never writes to the source video.
 */
export interface TelestrationEngine {
  readonly id: string;
  compositeOrder(): readonly string[];
  draw(target: CanvasRenderingContext2D, request: CompositeRequest): Result<void>;
}
