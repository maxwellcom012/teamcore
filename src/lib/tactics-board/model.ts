// Tactics board model + animation maths. Pure, browser-safe, no UI.
// Coordinates are metres on a 105 x 68 pitch (x → attacking right).

import { POSITION_GROUP_ORDER, positionGroup } from "@/lib/player-comparison/core/positions";

export type Pt = { x: number; y: number };
export type ItemKind = "player" | "ball" | "cone" | "pole" | "goal" | "bigGoal" | "text" | "mannequin" | "hurdle";
export type TextFx = "none" | "fade" | "rise" | "type" | "pop" | "slide";
export type TextStyle = "plain" | "pill" | "pointer" | "count" | "painted" | "roster" | "card" | "status";
/** One row of a squad list card (snapshot of the linked squad player). */
export interface RosterRow { playerId?: string; name: string; number?: number | null; position?: string | null; photoPath?: string | null }

const ROSTER_POSITION_ORDER = ["GK", "CB", "LB", "RB", "LWB", "RWB", "SW", "DF", "CDM", "DM", "CM", "LM", "RM", "CAM", "AM", "MF", "LW", "RW", "SS", "CF", "ST", "FW"] as const;
/** Squad cards always read goalkeeper → defenders → midfielders → attackers, regardless of selection order. */
export function sortRosterRows(rows: readonly RosterRow[]): RosterRow[] {
  return rows.map((row, index) => ({ row, index })).sort((a, b) => {
    const groupDiff = POSITION_GROUP_ORDER.indexOf(positionGroup(a.row.position)) - POSITION_GROUP_ORDER.indexOf(positionGroup(b.row.position));
    if (groupDiff) return groupDiff;
    const aPosition = ROSTER_POSITION_ORDER.indexOf((a.row.position?.trim().toUpperCase() ?? "") as typeof ROSTER_POSITION_ORDER[number]);
    const bPosition = ROSTER_POSITION_ORDER.indexOf((b.row.position?.trim().toUpperCase() ?? "") as typeof ROSTER_POSITION_ORDER[number]);
    const positionDiff = (aPosition < 0 ? 99 : aPosition) - (bPosition < 0 ? 99 : bPosition);
    if (positionDiff) return positionDiff;
    const numberDiff = (a.row.number ?? 999) - (b.row.number ?? 999);
    if (numberDiff) return numberDiff;
    return a.row.name.localeCompare(b.row.name) || a.index - b.index;
  }).map(({ row }) => row);
}
/** Card height in metres for a squad list with n rows. */
export const rosterCardHeight = (n: number, size = 2) => size * 2.2 + Math.max(1, n) * size * 1.45 + size * 0.4;
/** Effective text style; legacy boards with text3d render as painted. */
export function textStyleOf(item: Pick<BoardItem, "textStyle" | "text3d">): TextStyle {
  return item.textStyle ?? (item.text3d ? "painted" : "plain");
}
/** Entrance animation state for a text at reveal r (0..1): opacity, scale, x/y offset. */
export function textEntrance(fx: TextFx, r: number): { op: number; scale: number; dx: number; dy: number } {
  const c = Math.min(1, Math.max(0, r));
  const e = 1 - Math.pow(1 - c, 3);
  if (fx === "pop") {
    const k = 1.70158;
    const t = c - 1;
    return { op: Math.min(1, c * 3), scale: c === 0 ? 0 : 1 + (k + 1) * t ** 3 + k * t ** 2, dx: 0, dy: 0 };
  }
  if (fx === "slide") return { op: e, scale: 1, dx: -(1 - e) * 6, dy: 0 };
  if (fx === "fade") return { op: e, scale: 1, dx: 0, dy: 0 };
  if (fx === "rise") return { op: e, scale: 1, dx: 0, dy: (1 - e) * 2.5 };
  return { op: 1, scale: 1, dx: 0, dy: 0 };
}
export type Team = "home" | "away" | "gk";

export interface BoardItem {
  id: string;
  kind: ItemKind;
  team?: Team;
  number?: number;
  label?: string;
  /** Linked squad player (display only). */
  playerId?: string;
  /** Player profile photo storage path (resolved to an image at display time). */
  photoPath?: string;
  spotlight?: boolean;
  /** Equipment / text colour: legacy "a" | "b" or a palette hex. */
  color?: string;
  /** Equipment drawing: flat marker (top-down) or tall 3D shape. */
  variant?: "flat" | "tall";
  /** Text options. */
  textFx?: TextFx;
  textStyle?: TextStyle;
  text3d?: boolean;
  textSize?: number;
  textBg?: boolean;
  /** Squad list card rows (textStyle "roster"). */
  roster?: RosterRow[];
  /** Equipment orientation in degrees (clockwise). */
  angle?: number;
  /** Broadcast card / status pill second line. */
  subtitle?: string;
  /** Broadcast card: board item the dotted tether points to. */
  targetId?: string;
  /** Player pressure heat-spot glow underneath. */
  heat?: boolean;
}

/** Ten board colours for markings, equipment and text. */
export const BOARD_COLORS = ["#ffffff", "#22d3ee", "#facc15", "#ef4444", "#10b981", "#f97316", "#a855f7", "#3b82f6", "#a3e635", "#94a3b8"] as const;
/** Map legacy equipment colours to palette values. */
export const equipColor = (c?: string) => (c === "b" ? "#f97316" : !c || c === "a" ? "#22d3ee" : c);

export type ArrowKind = "run" | "pass" | "line" | "dribble" | "zone" | "measure" | "area" | "light";

