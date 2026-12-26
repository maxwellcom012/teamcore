import type { Annotation, AnnotationStyle, BoxAnnotation } from "../core/contracts/telestration-engine";

/**
 * Broadcast materials shared by the editor preview and the exported video:
 * light halos, ring layouts, the spotlight's shape and which part of a graphic
 * is painted under or over the players. Pure numbers only, no drawing.
 */

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const DEFAULT_GLOW = 0.7;
export const DEFAULT_DIM = 0.2;

export interface BloomPass {
  readonly width: number;
  readonly alpha: number;
}

/**
 * Halo around a tube of light: strokes that get wider and fainter, widest
 * first. Brightness falls off exponentially away from the tube; glow 0 = no halo.
 */
export function bloomPasses(width: number, glow: number, steps = 6): BloomPass[] {
  const g = clamp(glow, 0, 1);
  if (g <= 0 || width <= 0) return [];
  const out: BloomPass[] = [];
  for (let i = steps; i >= 1; i -= 1) {
    const t = i / steps;
    out.push({ width: width * (1 + (1.2 + 5.5 * g) * t), alpha: 0.42 * g * Math.exp(-2.4 * t) });
  }
  return out;
}

export interface RingLayout {
  readonly segments: number;
  /** Share of each segment's slot left empty, 0..0.8. */
  readonly gap: number;
  /** Rotation of the pattern in radians. */
  readonly turn: number;
  readonly inner: boolean;
}

export interface RingPreset {
  readonly id: string;
  readonly label: string;
  readonly segments: number;
  readonly gap: number;
  readonly inner: boolean;
}

export const RING_PRESETS: readonly RingPreset[] = [
  { id: "solid", label: "Solid", segments: 1, gap: 0, inner: false },
  { id: "split", label: "Split", segments: 2, gap: 0.12, inner: false },
  { id: "quarters", label: "Quarters", segments: 4, gap: 0.2, inner: false },
  { id: "broadcast", label: "Broadcast", segments: 8, gap: 0.28, inner: false },
  { id: "ticks", label: "Ticks", segments: 24, gap: 0.5, inner: false },
  { id: "double", label: "Double", segments: 3, gap: 0.15, inner: true },
  { id: "scanner", label: "Scanner", segments: 12, gap: 0.6, inner: true },
  { id: "halo", label: "Halo", segments: 1, gap: 0, inner: true },
];

/** Segment pattern of a neon ring; older rings without these settings keep their dash-based look. */
export function ringLayout(style: AnnotationStyle): RingLayout {
  const legacy = style.dash === "solid" ? 4 : style.dash === "dashed" ? 8 : 16;
  return {
    segments: Math.round(clamp(style.segments ?? legacy, 1, 36)),
    gap: clamp(style.gap ?? 0.24, 0, 0.8),
    turn: ((style.ringTurn ?? 0) * Math.PI) / 180,
    inner: style.innerRing ?? false,
  };
}

export function presetOf(style: AnnotationStyle): string | null {
  const layout = ringLayout(style);
  return RING_PRESETS.find((p) => p.segments === layout.segments && Math.abs(p.gap - layout.gap) < 1e-6 && p.inner === layout.inner)?.id ?? null;
}

/** The part of each segment already drawn while the ring sweeps in (phase 0..1). */
export function sweptSegments(segments: ReadonlyArray<readonly [number, number]>, turn: number, phase: number): Array<readonly [number, number]> {
  const limit = Math.PI * 2 * clamp(phase, 0, 1);
  const out: Array<readonly [number, number]> = [];
  for (const [from, to] of segments) {
    if (from >= limit) continue;
    out.push([from + turn, Math.min(to, limit) + turn]);
  }
  return out;
}

export interface SpotlightShape {
  /** Centre of the pool of light on the grass, in the object's own pixels. */
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  /** Half width of the beam where it enters the picture at the top of the box. */
  readonly top: number;
}

export function spotlightShape(width: number, height: number, squash: number): SpotlightShape {
  const cy = height * 0.88;
  return { cx: width / 2, cy, rx: width / 2, ry: Math.max(4, Math.min(height * 0.12, width * 0.44 * squash)), top: Math.max(2, width * 0.07) };
}

export interface MarkerLayout {
  /** Where the player stands. */
  readonly feet: { readonly x: number; readonly y: number };
  readonly ringRx: number;
  readonly ringRy: number;
  readonly cardHeight: number;
  /** Top of the stem, just under the name card. */
  readonly stemTop: number;
}

/** Feet sit at 90% of the box height; the name card fills the top of the box. */
export const MARKER_FEET = 0.9;

export function markerLayout(width: number, height: number, squash: number): MarkerLayout {
  const ringRx = width * 0.3;
  const cardHeight = clamp(Math.min(height * 0.2, width * 0.3), 12, 64);
  return {
    feet: { x: width / 2, y: height * MARKER_FEET },
    ringRx,
    ringRy: Math.max(2, Math.min(ringRx * squash, height * (1 - MARKER_FEET))),
    cardHeight,
    stemTop: cardHeight + 2,
  };
}

/** Whole graphic, only what lies on the grass, or only what stands above the players. */
export type RenderPart = "all" | "base" | "upper";

export interface RenderItem {
  readonly a: Annotation;
  readonly part: RenderPart;
}

/** A ground graphic whose ring stays under the players while its stem and name card are painted over them. */
export function splitsAcrossPlayers(a: Annotation): boolean {
  return a.kind === "player_marker" && a.layer === "ground";
}

/** Painted under the players. */
export function groundItems(visible: readonly Annotation[]): RenderItem[] {
  return visible.filter((a) => a.layer === "ground").map((a) => ({ a, part: splitsAcrossPlayers(a) ? "base" : "all" }));
}

