import type { FrameClock } from "../video/video-store";

/**
 * Layer 3 — interactive annotation editor (Konva). Every annotation is an
 * independent object with its own style, layer, lock/hide state and the video
 * frames it is visible on. Coordinates are normalised 0..1 of the video frame
 * so drawings survive any window size or zoom.
 */

/** Ground = on the pitch (future: behind players). Above = over players. Screen = HUD text. */
export type AnnotationLayer = "ground" | "above" | "screen";

export type AnnotationKind =
  | "arrow"
  | "curved_arrow"
  | "pen"
  | "rectangle"
  | "ellipse"
  | "polygon"
  | "line"
  | "spotlight"
  | "text"
  | "measurement"
  | "formation"
  | "label"
  | "lofted_arrow"
  | "ribbon_arrow"
  | "chevron_arrow"
  | "ring"
  | "player_tag"
  | "pitch_text";

export type DashStyle = "solid" | "dashed" | "dotted";
export type ArrowHeads = "none" | "end" | "both";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Rotated box, normalised; rotation in degrees around the top-left corner. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rotation: number;
}

export interface AnnotationStyle {
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly opacity: number;
  readonly fillOpacity: number;
  readonly dash: DashStyle;
  readonly arrowHeads: ArrowHeads;
  /** How far a 3D object leans back onto the pitch, 0..1 (pitch text). */
  readonly depth?: number;
}

interface BaseAnnotation {
  readonly id: string;
  readonly name: string;
  readonly layer: AnnotationLayer;
  readonly style: AnnotationStyle;
  readonly locked: boolean;
  readonly hidden: boolean;
  /** First video frame this object is shown on. */
  readonly startFrame: number;
  /** Last frame shown (inclusive); null = until the end of the video. */
  readonly endFrame: number | null;
}

/**
 * arrow, line, measurement, ribbon and chevron arrows: [start, end].
 * lofted_arrow: [start, highest point of the flight, landing]. pen / polygon: any number of points.
 */
export interface PointAnnotation extends BaseAnnotation {
  readonly kind: "arrow" | "line" | "measurement" | "pen" | "polygon" | "formation" | "lofted_arrow" | "ribbon_arrow" | "chevron_arrow";
  readonly points: readonly Point[];
  /** Typed label (a distance link shows it on the line). */
  readonly text?: string;
}

/** Cubic Bézier: start, control 1, control 2, end — all user-editable. */
export interface CurveAnnotation extends BaseAnnotation {
  readonly kind: "curved_arrow";
  readonly points: readonly [Point, Point, Point, Point];
}

export interface BoxAnnotation extends BaseAnnotation {
  readonly kind: "rectangle" | "ellipse" | "spotlight" | "text" | "label" | "ring" | "player_tag" | "pitch_text";
  readonly box: Box;
  readonly text?: string;
}

export type Annotation = PointAnnotation | CurveAnnotation | BoxAnnotation;

export interface AnnotationScene {
  readonly id: string;
  /** Media index key of the video this scene belongs to. */
  readonly clipKey: string;
  readonly matchId?: string;
  readonly eventId?: string;
  /** Paint order: later = on top (within its layer). */
  readonly annotations: readonly Annotation[];
  readonly layerVisibility: Readonly<Record<AnnotationLayer, boolean>>;
  readonly updatedAt: string;
}

/** Kept for the cloud outbox contract. */
export type TelestrationScene = AnnotationScene;

/** Fixed composite order used by the viewer and by exports. */
export const COMPOSITE_ORDER = [
  "video",
  "ground_annotations",
  "player_foreground",
  "above_player_annotations",
  "screen_space",
] as const;

/**
 * Slot for real player isolation (segmentation service / local GPU model).
 * It returns an RGBA image containing only the players for the given frame;
 * the editor paints it between ground and above-player annotations. No fake
 * implementation exists — the default provider returns null.
 */
export interface PlayerForegroundProvider {
  readonly id: string;
  readonly available: boolean;
  readonly reason: string | null;
  foregroundAt(clock: FrameClock, size: { width: number; height: number }): Promise<CanvasImageSource | null>;
}

export function isVisibleAt(annotation: Annotation, frame: number): boolean {
  if (annotation.hidden) return false;
  if (frame < annotation.startFrame) return false;
  return annotation.endFrame == null || frame <= annotation.endFrame;
}