/** Non-movement annotations: never snap to players or drive animation. */
export const isAnnotation = (k: ArrowKind) => k === "zone" || k === "measure" || k === "area" || k === "light";
/** Spotlight only: radius in metres = distance from centre (from) to edge handle (to). */
export const lightRadius = (a: { from: Pt; to: Pt }) => Math.max(2, Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y));
/** Man-to-man marking: consecutive clicked players form marker → marked pairs. */
export function manPairs<T>(points: T[]): [T, T][] { const out: [T, T][] = []; for (let i = 0; i + 1 < points.length; i += 2) out.push([points[i]!, points[i + 1]!]); return out; }

/** Width × height (metres) and area of a rectangle drawn from two corners. */
export function rectDims(a: Pt, b: Pt) {
  const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
  return { w, h, area: w * h };
}

/** Straight-line distance in metres between two board points. */
export const distanceM = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/** Wavy (zig-zag) polyline along the arrow's curve — used for dribble arrows. */
export function wavyPoints(a: Pt, c: Pt, b: Pt, amp = 0.55, endT = 0.94): Pt[] {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(12, Math.round(len * 2.2));
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * endT;
    const p = bezier(a, c, b, t);
    const q = bezier(a, c, b, Math.min(1, t + 0.01));
    const dx = q.x - p.x, dy = q.y - p.y;
    const n = Math.hypot(dx, dy) || 1;
    const fade = Math.min(1, t / 0.08, (endT - t) / 0.08);
    const w = Math.sin(i * 1.2) * amp * fade;
    pts.push({ x: p.x - (dy / n) * w, y: p.y + (dx / n) * w });
  }
  return pts;
}
export interface BoardArrow {
  id: string;
  kind: ArrowKind;
  from: Pt;
  to: Pt;
  bend: number; // -1..1, perpendicular control-point offset as share of length
  label?: string;
  /** Id of the drawing this one was carried forward from (keeps reveal animation to the first stage). */
  origin?: string;
  color?: string;
  /** Pass only: high lofted ball (ball rises in an arc). */
  lofted?: boolean;
  /** Shaded zone only: outline shape (default rectangle). */
  shape?: ZoneShape;
  /** Shaded zone only: fill treatment (default hatched). */
  fill?: ZoneFill;
  /** Spotlight only: how dark the rest of the pitch gets (0.2–0.85, default 0.6). */
  dim?: number;
}
export type ZoneShape = "rect" | "ellipse";
export type ZoneFill = "hatch" | "solid" | "outline" | "glow";

export interface BoardStage {
  positions: Record<string, Pt>;
  arrows: BoardArrow[];
  /** Item ids highlighted in this stage only. */
  spotlights?: string[];
  /** Item ids with a pulsing ground ring in this stage only. */
  pulses?: string[];
  /** Playback camera for this stage; undefined = the board's default camera. */
  camera?: StageCamera;
  /** How each item travels from this stage to the next (independent of drawn arrows). */
  moves?: Record<string, ItemMove>;
  /** Temporarily skipped in Play and video export; kept for editing. */
  skip?: boolean;
  /** Pitch-line ids glowing in this stage only (see PITCH_LINES). */
  glowLines?: string[];
  /** Auto offside line for this stage: "right" = our attack (opponents defend x=105), "left" = their attack. */
  offside?: "right" | "left";
  /** Player ids casting a cover shadow (blocked passing cone away from the ball) in this stage only. */
  shadows?: string[];
  /** Player id → viewing direction in degrees (0 = towards x+, clockwise) for a scan cone, this stage only. */
  scans?: Record<string, number>;
  /** Player ids emitting a pressing / action shockwave in this stage only. */
  waves?: string[];
}

/** Movement style of one item between two stages: bend 0 = straight; lofted = high ball. */
export interface ItemMove { bend: number; lofted?: boolean }

/** Per-stage camera: a preset mode, or a saved custom framing (world centre in metres + zoom). */
export interface StageCamera {
  mode: CameraMode | "custom";
  center?: Pt;
  k?: number;
}

/** line = linked players; filled = polygon in click order; overload = rounded hull around the group. */
export type FormationMarkingStyle = "line" | "filled" | "overload" | "beam" | "man";
export interface FormationMarking {
  id: string;
  /** Player ids in tactical order (for example left back → centre backs → right back). */
  itemIds: string[];
  style: FormationMarkingStyle;
  color?: string;
  /** First stage the marking appears in (shown from here onward). */
  startStage?: number;
  /** Stages where this marking was deleted (hidden there only; other stages keep it). */
  hiddenStages?: number[];
  /** Overload only: custom badge text; empty = automatic "3 v 2" count. */
  label?: string;
  /** Overload only: show the badge (default true). */
  showCount?: boolean;
}

export type PitchMode = "full" | "half" | "drill";
export type PlayerStyle = "kit" | "token";

export type Orientation = "horizontal" | "vertical";
export type PitchTheme = "emerald" | "night" | "blueprint" | "chalk" | "noir";
export type LabelMode = "both" | "number" | "name" | "none" | "photo" | "photo-name";

export interface BoardDoc {
  version: 1;
  pitch: PitchMode;
  style: PlayerStyle;
  orientation?: Orientation;
  theme?: PitchTheme;
  labelMode?: LabelMode;
  /** Size multiplier for every player (0.5–1.5, default 1). */
  playerScale?: number;
  /** Size multiplier for the ball (0.5–2, default 1). */
  ballScale?: number;
  items: BoardItem[];
  /** Player-linked tactical lines/areas; positions always come from the stages. */
  markings?: FormationMarking[];
  stages: BoardStage[];
  /** Library folder name ("" / undefined = unfiled). */
  folder?: string;
  /** Kit colours per team (palette hex); undefined = theme default. */
  teamColors?: Partial<Record<Team, string>>;
}

