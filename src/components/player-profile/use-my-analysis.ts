// My Stats — one shared query for the player's own analysis payload.
//
// Every tab on My Stats reads the SAME payload from the SAME server function,
// so the numbers in the grouped tables, the radar and the maps can never
// disagree with each other.

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getMyAnalysis } from "@/lib/my-analysis.functions";
import {
  createPlayerAnalysisEngine,
  templateForPosition,
  type PlayerAnalysis,
  type PlayerAnalysisEngine,
  type PositionTemplate,
  type RadarScore,
} from "@/lib/player-analysis";

export interface MyAnalysisState {
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
  player: PlayerAnalysis | null;
  template: PositionTemplate | null;
  scores: RadarScore[];
  engine: PlayerAnalysisEngine | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dataset: any;
}

export function useMyAnalysis(): MyAnalysisState {
  const fetchMine = useServerFn(getMyAnalysis);
  const q = useQuery({
    queryKey: ["my-analysis"] as const,
    queryFn: () => fetchMine(),
    // Server payload is revision-checked; a 5-minute stale window only avoids
    // re-downloading on every mount, it cannot serve stale numbers.
    staleTime: 5 * 60_000,
  });

  const engine = useMemo(
    () => (q.data ? createPlayerAnalysisEngine(q.data.dataset, {}) : null),
    [q.data],
  );
  const player = useMemo(
    () => (engine && q.data ? engine.analyse(q.data.playerId) : null),
    [engine, q.data],
  );
  const template = useMemo(
    () => (player ? templateForPosition(player.position) : null),
    [player],
  );

  return {
    isLoading: q.isPending,
    error: (q.error as Error) ?? null,
    refetch: () => void q.refetch(),
    player,
    template,
    scores: q.data?.scores ?? [],
    engine,
    dataset: q.data?.dataset ?? null,
  };
}
