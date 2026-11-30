// Goal-frame (post-shot) view: one bubble per resolved shot attempt with a
// tagged "Where on goal" placement, sized by canonical xG. Placement precision
// is the tagged cell (3×3 frame + over/wide bands); the bubble's spot inside
// its cell is a stable spread derived from the event id so bubbles do not
// overlap — it is NOT a measured coordinate. Shared by the app and the PDF.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import {
  isGoalEvent,
  isShotAttempt,
  isShotBlocked,
  isShotOnTarget,
} from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import { calculateShotXG } from "@/lib/analytics/xg/model";
import { readGoalPlacement, type GoalPlacement } from "@/lib/matches/goal-placement";
import { hasSaveShotOrigin, isKeeperSave, facedSaveXG } from "./save-geometry";

export type GoalFrameOutcome = "goal" | "saved" | "blocked" | "off_target";

export interface GoalFrameShot {
  id: string;
  placement: GoalPlacement;
  outcome: GoalFrameOutcome;
  xg: number;
  bodyPart: string | null;
  minute: number;
  playerId: string | null;
  penalty: boolean;
  /** False when no shot origin exists (keeper saves) — xG then shows as n/a. */
  xgKnown?: boolean;
  /** Match the shot belongs to, when the source rows carry it (multi-match views). */
  matchId?: string | null;
  /** Minimal event copy so a view can open the canonical video clip. */
  clip?: Omit<OverlayEvent, "metadata">;
  /** Drawing position in the shared viewBox (see GOAL_FRAME_GEOMETRY). */
  cx: number;
  cy: number;
  r: number;
}

export interface GoalFrameData {
  shots: GoalFrameShot[];
  total: number;
  untagged: number;
  goals: number;
  onTarget: number;
  xg: number;
  byBodyPart: Record<string, number>;
}

/** viewBox 0 0 120 58; inner mouth x 20..100, y 14..50; ground at y 50. */
export const GOAL_FRAME_GEOMETRY = {
  width: 120,
  height: 58,
  mouth: { x: 20, y: 14, w: 80, h: 36 },
  post: 2.6,
  ground: 50,
} as const;

