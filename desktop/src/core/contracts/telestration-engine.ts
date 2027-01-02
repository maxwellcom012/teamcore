import type { FrameClock } from "../video/video-store";
import type { Motion } from "../motion/model";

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
  | "pitch_text"
  | "neon_ring"
  | "disc_ring"
  | "arrow_3d"
  | "zone_3d"
  | "player_marker";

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
  /** Strength of the 3D effect, 0..1: lean of pitch text, thickness of 3D rings and arrows, wall height of 3D zones. */
  readonly depth?: number;
  readonly cameraTilt?: number;
  readonly headSize?: number;
  readonly shadowOpacity?: number;
  readonly shadowBlur?: number;
  readonly shadowX?: number;
  readonly shadowY?: number;
  readonly formationFill?: boolean;
  /** Formation links show the distance measured on the read pitch; false hides it. */
  readonly showDistances?: boolean;
  readonly motionSeconds?: number;
  /** Strength of the light halo around neon graphics, 0..1. */
  readonly glow?: number;
  /** Neon ring pattern: number of segments, empty share of each slot (0..0.8), rotation in degrees, thin second ring inside. */
  readonly segments?: number;
  readonly gap?: number;
  readonly ringTurn?: number;
  readonly innerRing?: boolean;
  /** Spotlight: how dark the rest of the picture becomes, 0..0.85. */
  readonly dim?: number;
  /** Continuous motion while the graphic is shown (turning ring, flowing arrow, breathing light). */
  readonly live?: boolean;
  /** Speed of that motion: 0.5 slow, 1 normal, 2 fast. */
  readonly liveSpeed?: number;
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
  /** Pitch reading this object follows (perspective and metres); absent = drawn flat on the screen. */
  readonly calibrationId?: string;
  /** Seconds into the pause on its first frame before it appears (0 = with the pause). */
  readonly startHold?: number;
  /** Seconds into the pause on its last frame at which it disappears; absent = stays for the whole pause. */
  readonly endHold?: number;
  /** Key points that make the graphic follow a player: where it sits at given video frames. */
  readonly track?: readonly TrackKey[];
  /** Animation of this graphic (effects and keyframes); absent = a static graphic. */
  readonly motion?: Motion;
  /** Graphics that share a group id are selected, moved and ordered together; each keeps its own properties. */
  readonly groupId?: string;
}

/** One key point of a followed graphic: its shift from where it was drawn, at a video frame. */
export interface TrackKey {
  readonly frame: number;
  readonly dx: number;
  readonly dy: number;
}

/** The picture stops on this video frame for a number of seconds while the graphics keep moving. */
export interface PauseBlock {
  readonly id: string;
  readonly frame: number;
  readonly seconds: number;
}

/**
 * The pitch as read from the video: known points and lines of the pitch markings,
 * marked by the analyst on the painted lines. Nothing is detected or guessed.
 */
export interface PitchCalibration {
  readonly id: string;
  /** Video frame the points were marked on. */
  readonly frame: number;
  /** Which pitch markings were marked (ids from the pitch landmark list), in click order; four or more. */
  readonly landmarks: readonly string[];
  /** Where each one is in the picture (0..1), same order. */
  readonly corners: readonly Point[];
  /** Pitch size in metres; the penalty area, goal area and circle are fixed by the laws. */
  readonly pitchLength: number;
  readonly pitchWidth: number;
  /** Fixed camera: valid for the whole video. Otherwise only around its frame. */
  readonly wholeVideo: boolean;
  /**
   * Dragged-outline reading: each pin fixes one point of the pitch markings (metres) to a picture point (0..1).
   * When present it replaces landmarks/corners, which stay empty. Four or more pins on different lines read
   * the pitch exactly; fewer only place the starting outline (visual perspective, no metres).
   */
  readonly pins?: readonly PitchPin[];
  /** The outline the pins were dragged from: pitch metres -> picture, nine numbers row by row. */
  readonly base?: readonly number[];
}

export interface PitchPin {
  readonly pitch: Point;
  readonly image: Point;
  /** Grabbed along a straight marking: the picture point is somewhere on that line, so it fixes one coordinate only. */
  readonly line?: { readonly axis: "x" | "y"; readonly value: number };
  /** Grabbed along the centre circle or a penalty arc: the picture point is somewhere on that circle (metres). */
  readonly circle?: { readonly centre: Point; readonly radius: number };
}

/**
 * arrow, line, measurement, ribbon and chevron arrows: [start, end].
 * lofted_arrow: [start, highest point of the flight, landing]. arrow_3d: [start, end].
 * pen / polygon / zone_3d: any number of points.
 */
export interface PointAnnotation extends BaseAnnotation {
  readonly kind: "arrow" | "line" | "measurement" | "pen" | "polygon" | "formation" | "lofted_arrow" | "ribbon_arrow" | "chevron_arrow" | "arrow_3d" | "zone_3d";
  readonly points: readonly Point[];
  /** Freehand closed region; used only by the predefined freeform-area tool. */
  readonly closed?: boolean;
  /** Typed label (a distance link shows it on the line). */
  readonly text?: string;
  /** Analyst-entered labels only; no inferred names or metres. */
  readonly playerLabels?: readonly string[];
  readonly edgeLabels?: readonly string[];
}

/** Cubic Bézier: start, control 1, control 2, end — all user-editable. */
export interface CurveAnnotation extends BaseAnnotation {
  readonly kind: "curved_arrow";
  readonly points: readonly [Point, Point, Point, Point];
}

export interface BoxAnnotation extends BaseAnnotation {
  readonly kind: "rectangle" | "ellipse" | "spotlight" | "text" | "label" | "ring" | "player_tag" | "pitch_text" | "neon_ring" | "disc_ring" | "player_marker";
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
  readonly calibrations?: readonly PitchCalibration[];
  readonly pauses?: readonly PauseBlock[];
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