export const PITCH_W = 105;
export const PITCH_H = 68;
export const STAGE_SECONDS = 1.6;

export const uid = () => Math.random().toString(36).slice(2, 10);

export function emptyBoard(): BoardDoc {
  return { version: 1, pitch: "full", style: "token", items: [], stages: [{ positions: {}, arrows: [] }] };
}

/**
 * Whether the world (horizontal metres) is rotated 90° for display.
 * Half pitch is naturally portrait, so it rotates to look landscape.
 */
export function isRotated(p: PitchMode, o: Orientation = "horizontal") {
  return p === "half" ? o === "horizontal" : o === "vertical";
}
/** Display transform: rotated → attacking goal at the top. */
export const ROTATE_MATRIX = `matrix(0 -1 1 0 0 ${PITCH_W})`;
export function toDisplay(p: Pt, rotated: boolean): Pt {
  return rotated ? { x: p.y, y: PITCH_W - p.x } : p;
}

export function fromDisplay(d: Pt, rotated: boolean): Pt {
  return rotated ? { x: PITCH_W - d.y, y: d.x } : d;
}

export function viewBoxFor(p: PitchMode, o: Orientation = "horizontal") {
  const rot = isRotated(p, o);
  if (p === "half") return rot ? { x: -2, y: -2.5, w: PITCH_H + 4, h: 57.5 } : { x: 50, y: -2, w: 57.5, h: PITCH_H + 4 };
  return rot ? { x: -3, y: -3, w: PITCH_H + 6, h: PITCH_W + 6 } : { x: -3, y: -3, w: PITCH_W + 6, h: PITCH_H + 6 };
}

/** Stage index shown at a global animation time (always valid). */
export function stageIndexAt(doc: BoardDoc, time: number): number {
  const i = Math.floor(Math.max(0, Number.isFinite(time) ? time : 0) / STAGE_SECONDS);
  return Math.min(Math.max(i, 0), doc.stages.length - 1);
}

export function isSpotlit(doc: BoardDoc, stage: number, id: string): boolean {
  const s = doc.stages[stage];
  if (s?.spotlights) return s.spotlights.includes(id);
  return !!doc.items.find((i) => i.id === id)?.spotlight;
}

/** Toggle a highlight for one stage; migrates legacy board-wide highlight to per-stage. */
export function setSpotlight(doc: BoardDoc, stage: number, id: string, on: boolean): BoardDoc {
  doc.stages.forEach((s, i) => {
    if (!s.spotlights) s.spotlights = doc.items.filter((it) => it.spotlight).map((it) => it.id);
    if (i === stage) s.spotlights = on ? [...new Set([...s.spotlights, id])] : s.spotlights.filter((x) => x !== id);
  });
  doc.items.forEach((it) => delete it.spotlight);
  return doc;
}

export const isPulsed = (doc: BoardDoc, stage: number, id: string) => !!doc.stages[stage]?.pulses?.includes(id);
export function setPulse(doc: BoardDoc, stage: number, id: string, on: boolean): BoardDoc {
  const s = doc.stages[stage];
  if (!s) return doc;
  const cur = s.pulses ?? [];
  s.pulses = on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id);
  return doc;
}

/** Drawing identity across stages (carried copies share their origin). */
export const arrowKey = (a: BoardArrow) => a.origin ?? a.id;
type ArrowEdit = Partial<Pick<BoardArrow, "from" | "to" | "bend" | "label" | "color" | "lofted" | "shape" | "fill" | "dim">>;
const sameVal = (a: unknown, b: unknown): boolean => {
  if (a && b && typeof a === "object" && typeof b === "object") {
    const p = a as Pt, q = b as Pt;
    return Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6;
  }
  return a === b;
};
/**
 * Edit a drawing in `stage` and carry the change forward: each later stage's copy of the
 * same drawing takes the new value while it still holds the old one, so a deliberate
 * per-stage change further on is kept and earlier stages are never touched.
 */
