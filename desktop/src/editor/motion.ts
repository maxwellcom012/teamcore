import type { Annotation, AnnotationScene, Point } from "../core/contracts/telestration-engine";
import { activeWindows, evaluateMotion, motionBehaviour, motionLength, type MotionPose } from "../core/motion/evaluate";
import { hasMotion, restoreMotion, type EffectType, type MotionProperty } from "../core/motion/model";

/**
 * Where the motion engine meets the graphics: the pose of a graphic at a
 * moment of the presentation clock, and how its motion behaves over a stretch
 * of an exported clip. The editor preview and the export both come through here.
 */

/** Frames per second at which keyframed and one-shot motion is drawn into an exported video. */
export const ANIMATION_FPS = 30;

/** Seconds the (presented) graphic is shown; Infinity when it stays to the end. */
export function spanSeconds(a: Annotation, fps: number): number {
  return a.endFrame == null ? Number.POSITIVE_INFINITY : Math.max(0, (a.endFrame + 1 - a.startFrame) / fps);
}

/** Pose of a presented graphic at a presentation time; null when it has no motion (legacy static graphic). */
export function poseAt(a: Annotation, time: number, fps: number): MotionPose | null {
  if (!hasMotion(a.motion)) return null;
  return evaluateMotion(a.motion, time - a.startFrame / fps, spanSeconds(a, fps));
}

/** Centre the graphic scales and turns around, as a share of the picture. */
export function centreOf(a: Annotation): Point {
  if ("box" in a) {
    const turn = (a.box.rotation * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn);
    const hw = a.box.width / 2, hh = a.box.height / 2;
    return { x: a.box.x + hw * cos - hh * sin, y: a.box.y + hw * sin + hh * cos };
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of a.points) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
  return Number.isFinite(minX) ? { x: (minX + maxX) / 2, y: (minY + maxY) / 2 } : { x: 0.5, y: 0.5 };
}

/** Pixel transform shared by the graphic and its spotlight darkness cutout. */
export function poseTransform(a: Annotation, pose: MotionPose, W: number, H: number) {
  const centre = centreOf(a);
  const turn = "box" in a ? a.box.rotation * Math.PI / 180 : 0;
  const cx = "box" in a ? a.box.x * W + a.box.width * W / 2 * Math.cos(turn) - a.box.height * H / 2 * Math.sin(turn) : centre.x * W;
  const cy = "box" in a ? a.box.y * H + a.box.width * W / 2 * Math.sin(turn) + a.box.height * H / 2 * Math.cos(turn) : centre.y * H;
  return { x: cx + pose.dx * W, y: cy + pose.dy * H, offsetX: cx, offsetY: cy, scaleX: pose.scaleX, scaleY: pose.scaleY, rotation: pose.rotation };
}

/** The graphic with the pose's stroke, fill and colour applied to its style; geometry is untouched. */
export function withPoseStyle<T extends Annotation>(a: T, pose: MotionPose): T {
  if (pose.strokeScale === 1 && pose.fillScale === 1 && pose.color == null) return a;
  return { ...a, style: { ...a.style, strokeWidth: a.style.strokeWidth * pose.strokeScale, fillOpacity: Math.min(1, a.style.fillOpacity * pose.fillScale), ...(pose.color ? { stroke: pose.color } : {}) } };
}

/**
 * How the shown graphics behave between two presentation times: "still",
 * "changing" (every moment must be drawn) or the number of seconds after which
 * everything repeats.
 */
export function stretchBehaviour(shown: readonly Annotation[], from: number, to: number, fps: number): "still" | "changing" | number {
  let period = 0;
  for (const a of shown) {
    if (!hasMotion(a.motion)) continue;
    const start = a.startFrame / fps;
    const behaviour = motionBehaviour(a.motion, from - start, to - start, spanSeconds(a, fps));
    if (behaviour === "changing") return "changing";
    if (behaviour === "still") continue;
    if (period && Math.abs(period - behaviour) > 1e-6) return "changing";
    period = behaviour;
  }
  return period || "still";
}

/** Presentation times at which a graphic's motion starts or stops changing (cut points for the export). */
export function motionCuts(a: Annotation, fps: number): number[] {
  if (!hasMotion(a.motion)) return [];
  const start = a.startFrame / fps;
  const out: number[] = [];
  for (const w of activeWindows(a.motion, spanSeconds(a, fps))) { out.push(start + w.from); if (Number.isFinite(w.to)) out.push(start + w.to); }
  return out;
}

/** Seconds a preview of this graphic has to run to show its whole motion once. */
export function previewLength(a: Annotation, fps: number): number {
  const span = spanSeconds(a, fps);
  const natural = motionLength(a.motion, span);
  return Math.max(0.5, Number.isFinite(span) ? span : Math.max(2, natural + 0.5));
}

/** Saved scenes read back: unreadable motion data is dropped, the graphic itself is always kept. */
export function restoreSceneMotion(scene: AnnotationScene): AnnotationScene {
  let changed = false;
  const annotations = scene.annotations.map((a) => {
    const raw = (a as { motion?: unknown; groupId?: unknown });
    if (raw.motion === undefined && (raw.groupId === undefined || typeof raw.groupId === "string")) return a;
    changed = true;
    const { motion: _m, groupId: _g, ...rest } = a;
    const motion = restoreMotion(raw.motion);
    return { ...rest, ...(motion ? { motion } : {}), ...(typeof raw.groupId === "string" && raw.groupId ? { groupId: raw.groupId } : {}) } as Annotation;
  });
  return changed ? { ...scene, annotations } : scene;
}

const DRAWS = new Set(["arrow", "line", "curved_arrow", "pen", "formation", "neon_ring", "ring", "spotlight", "player_marker", "ribbon_arrow", "lofted_arrow", "chevron_arrow", "arrow_3d"]);
const NO_STROKE = new Set(["text", "label", "player_tag", "pitch_text", "spotlight"]);
const FILLED = new Set(["rectangle", "ellipse", "polygon", "zone_3d", "formation", "label", "spotlight", "ring", "neon_ring", "disc_ring", "player_marker"]);

/** Which animated properties and effects mean something for a kind of graphic, so the inspector only offers those. */
export function motionSupport(kind: string): { properties: MotionProperty[]; effects: EffectType[] } {
  const draws = DRAWS.has(kind);
  const properties: MotionProperty[] = ["x", "y", "scaleX", "scaleY", "rotation", "opacity"];
  if (!NO_STROKE.has(kind)) properties.push("strokeWidth");
  if (FILLED.has(kind)) properties.push("fillOpacity");
  if (draws) properties.push("progress");
  properties.push("color", "visible");
  const effects: EffectType[] = ["fade_in", "fade_out", "scale_in", "scale_out"];
  if (draws) effects.push("draw_on", "draw_off");
  effects.push("pulse", "double_pulse");
  if (!NO_STROKE.has(kind) || FILLED.has(kind)) effects.push("highlight");
  effects.push("emphasis", "rotate", "move");
  return { properties, effects };
}
