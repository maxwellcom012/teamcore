// Phase 14H — Radar Module (types)
//
// Pure visualization layer. This module owns NO calculations. Every value
// originates from the Player Statistics Engine or the Team Statistics
// Engine and is fed through a comparison result. The radar layer only:
//   • zips already-computed values into a display shape
//   • normalizes each axis to [0, 1] for visual layout
//
// Normalization is presentational only; raw values are preserved.

export type RadarValueMode = "raw" | "per";

/** Metadata describing one axis (statistic) on the radar. */
export interface RadarStat {
  id: string;
  label: string;
  /** Category string is engine-defined; the radar does not interpret it. */
  category: string;
  unit?: string;
}

/** Values for a single entity on a single axis. */
export interface RadarEntityValues {
  raw: number | null;
  per: number | null;
}

/** One player or team plotted on the radar. */
export interface RadarSeries {
  /** Stable entity id — drives colour selection. */
  id: string;
  label: string;
  /** Values keyed by statistic id. Missing ids render as gaps on the axis. */
  values: Record<string, RadarEntityValues>;
  /** Explicit colour, when the caller shares one palette across charts. */
  color?: string;
}

/** Fully-projected radar input, ready for the renderer. */
export interface RadarInput {
  stats: RadarStat[];
  series: RadarSeries[];
  /** Label for the per-normalized value mode ("Per 90" or "Per Match"). */
  perLabel: string;
}