export function editArrowForward(doc: BoardDoc, stage: number, id: string, edit: ArrowEdit | ((a: BoardArrow) => ArrowEdit)): BoardDoc {
  const base = doc.stages[stage]?.arrows.find((a) => a.id === id);
  if (!base) return doc;
  const patch = typeof edit === "function" ? edit(base) : edit;
  const key = arrowKey(base);
  for (const f of Object.keys(patch) as (keyof ArrowEdit)[]) {
    const old = structuredClone(base[f]);
    const next = patch[f];
    (base as unknown as Record<string, unknown>)[f] = structuredClone(next);
    for (let s = stage + 1; s < doc.stages.length; s++) {
      const copy = doc.stages[s].arrows.find((a) => a.label !== "__path" && arrowKey(a) === key);
      if (!copy || !sameVal(copy[f], old)) break;
      (copy as unknown as Record<string, unknown>)[f] = structuredClone(next);
    }
  }
  return doc;
}
/** Remove a drawing from `stage` only; every other stage keeps its copy. */
export function removeArrowAt(doc: BoardDoc, stage: number, id: string): BoardDoc {
  const s = doc.stages[stage];
  if (s) s.arrows = s.arrows.filter((a) => a.id !== id);
  return doc;
}
/** Batch removal is stage-local; retain shared items while another stage uses them. */
export function removeItemsAt(doc: BoardDoc, stage: number, ids: readonly string[]): BoardDoc {
  const current = doc.stages[stage];
  if (!current) return doc;
  const removed = new Set<string>();
  for (const id of new Set(ids)) {
    if (!current.positions[id]) continue;
    delete current.positions[id];
    if (!doc.stages.some((s) => s.positions[id])) removed.add(id);
  }
  doc.items = doc.items.filter((item) => !removed.has(item.id));
  doc.markings = (doc.markings ?? []).map((marking) => ({
    ...marking, itemIds: marking.itemIds.filter((id) => !removed.has(id)),
  })).filter((marking) => marking.itemIds.length >= 2);
  return doc;
}
/** Is a player-linked marking shown in `stage`? (from startStage onward, minus stages it was deleted from) */
export function markingVisibleAt(m: FormationMarking, stage: number): boolean {
  return (m.startStage ?? 0) <= stage && !(m.hiddenStages ?? []).includes(stage);
}
/** 0..1 visibility of a marking during playback: draws in when it first appears in a stage, fades out before a stage that hides it. */
export function markingRevealAt(m: FormationMarking, time: number, stageCount: number): number {
  const s = Math.min(Math.max(0, Math.floor(Math.max(0, time) / STAGE_SECONDS)), stageCount - 1);
  if (!markingVisibleAt(m, s)) return 0;
  const enter = s > 0 && markingVisibleAt(m, s - 1) ? 1 : revealAt(s, time);
  const exit = s + 1 < stageCount && !markingVisibleAt(m, s + 1) ? Math.min(1, Math.max(0, ((s + 1) * STAGE_SECONDS - time) / 0.35)) : 1;
  return Math.min(enter, exit);
}
/** Delete a marking from `stage` only; it is dropped entirely once no stage shows it. */
export function removeMarkingAt(doc: BoardDoc, stage: number, id: string): BoardDoc {
  const m = doc.markings?.find((x) => x.id === id);
  if (!m) return doc;
  m.hiddenStages = [...new Set([...(m.hiddenStages ?? []), stage])].sort((a, b) => a - b);
  if (!doc.stages.some((_, i) => markingVisibleAt(m, i))) doc.markings = doc.markings!.filter((x) => x.id !== id);
  return doc;
}
/** Keep marking stage indices aligned after inserting a copy of `stage` right after it. */
export function markingsAfterDuplicate(doc: BoardDoc, stage: number): BoardDoc {
  for (const m of doc.markings ?? []) {
    if ((m.startStage ?? 0) > stage) m.startStage = (m.startStage ?? 0) + 1;
    const h = (m.hiddenStages ?? []).map((i) => (i > stage ? i + 1 : i));
    if (h.includes(stage)) h.push(stage + 1);
    if (m.hiddenStages) m.hiddenStages = h.sort((a, b) => a - b);
  }
  return doc;
}
/** Keep marking stage indices aligned after deleting `stage`. */
export function markingsAfterDelete(doc: BoardDoc, stage: number): BoardDoc {
  for (const m of doc.markings ?? []) {
    if ((m.startStage ?? 0) > stage) m.startStage = (m.startStage ?? 0) - 1;
    if (m.hiddenStages) m.hiddenStages = m.hiddenStages.filter((i) => i !== stage).map((i) => (i > stage ? i - 1 : i));
  }
  return doc;
}
/** Remove a drawing from `stage` and every later stage; earlier stages keep it. */
export function removeArrowForward(doc: BoardDoc, stage: number, id: string): BoardDoc {
  const base = doc.stages[stage]?.arrows.find((a) => a.id === id);
  if (!base) return doc;
  const key = arrowKey(base);
  doc.stages.forEach((s, i) => { if (i >= stage) s.arrows = s.arrows.filter((a) => a.id !== id && !(a.label !== "__path" && arrowKey(a) === key)); });
  return doc;
}
/** First stage where this drawing appears — the stage its draw-in animation plays in. */
export function arrowFirstStage(doc: BoardDoc, stage: number, a: BoardArrow): number {
  let i = stage;
  while (i > 0 && doc.stages[i - 1].arrows.some((b) => arrowKey(b) === arrowKey(a))) i--;
  return i;
}
/** First stage where an item has a position. */
export function itemFirstStage(doc: BoardDoc, id: string): number {
  const i = doc.stages.findIndex((s) => s.positions[id]);
  return i < 0 ? 0 : i;
}
export const REVEAL_SECONDS = 0.8;
/** 0..1 draw-in progress for something that first appears at `first` stage, at animation time. */
export function revealAt(first: number, time: number): number {
  const t = (time - first * STAGE_SECONDS) / REVEAL_SECONDS;
  return Math.min(1, Math.max(0, t));
}