/** Painted over the players: raised parts of ground graphics, then above-player graphics, then screen graphics. */
export function topItems(visible: readonly Annotation[]): RenderItem[] {
  return [
    ...visible.filter(splitsAcrossPlayers).map((a) => ({ a, part: "upper" as const })),
    ...visible.filter((a) => a.layer === "above").map((a) => ({ a, part: "all" as const })),
    ...visible.filter((a) => a.layer === "screen").map((a) => ({ a, part: "all" as const })),
  ];
}

/** Spotlights that darken the rest of the picture. */
export function dimSources(visible: readonly Annotation[]): BoxAnnotation[] {
  return visible.filter((a): a is BoxAnnotation => a.kind === "spotlight" && (a.style.dim ?? 0) > 0);
}

/** True when something must be painted over the players. */
export function needsTopPass(visible: readonly Annotation[]): boolean {
  return dimSources(visible).length > 0 || topItems(visible).length > 0;
}

/** Darkness of the picture outside the spotlights: the strongest one wins, it never adds up. */
export function dimLevel(sources: ReadonlyArray<{ readonly a: BoxAnnotation; readonly phase: number }>): number {
  let level = 0;
  for (const { a, phase } of sources) level = Math.max(level, clamp(a.style.dim ?? 0, 0, 0.85) * clamp(phase, 0, 1) * clamp(a.style.opacity, 0, 1));
  return level;
}


/** Every looping motion repeats exactly after this many seconds at normal speed, so an export can repeat one short cycle. */
export const LOOP_SECONDS = 2;
export const LIVE_SPEEDS = [0.5, 1, 2] as const;
/** Frames per second at which looping motion is drawn into an exported video. */
export const MOTION_FPS = 15;

const MOVING = new Set<string>(["neon_ring", "ring", "player_marker", "spotlight", "chevron_arrow", "ribbon_arrow", "lofted_arrow", "formation", "arrow", "curved_arrow", "zone_3d", "polygon", "rectangle", "ellipse"]);

/** Kinds that have a continuous motion. */
export const canMove = (kind: string) => MOVING.has(kind);

export function isLive(a: Annotation): boolean {
  return canMove(a.kind) && a.style.live === true;
}

export function liveSpeed(style: AnnotationStyle): number {
  const wanted = style.liveSpeed ?? 1;
  return LIVE_SPEEDS.reduce((best, speed) => (Math.abs(speed - wanted) < Math.abs(best - wanted) ? speed : best), 1 as number);
}

/** Position inside the graphic's motion cycle at this video time, 0..1 (never 1); null when it does not move. */
export function loopPhase(a: Annotation, time: number | null | undefined): number | null {
  if (time == null || !Number.isFinite(time) || !isLive(a)) return null;
  const cycles = (time * liveSpeed(a.style)) / LOOP_SECONDS;
  const phase = cycles - Math.floor(cycles);
  return phase >= 1 ? 0 : phase;
}

/** Seconds after which everything moving in this set looks exactly the same again; 0 when nothing moves. */
export function loopPeriod(annotations: readonly Annotation[]): number {
  let period = 0;
  for (const a of annotations) if (isLive(a)) period = Math.max(period, LOOP_SECONDS / liveSpeed(a.style));
  return period;
}

/** 0 -> 1 -> 0 over one cycle, smooth at both ends. */
export const swell = (phase: number) => 0.5 - 0.5 * Math.cos(Math.PI * 2 * phase);

/** How far a segmented ring has turned (radians): a whole number of segment slots per cycle, so the loop has no jump. */
export function ringSpin(segments: number, gap: number, phase: number | null): number {
  if (phase == null || gap <= 0) return 0;
  const count = Math.max(1, Math.round(segments));
  const slots = count < 4 ? 1 : Math.round(count / 4);
  return phase * slots * ((Math.PI * 2) / count);
}

/** A ring of light spreading out from a marker and fading: its size and strength at this point of the cycle. */
export function ripple(phase: number): { readonly scale: number; readonly alpha: number } {
  const p = clamp(phase, 0, 1);
  return { scale: 1 + 0.5 * p, alpha: 0.6 * (1 - p) ** 1.6 };
}

/** Brightness (0..1) of a point at `at` (0..1 along a path) while a highlight travels along it. */
export function flow(at: number, phase: number, width = 0.3): number {
  const d = Math.abs(((((at - phase) % 1) + 1.5) % 1) - 0.5);
  return clamp(1 - d / Math.max(0.01, width), 0, 1);
}

/** Seconds a new graphic takes to arrive on screen. */
export const DEFAULT_ENTRANCE = 0.5;

export interface BandLayout {
  /** Width of the white band as a share of the ring radius. */
  readonly band: number;
  /** Outer and inner edge of the coloured ring inside it, as shares of the radius. */
  readonly accentOuter: number;
  readonly accentInner: number;
  readonly segments: number;
  readonly gap: number;
}

/** Broadcast player ring: a solid white band with a coloured, segmented ring turning inside it. */
export function bandLayout(style: AnnotationStyle, radius: number): BandLayout {
  const layout = ringLayout({ ...style, segments: style.segments ?? 1, gap: style.gap ?? 0 });
  const band = clamp((style.strokeWidth * 2.6) / Math.max(1, radius), 0.14, 0.32);
  const accentOuter = 1 - band - 0.07;
  return {
    band,
    accentOuter,
    accentInner: Math.max(0.12, accentOuter - band * 0.8),
    segments: layout.segments > 1 ? layout.segments : 3,
    gap: layout.gap > 0 ? layout.gap : 0.22,
  };
}