function hash01(s: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function cellBox(p: GoalPlacement): { x: number; y: number; w: number; h: number } {
  const { mouth } = GOAL_FRAME_GEOMETRY;
  const cw = mouth.w / 3;
  const ch = mouth.h / 3;
  switch (p) {
    case "over":
      return { x: mouth.x, y: 2, w: mouth.w, h: mouth.y - 2 - GOAL_FRAME_GEOMETRY.post - 1 };
    case "wide_left":
      return { x: 2, y: mouth.y, w: mouth.x - 2 - GOAL_FRAME_GEOMETRY.post - 1, h: mouth.h };
    case "wide_right":
      return { x: mouth.x + mouth.w + GOAL_FRAME_GEOMETRY.post + 1, y: mouth.y, w: 120 - 2 - (mouth.x + mouth.w + GOAL_FRAME_GEOMETRY.post + 1), h: mouth.h };
  }
  const [row, col] = p.split("_") as [string, string];
  const r = row === "top" ? 0 : row === "mid" ? 1 : 2;
  const c = col === "left" ? 0 : col === "center" ? 1 : 2;
  return { x: mouth.x + c * cw, y: mouth.y + r * ch, w: cw, h: ch };
}

export const xgRadius = (xg: number) => 1.1 + Math.sqrt(Math.max(0, xg)) * 4.2;

function outcomeOf(e: OverlayEvent): GoalFrameOutcome {
  if (isGoalEvent(e)) return "goal";
  if (isShotBlocked(e)) return "blocked";
  if (isShotOnTarget(e)) return "saved";
  return "off_target";
}

export function buildGoalFrame(events: readonly OverlayEvent[]): GoalFrameData {
  return frameFrom(resolveShotAttempts(events.filter((e) => isShotAttempt(e))), outcomeOf, () => true);
}

/**
 * Shots our goalkeeper faced. Sources, each only when its placement is tagged:
 *  - opponent-side shot attempts (canonical outcome),
 *  - conceded goals (always "goal"; xG from the tagged shot origin),
 *  - our keeper's saves (always "saved"). A save's location is the keeper's,
 *    not the shooter's, unless explicitly certified by save_geometry. Penalty
 *    saves use the canonical penalty rule regardless of coordinate coverage.
 * Inputs are already oriented with our team attacking right. Faced shot
 * origins therefore target x=0 and must be rotated for the canonical xG model.
 * A save or conceded goal within 3 s of a tagged opponent shot is the same
 * situation and is skipped so nothing is counted twice.
 */
export function buildFacedGoalFrame(events: readonly OverlayEvent[]): GoalFrameData {
  const oppShots = resolveShotAttempts(events.filter((e) => e.side === "opponent" && isShotAttempt(e)));
  const near = (e: OverlayEvent) =>
    oppShots.some(
      (s) => (s.period ?? "") === (e.period ?? "") && Math.abs(s.minute * 60 + s.second - (e.minute * 60 + e.second)) <= 3,
    );
  const extras = events.filter(
    (e) =>
      ((e.event_type === "conceded_goal") || ((e.event_type === "save" || e.event_type === "penalty_save") && (e.side ?? "own") === "own")) && !near(e),
  );
  return frameFrom(
    [...oppShots, ...extras],
    (e) => (e.event_type === "conceded_goal" ? "goal" : e.event_type === "save" || e.event_type === "penalty_save" ? "saved" : outcomeOf(e)),
    (e) => e.event_type === "penalty_save" || e.event_type !== "save" || hasSaveShotOrigin(e.metadata),
    "left",
  );
}

function frameFrom(
  attempts: readonly OverlayEvent[],
  classify: (e: OverlayEvent) => GoalFrameOutcome,
  hasShotOrigin: (e: OverlayEvent) => boolean,
  targetGoal: "left" | "right" = "right",
): GoalFrameData {
  const shots: GoalFrameShot[] = [];
  const byBodyPart: Record<string, number> = {};
  let untagged = 0;
  for (const e of attempts) {
    const placement = readGoalPlacement(e.metadata);
    if (!placement) {
      untagged++;
      continue;
    }
    const computedXg = targetGoal === "left" && isKeeperSave(e.event_type)
      ? facedSaveXG({ ...e, x_start: e.x_start ?? null, y_start: e.y_start ?? null })
      : hasShotOrigin(e)
      ? calculateShotXG({
          ...e,
          event_type: e.event_type === "penalty_save" ? "penalty" : e.event_type,
          x_start: e.x_start == null ? null : targetGoal === "left" ? 100 - e.x_start : e.x_start,
          y_start: e.y_start == null ? null : targetGoal === "left" ? 100 - e.y_start : e.y_start,
        }).xg
      : null;
    const xgKnown = computedXg !== null;
    const xg = computedXg ?? 0;
    const meta = (e.metadata ?? {}) as { body_part?: unknown };
    const bodyPart =
      typeof (e as { body_part?: unknown }).body_part === "string"
        ? ((e as { body_part?: string }).body_part as string)
        : typeof meta.body_part === "string"
          ? meta.body_part
          : null;
    const box = cellBox(placement);
    const r = xgRadius(xg);
    const padX = Math.min(r, box.w / 2);
    const padY = Math.min(r, box.h / 2);
    shots.push({
      id: e.id,
      placement,
      outcome: classify(e),
      xg,
      xgKnown,
      bodyPart,
      minute: e.minute,
      playerId: e.player_id,
      penalty: e.event_type === "penalty" || e.event_type === "penalty_save",
      matchId: (e as { match_id?: string | null }).match_id ?? null,
      clip: {
        id: e.id, event_type: e.event_type, outcome: e.outcome, minute: e.minute, second: e.second,
        period: e.period, side: e.side ?? null, player_id: e.player_id, related_player_id: e.related_player_id ?? null,
        possession_id: e.possession_id ?? null, clock_ms: e.clock_ms ?? null,
        video_source_id: e.video_source_id ?? null, video_start_ms: e.video_start_ms ?? null, video_end_ms: e.video_end_ms ?? null,
      },
      cx: box.x + padX + hash01(e.id, 1) * Math.max(0, box.w - 2 * padX),
      cy: box.y + padY + hash01(e.id, 2) * Math.max(0, box.h - 2 * padY),
      r,
    });
    const key = bodyPart ?? "unknown";
    byBodyPart[key] = (byBodyPart[key] ?? 0) + 1;
  }
  // Larger bubbles first so smaller ones stay visible on top.
  shots.sort((a, b) => b.r - a.r);
  return {
    shots,
    total: attempts.length,
    untagged,
    goals: shots.filter((s) => s.outcome === "goal").length,
    onTarget: shots.filter((s) => s.outcome === "goal" || s.outcome === "saved").length,
    xg: shots.reduce((t, s) => t + s.xg, 0),
    byBodyPart,
  };
}

export const BODY_PART_LABEL: Record<string, string> = {
  right_foot: "Right foot",
  left_foot: "Left foot",
  head: "Head",
  other: "Other",
  unknown: "Not tagged",
};

export interface GoalFrameSvgColors {
  frame: string;
  net: string;
  ground: string;
  goal: string;
  saved: string;
  blocked: string;
  off: string;
  text: string;
}

/** Static SVG string (used by the PDF). Same geometry as the app view. */
export function goalFrameSvg(data: GoalFrameData, c: GoalFrameSvgColors): string {
  const { mouth, post, ground, width, height } = GOAL_FRAME_GEOMETRY;
  const net: string[] = [];
  for (let x = mouth.x + 4; x < mouth.x + mouth.w; x += 4)
    net.push(`<line x1="${x}" y1="${mouth.y}" x2="${x}" y2="${ground}" stroke="${c.net}" stroke-width="0.15"/>`);
  for (let y = mouth.y + 4; y < ground; y += 4)
    net.push(`<line x1="${mouth.x}" y1="${y}" x2="${mouth.x + mouth.w}" y2="${y}" stroke="${c.net}" stroke-width="0.15"/>`);
  const thirds = [1, 2]
    .map(
      (i) =>
        `<line x1="${mouth.x + (mouth.w / 3) * i}" y1="${mouth.y}" x2="${mouth.x + (mouth.w / 3) * i}" y2="${ground}" stroke="${c.net}" stroke-width="0.3" stroke-dasharray="1 1"/>` +
        `<line x1="${mouth.x}" y1="${mouth.y + (mouth.h / 3) * i}" x2="${mouth.x + mouth.w}" y2="${mouth.y + (mouth.h / 3) * i}" stroke="${c.net}" stroke-width="0.3" stroke-dasharray="1 1"/>`,
    )
    .join("");
  const bubbles = data.shots
    .map((s) => {
      const col = s.outcome === "goal" ? c.goal : s.outcome === "saved" ? c.saved : s.outcome === "blocked" ? c.blocked : c.off;
      return s.outcome === "goal"
        ? `<circle cx="${s.cx.toFixed(2)}" cy="${s.cy.toFixed(2)}" r="${s.r.toFixed(2)}" fill="${col}" fill-opacity="0.85" stroke="${col}" stroke-width="0.3"/>`
        : `<circle cx="${s.cx.toFixed(2)}" cy="${s.cy.toFixed(2)}" r="${s.r.toFixed(2)}" fill="none" stroke="${col}" stroke-width="0.45"${s.outcome === "off_target" ? ' stroke-dasharray="0.9 0.6"' : ""}/>`;
    })
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">` +
    net.join("") +
    thirds +
    `<rect x="${mouth.x - post}" y="${mouth.y - post}" width="${mouth.w + 2 * post}" height="${post}" fill="${c.frame}"/>` +
    `<rect x="${mouth.x - post}" y="${mouth.y - post}" width="${post}" height="${ground - mouth.y + post}" fill="${c.frame}"/>` +
    `<rect x="${mouth.x + mouth.w}" y="${mouth.y - post}" width="${post}" height="${ground - mouth.y + post}" fill="${c.frame}"/>` +
    `<rect x="0" y="${ground}" width="${width}" height="0.8" fill="${c.ground}"/>` +
    bubbles +
    `</svg>`
  );
}