/** Formation shapes for a team attacking right; x/y in metres, GK first. */
export const FORMATIONS: Record<string, [number, number][]> = {
  "4-3-3": [[5, 34], [22, 10], [20, 26], [20, 42], [22, 58], [36, 34], [42, 22], [42, 46], [58, 12], [62, 34], [58, 56]],
  "4-2-3-1": [[5, 34], [22, 10], [20, 26], [20, 42], [22, 58], [34, 27], [34, 41], [48, 12], [50, 34], [48, 56], [62, 34]],
  "4-4-2": [[5, 34], [22, 10], [20, 26], [20, 42], [22, 58], [40, 12], [38, 27], [38, 41], [40, 56], [58, 28], [58, 40]],
  "4-1-4-1": [[5, 34], [22, 10], [20, 26], [20, 42], [22, 58], [32, 34], [44, 12], [44, 27], [44, 41], [44, 56], [60, 34]],
  "3-5-2": [[5, 34], [20, 20], [19, 34], [20, 48], [40, 6], [36, 26], [34, 34], [36, 42], [40, 62], [58, 28], [58, 40]],
  "3-4-3": [[5, 34], [20, 20], [19, 34], [20, 48], [38, 8], [36, 28], [36, 40], [38, 60], [56, 14], [60, 34], [56, 54]],
  "5-3-2": [[5, 34], [26, 6], [19, 20], [18, 34], [19, 48], [26, 62], [38, 22], [36, 34], [38, 46], [56, 28], [56, 40]],
  "5-4-1": [[5, 34], [24, 6], [18, 20], [17, 34], [18, 48], [24, 62], [36, 12], [35, 27], [35, 41], [36, 56], [54, 34]],
};
export const FORMATION_NAMES = Object.keys(FORMATIONS);
const SHIRTS: Record<string, number[]> = {
  "4-3-3": [1, 2, 4, 5, 3, 6, 8, 10, 7, 9, 11],
  "4-2-3-1": [1, 2, 4, 5, 3, 6, 8, 7, 10, 11, 9],
  "4-4-2": [1, 2, 4, 5, 3, 7, 6, 8, 11, 9, 10],
  "4-1-4-1": [1, 2, 4, 5, 3, 6, 7, 8, 10, 11, 9],
  "3-5-2": [1, 4, 5, 6, 2, 8, 10, 7, 3, 9, 11],
  "3-4-3": [1, 4, 5, 6, 2, 8, 10, 3, 7, 9, 11],
  "5-3-2": [1, 2, 4, 5, 6, 3, 8, 10, 7, 9, 11],
  "5-4-1": [1, 2, 4, 5, 6, 3, 7, 8, 10, 11, 9],
};

/** Build a board with our formation (attacking right) vs an opponent formation (mirrored). */
export function formationBoard(home = "4-3-3", away: string | null = "4-4-2", base?: Partial<BoardDoc>): BoardDoc {
  const items: BoardItem[] = [];
  const positions: Record<string, Pt> = {};
  (FORMATIONS[home] ?? FORMATIONS["4-3-3"]).forEach(([x, y], i) => {
    const id = `h${i}`;
    items.push({ id, kind: "player", team: i === 0 ? "gk" : "home", number: (SHIRTS[home] ?? SHIRTS["4-3-3"])[i] });
    positions[id] = { x: x * 0.95, y };
  });
  if (away) {
    (FORMATIONS[away] ?? FORMATIONS["4-4-2"]).forEach(([x, y], i) => {
      const id = `a${i}`;
      items.push({ id, kind: "player", team: "away", number: (SHIRTS[away] ?? SHIRTS["4-4-2"])[i] });
      positions[id] = { x: PITCH_W - x * 0.95, y: PITCH_H - y };
    });
  }
  items.push({ id: "ball", kind: "ball" });
  positions.ball = { x: 37.5, y: 34 };
  return { version: 1, pitch: "full", style: "token", ...base, items, stages: [{ positions, arrows: [], spotlights: [] }] };
}

/** 4-3-3 vs 4-4-2 starter template. */
export function formationTemplate(): BoardDoc {
  return formationBoard("4-3-3", "4-4-2");
}

/** Control point of a quadratic bezier between a and b with a perpendicular bend. */
export function controlPoint(a: Pt, b: Pt, bend: number): Pt {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { x: mx - dy * bend, y: my + dx * bend };
}

