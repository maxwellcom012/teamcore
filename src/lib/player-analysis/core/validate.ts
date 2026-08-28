// Player Analysis — dev-only invariant checks.
//
// These guards catch methodology regressions early. They never throw in
// production: they return findings so callers (or a test) can assert on them.

import { getMetric } from "./metrics";
import { TEMPLATES } from "./templates";
import type { PlayerAnalysis } from "./types";

export interface Finding {
  level: "error" | "warn";
  message: string;
}

/** Umbrella metrics that must never share a radar with their components. */
const UMBRELLA_COMPONENTS: Record<string, string[]> = {
  possession_won: ["tackles", "interceptions", "turnovers_won"],
};

/** Static template invariants: 8 positive axes, no umbrella/component overlap. */
export function validateTemplates(): Finding[] {
  const out: Finding[] = [];
  for (const t of TEMPLATES) {
    if (t.radar.length !== 8) {
      out.push({ level: "error", message: `${t.id}: radar has ${t.radar.length} axes, expected 8` });
    }
    if (new Set(t.radar).size !== t.radar.length) {
      out.push({ level: "error", message: `${t.id}: duplicate radar axis` });
    }
    for (const id of [...t.radar, ...t.key]) {
      if (!getMetric(id)) {
        out.push({ level: "error", message: `${t.id}: unknown metric "${id}"` });
      }
    }
    for (const id of t.radar) {
      if (getMetric(id)?.lowerIsBetter) {
        out.push({
          level: "error",
          message: `${t.id}: negative metric "${id}" is not allowed on a radar`,
        });
      }
    }
    for (const [umbrella, components] of Object.entries(UMBRELLA_COMPONENTS)) {
      if (!t.radar.includes(umbrella)) continue;
      const clash = components.filter((c) => t.radar.includes(c));
      if (clash.length > 0) {
        out.push({
          level: "error",
          message: `${t.id}: "${umbrella}" shares the radar with its components ${clash.join(", ")}`,
        });
      }
    }
  }
  return out;
}

/** Per-player data invariants under the active filters. */
export function validatePlayer(p: PlayerAnalysis): Finding[] {
  const out: Finding[] = [];
  const m = p.metrics;

  const total = m["total_passes"]?.raw ?? 0;
  const good = m["successful_passes"]?.raw ?? 0;
  const poor = m["unsuccessful_passes"]?.raw ?? 0;
  if (good + poor > total) {
    out.push({
      level: "error",
      message: `${p.name}: decided passes (${good + poor}) exceed pass attempts (${total})`,
    });
  }
  for (const subset of ["key_passes", "crosses", "long_balls", "through_balls"]) {
    const v = m[subset]?.raw ?? 0;
    if (v > total) {
      out.push({
        level: "error",
        message: `${p.name}: ${subset} (${v}) exceeds pass attempts (${total}) — subset broken`,
      });
    }
  }

  const onTarget = m["shots_on_target"]?.raw ?? 0;
  const shots = m["shots"]?.raw ?? 0;
  if (onTarget > shots) {
    out.push({
      level: "error",
      message: `${p.name}: shots on target (${onTarget}) exceed shot attempts (${shots})`,
    });
  }

  for (const v of Object.values(m)) {
    if (v.kind === "percent" && v.raw != null && (v.raw < 0 || v.raw > 100)) {
      out.push({ level: "error", message: `${p.name}: ${v.id} = ${v.raw}% is out of range` });
    }
    if (v.kind === "count" && p.minutes === 0 && v.per90 != null) {
      out.push({ level: "error", message: `${p.name}: ${v.id} has a per-90 with zero minutes` });
    }
  }
  return out;
}
