// Phase 15E — Radar Data Engine
//
// Pure projection layer. Given a PlayerComparisonResult produced by the
// Player Comparison Engine, this module emits a flat RadarDataset:
//
//   [{ id, label, playerA, playerB }, ...]
//
// It intentionally performs NO math, NO normalization, NO scaling, NO AI,
// and NO rendering. Missing values on either side are reported as `null`;
// the engine never fabricates values.

import type {
  RadarDataset,
  RadarDatum,
  RadarEngineInput,
} from "./radar-types";

export function buildRadarDataset(input: RadarEngineInput): RadarDataset {
  const { comparison, statisticIds } = input;
  const ids = statisticIds ?? comparison.statisticIds;

  const out: RadarDatum[] = [];
  for (const id of ids) {
    const row = comparison.rows[id];
    if (!row) continue;
    out.push({
      id: row.id,
      label: row.label,
      playerA: row.a ? row.a.raw : null,
      playerB: row.b ? row.b.raw : null,
    });
  }
  return out;
}