export function bezier(a: Pt, c: Pt, b: Pt, t: number): Pt {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

/** Ball: struck fast, arrives at ~75% of the stage, then settles (real pass feel). */
export const ballEase = (t: number) => { const u = Math.min(t / 0.75, 1); return 1 - Math.pow(1 - u, 2.2); };
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const near = (a: Pt, b: Pt, r = 3) => Math.hypot(a.x - b.x, a.y - b.y) <= r;

/**
 * Position of an item at a global animation time (seconds).
 * Between stage i and i+1 the item travels along an arrow of stage i+1
 * whose start/end match its positions (curved runs stay curved), else linearly.
 */
export function positionAt(doc: BoardDoc, id: string, time: number): Pt | null {
  if (!Number.isFinite(time)) time = 0;
  const n = doc.stages.length;
  const seg = Math.min(Math.max(time / STAGE_SECONDS, 0), n - 1);
  const i = Math.min(Math.floor(seg), n - 1);
  const from = doc.stages[i]?.positions[id];
  if (i >= n - 1 || !from) return from ?? null;
  const to = doc.stages[i + 1].positions[id] ?? from;
  const item = doc.items.find((x) => x.id === id);
  const raw = seg - i;
  if (item?.kind === "ball") {
    // carry: ball glued to a player at both ends of the stage runs with him
    const carrier = doc.items.find((o) => {
      if (o.kind !== "player") return false;
      const a = doc.stages[i].positions[o.id], b = doc.stages[i + 1].positions[o.id];
      return !!a && !!b && Math.hypot(a.x - from.x, a.y - from.y) < 3 && Math.hypot(b.x - to.x, b.y - to.y) < 3 && Math.hypot(b.x - a.x, b.y - a.y) > 0.5;
    });
    if (carrier) {
      const a = doc.stages[i].positions[carrier.id]!, b = doc.stages[i + 1].positions[carrier.id]!;
      const pp = positionAt(doc, carrier.id, time)!;
      const k = easeInOut(raw);
      return { x: pp.x + (from.x - a.x) * (1 - k) + (to.x - b.x) * k, y: pp.y + (from.y - a.y) * (1 - k) + (to.y - b.y) * k };
    }
  }
  const t = item?.kind === "ball" ? ballEase(raw) : easeInOut(raw);
  const mv = doc.stages[i].moves?.[id];
  if (mv && mv.bend !== 0) {
    return bezier(from, controlPoint(from, to, mv.bend), to, t);
  }
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

/** Ball lift (0..1) during a long move — used for shadow offset / scale. */
export function ballLift(doc: BoardDoc, time: number): number {
  if (!Number.isFinite(time)) return 0;
  const n = doc.stages.length;
  const seg = Math.min(Math.max(time / STAGE_SECONDS, 0), n - 1);
  const i = Math.floor(seg);
  if (i < 0 || i >= n - 1) return 0;
  const a = doc.stages[i].positions.ball;
  const b = doc.stages[i + 1].positions.ball;
  if (!a || !b) return 0;
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (doc.stages[i].moves?.ball?.lofted) return Math.sin((seg - i) * Math.PI) * Math.min(1.6, 0.8 + d / 50);
  if (d < 25) return 0;
  return Math.sin((seg - i) * Math.PI) * Math.min(1, (d - 25) / 30);
}

/** Points of a formation marking at a stage, or at an animation time (moves with players). */
export function markingPoints(doc: BoardDoc, m: FormationMarking, stage: number, time?: number): Pt[] {
  return m.itemIds
    .map((id) => (time !== undefined ? positionAt(doc, id, time) : doc.stages[stage]?.positions[id] ?? null))
    .filter((p): p is Pt => !!p);
}

/** Convex hull (counter-clockwise, no repeated end point). */
export function convexHull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: Pt[] = [], hi: Pt[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

/** Rounded hull that keeps `pad` metres around every player (capsule for two, circle for one). */
export function overloadHull(pts: Pt[], pad = 2.6, seg = 16): Pt[] {
  if (pts.length === 0) return [];
  const ring = pts.flatMap((c) => Array.from({ length: seg }, (_, i) => {
    const a = (i / seg) * Math.PI * 2;
    return { x: c.x + Math.cos(a) * pad, y: c.y + Math.sin(a) * pad };
  }));
  return convexHull(ring);
}

/** Players of each side inside an overload marking (goalkeeper counts with our team). */
export function overloadCount(doc: BoardDoc, m: FormationMarking): { ours: number; theirs: number } {
  let ours = 0, theirs = 0;
  for (const id of m.itemIds) {
    const it = doc.items.find((i) => i.id === id);
    if (!it || it.kind !== "player") continue;
    if (it.team === "away") theirs++; else ours++;
  }
  return { ours, theirs };
}

/** Badge text for an overload: custom label, else "3 v 2" (or "4 players" with one side only). */
export function overloadLabel(doc: BoardDoc, m: FormationMarking): string {
  if (m.label?.trim()) return m.label.trim();
  const { ours, theirs } = overloadCount(doc, m);
  if (ours && theirs) return `${ours} v ${theirs}`;
  const n = ours + theirs;
  return `${n} player${n === 1 ? "" : "s"}`;
}

export const totalDuration = (doc: BoardDoc) => Math.max(0, doc.stages.length - 1) * STAGE_SECONDS;

const DOC_PREFIX = "tcboard:v1:";
export function serializeBoard(doc: BoardDoc): string {
  return DOC_PREFIX + JSON.stringify(doc);
}
export function parseBoard(text: string | null | undefined): BoardDoc | null {
  if (!text || !text.startsWith(DOC_PREFIX)) return null;
  try {
    const d = JSON.parse(text.slice(DOC_PREFIX.length)) as BoardDoc;
    if (d.version !== 1 || !Array.isArray(d.items) || !Array.isArray(d.stages) || d.stages.length === 0) return null;
    return d;
  } catch {
    return null;
  }
}

/** Camera framing presets used during playback. */
export type CameraMode = "off" | "ball" | "action" | "att-third" | "mid-third" | "def-third" | "box" | "left" | "right";
/** World rectangle (metres, our team attacks right) framed by a zone camera. */
export function cameraZone(m: CameraMode): { x0: number; y0: number; x1: number; y1: number } | null {
  switch (m) {
    case "att-third": return { x0: 66, y0: 0, x1: PITCH_W, y1: PITCH_H };
    case "mid-third": return { x0: 30, y0: 0, x1: 75, y1: PITCH_H };
    case "def-third": return { x0: 0, y0: 0, x1: 39, y1: PITCH_H };
    case "box": return { x0: 78, y0: 10, x1: PITCH_W, y1: 58 };
    case "left": return { x0: 0, y0: 0, x1: PITCH_W, y1: 38 };
    case "right": return { x0: 0, y0: 30, x1: PITCH_W, y1: PITCH_H };
    default: return null;
  }
}
/** Camera that applies while a stage plays: the stage's own setting, otherwise the board default. */
export function stageCameraAt(doc: BoardDoc, stage: number, fallback: CameraMode): StageCamera {
  const c = doc.stages[stage]?.camera;
  if (c && (c.mode !== "custom" || (c.center && c.k))) return c;
  return { mode: fallback };
}

/** Velocity (m/s of animation time) of an item at time t, for running motion. */
export function velocityAt(doc: BoardDoc, id: string, t: number): Pt | null {
  const dt = 0.06;
  const a = positionAt(doc, id, Math.max(0, t - dt)), b = positionAt(doc, id, t);
  if (!a || !b) return null;
  const span = t - Math.max(0, t - dt);
  if (span <= 0) return null;
  return { x: (b.x - a.x) / span, y: (b.y - a.y) / span };
}

/** Move a stage to a new index (drawings, highlights and camera travel with it). */
export function moveStage(doc: BoardDoc, from: number, to: number): BoardDoc {
  if (to < 0 || to >= doc.stages.length || from === to) return doc;
  const [st] = doc.stages.splice(from, 1);
  doc.stages.splice(to, 0, st);
  const map = (i: number) => (i === from ? to : from < to ? (i > from && i <= to ? i - 1 : i) : (i >= to && i < from ? i + 1 : i));
  for (const m of doc.markings ?? []) if (m.hiddenStages) m.hiddenStages = m.hiddenStages.map(map).sort((a, b) => a - b);
  return doc;
}

/** Lighter shade of a hex colour for kit highlights. */
export function lighten(hex: string, f = 0.45): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * f));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}

