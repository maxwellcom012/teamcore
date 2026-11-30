// Shared shape for the pitch/timeline selection contract. The overlay,
// timeline and workspace all read/write the same two ids: hovered and
// selected. Kept as a plain type so we don't force a Context provider — the
// workspace owns the state and prop-drills, which keeps memoization simple.

export interface OverlayEvent {
  id: string;
  event_type: string;
  outcome: string;
  minute: number;
  second: number;
  period?: string;
  /** "own" = our action, "opponent" = an opponent situation against us. */
  side?: string | null;
  player_id: string | null;
  related_player_id: string | null;
  possession_id: string | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  tags?: string[] | null;
  body_part?: string | null;
  set_piece?: string | null;
  /** Structured extras (e.g. conceded-goal analysis). See lib/matches/conceded-goal.ts. */
  metadata?: unknown;
  /** Absolute milliseconds from kickoff recorded by the tagging clock. */
  clock_ms?: number | null;
  /** Phase 3 video sync — the exact half/source used while tagging. */
  video_source_id?: string | null;
  /** Millisecond position inside that video where the action starts. */
  video_start_ms?: number | null;
  /** Millisecond position where it ends; equals start for instant events. */
  video_end_ms?: number | null;
}


export interface SelectionCtx {
  hoveredId: string | null;
  selectedId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null, opts?: { additive?: boolean }) => void;
}