/** Ball-trail point update: resets on jumps (seek/teleport) and ignores a still ball. */
export function pushTrail(tr: Pt[], p: Pt, max = 14): Pt[] {
  const last = tr[tr.length - 1];
  if (last) {
    const d = Math.hypot(last.x - p.x, last.y - p.y);
    if (d > 8) { tr.length = 0; tr.push(p); return tr; }
    if (d <= 0.3) { if (tr.length > 1) tr.shift(); return tr; }
  }
  tr.push(p);
  if (tr.length > max) tr.shift();
  return tr;
}

/** Readable number ink on a kit colour: dark on light shirts, white on dark shirts. */
export function contrastInk(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#0f172a" : "#ffffff";
}

/** Goal frames in pitch metres (mouth width, depth behind the line) for net occlusion. */
export const GOAL_DIMS = { goal: { w: 5, d: 1.8 }, bigGoal: { w: 7.32, d: 2.2 } } as const;
/** True when a ball position sits inside a pitch goal or a placed goal item (presentation only). */
export function ballInNet(p: Pt, goals: { kind: ItemKind; at: Pt }[]): boolean {
  if (p.y >= 30.34 && p.y <= 37.66 && (p.x < -0.15 || p.x > PITCH_W + 0.15)) return true;
  return goals.some(({ kind, at }) => {
    const g = kind === "bigGoal" ? GOAL_DIMS.bigGoal : kind === "goal" ? GOAL_DIMS.goal : null;
    if (!g) return false;
    const dx = p.x - at.x, dy = p.y - at.y;
    return Math.abs(dx) <= g.w / 2 - 0.2 && dy <= -0.3 && dy >= -g.d;
  });
}

/** The board as played/exported: skipped stages removed (at least one stage always remains). */
export function playableDoc(doc: BoardDoc): BoardDoc {
  if (!doc.stages.some((s) => s.skip) || doc.stages.every((s) => s.skip)) return doc;
  const d: BoardDoc = structuredClone(doc);
  for (let i = d.stages.length - 1; i >= 0; i--) {
    if (!d.stages[i]!.skip) continue;
    markingsAfterDelete(d, i);
    d.stages.splice(i, 1);
  }
  return d;
}

/** Sprint intensity 0..1 from speed (m/s): long fast runs (>3 m per stage) read as a sprint. */
export function sprintLevel(speed: number): number {
  return Math.max(0, Math.min(1, (speed - 2.2) / 4));
}
/** Smooth SVG path through points (quadratic midpoint spline) for curved unit beams. */
export function smoothPath(pts: Pt[]): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) return `M${pts[0].x} ${pts[0].y} L${pts[1].x} ${pts[1].y}`;
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q${pts[i].x} ${pts[i].y} ${i === pts.length - 2 ? pts[i + 1].x : mx} ${i === pts.length - 2 ? pts[i + 1].y : my}`;
  }
  return d;
}


/** Highlightable pitch markings, as SVG path data in pitch metres. */
export const PITCH_LINES: { id: string; label: string; d: string }[] = [
  { id: "halfway", label: "Halfway line", d: `M${PITCH_W / 2} 0 L${PITCH_W / 2} ${PITCH_H}` },
  { id: "circle", label: "Centre circle", d: `M${PITCH_W / 2 - 9.15} 34 a9.15 9.15 0 1 0 18.3 0 a9.15 9.15 0 1 0 -18.3 0` },
  { id: "box-l", label: "Penalty box (left)", d: "M0 13.84 L16.5 13.84 L16.5 54.16 L0 54.16" },
  { id: "box-r", label: "Penalty box (right)", d: `M${PITCH_W} 13.84 L${PITCH_W - 16.5} 13.84 L${PITCH_W - 16.5} 54.16 L${PITCH_W} 54.16` },
  { id: "six-l", label: "Six-yard box (left)", d: "M0 24.84 L5.5 24.84 L5.5 43.16 L0 43.16" },
  { id: "six-r", label: "Six-yard box (right)", d: `M${PITCH_W} 24.84 L${PITCH_W - 5.5} 24.84 L${PITCH_W - 5.5} 43.16 L${PITCH_W} 43.16` },
  { id: "hs-top", label: "Half-space (top)", d: `M0 13.84 L${PITCH_W} 13.84 M0 24.84 L${PITCH_W} 24.84` },
  { id: "hs-bot", label: "Half-space (bottom)", d: `M0 43.16 L${PITCH_W} 43.16 M0 54.16 L${PITCH_W} 54.16` },
  { id: "touch", label: "Touchlines", d: `M0 0 L${PITCH_W} 0 M0 ${PITCH_H} L${PITCH_W} ${PITCH_H}` },
];

export function toggleGlowLine(doc: BoardDoc, stage: number, id: string): BoardDoc {
  const st = doc.stages[stage];
  if (!st) return doc;
  const cur = st.glowLines ?? [];
  st.glowLines = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  return doc;
}

const GUIDE_X = [0, 5.5, 11, 16.5, PITCH_W / 2, PITCH_W - 16.5, PITCH_W - 11, PITCH_W - 5.5, PITCH_W];
const GUIDE_Y = [0, 13.84, 24.84, PITCH_H / 2, 43.16, 54.16, PITCH_H];

/** Smart guides: snap a dragged point onto other items' x/y or key pitch lines within `tol` metres. */
export function snapToGuides(p: Pt, others: Pt[], tol = 0.7): { p: Pt; gx?: number; gy?: number } {
  const best = (v: number, cands: number[]) => {
    let hit: number | undefined, dist = tol;
    for (const c of cands) { const d = Math.abs(c - v); if (d <= dist) { dist = d; hit = c; } }
    return hit;
  };
  const gx = best(p.x, [...others.map((o) => o.x), ...GUIDE_X]);
  const gy = best(p.y, [...others.map((o) => o.y), ...GUIDE_Y]);
  return { p: { x: gx ?? p.x, y: gy ?? p.y }, gx, gy };
}


/**
 * Offside line for one attack direction: the second-last defender, never behind the ball
 * and never inside the attackers' own half. Returns the line x and attackers beyond it.
 */
export function offsideState(items: BoardItem[], posOf: (id: string) => Pt | null, side: "right" | "left"): { x: number; offside: string[] } | null {
  const players = items.filter((it) => it.kind === "player");
  const isDef = (t?: Team) => (side === "right" ? t === "away" : t !== "away");
  const isAtt = (t?: Team) => (side === "right" ? t === "home" : t === "away");
  const dir = side === "right" ? 1 : -1;
  const depth = players.filter((it) => isDef(it.team)).map((it) => posOf(it.id)).filter((p): p is Pt => !!p).map((p) => p.x * dir).sort((a, b) => b - a);
  if (!depth.length) return null;
  const ball = items.find((it) => it.kind === "ball");
  const bp = ball ? posOf(ball.id) : null;
  const line = Math.max(depth[1] ?? depth[0]!, bp ? bp.x * dir : -Infinity, (PITCH_W / 2) * dir);
  const offside = players.filter((it) => isAtt(it.team)).filter((it) => { const p = posOf(it.id); return !!p && p.x * dir > line + 0.05; }).map((it) => it.id);
  return { x: line * dir, offside };
}


export function setShadow(doc: BoardDoc, stage: number, id: string, on: boolean): BoardDoc {
  const s = doc.stages[stage];
  if (!s) return doc;
  const cur = s.shadows ?? [];
  s.shadows = on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id);
  return doc;
}

/**
 * Cover shadow: cone behind a player, pointing away from the ball. Narrower when the
 * player is far from the ball (the blocked angle shrinks with distance). Null when touching the ball.
 */
export function coverShadow(ball: Pt, p: Pt, len = 18, block = 1.6): { apex: Pt; left: Pt; right: Pt; tip: Pt; half: number } | null {
  const dx = p.x - ball.x, dy = p.y - ball.y, d = Math.hypot(dx, dy);
  if (d < 1.2) return null;
  const ux = dx / d, uy = dy / d;
  const half = Math.min(0.6, Math.max(0.17, Math.atan(block / d)));
  const rot = (a: number) => ({ x: p.x + (ux * Math.cos(a) - uy * Math.sin(a)) * len, y: p.y + (ux * Math.sin(a) + uy * Math.cos(a)) * len });
  return { apex: p, left: rot(-half), right: rot(half), tip: { x: p.x + ux * len, y: p.y + uy * len }, half };
}


export function setScan(doc: BoardDoc, stage: number, id: string, angle: number | null): BoardDoc {
  const s = doc.stages[stage];
  if (!s) return doc;
  const next = { ...(s.scans ?? {}) };
  if (angle === null) delete next[id];
  else next[id] = ((Math.round(angle) % 360) + 360) % 360;
  s.scans = Object.keys(next).length ? next : undefined;
  return doc;
}

export function setWave(doc: BoardDoc, stage: number, id: string, on: boolean): BoardDoc {
  const s = doc.stages[stage];
  if (!s) return doc;
  const cur = s.waves ?? [];
  s.waves = on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id);
  return doc;
}

/** Degrees from a player towards a point (0 = x+, clockwise in pitch coordinates). */
export function angleTo(from: Pt, to: Pt): number {
  return ((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI + 360) % 360;
}

/** Scan-cone wedge path: field of vision of `fov` degrees, `len` metres deep. */
export function scanConePath(p: Pt, angleDeg: number, fov = 70, len = 14): string {
  const a = (angleDeg * Math.PI) / 180, h = (fov * Math.PI) / 360;
  const l = { x: p.x + Math.cos(a - h) * len, y: p.y + Math.sin(a - h) * len };
  const r = { x: p.x + Math.cos(a + h) * len, y: p.y + Math.sin(a + h) * len };
  return `M${p.x} ${p.y} L${l.x} ${l.y} A${len} ${len} 0 0 1 ${r.x} ${r.y} Z`;
}
