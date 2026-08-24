// Phase 2 — loads the persisted event configuration and applies it to the
// single event registry used by the tagging engine. Any component that renders
// the palette/filters should mount this so configuration changes take effect
// without source-code changes.

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getMatchEventConfig } from "@/lib/matches/event-config.functions";
import { buildEventConfigPayload, type MatchEventConfig } from "@/lib/matches/event-config.shared";
import { applyEventConfig } from "@/lib/matches/event-schema";
import { qk } from "@/lib/query-keys";

export function useMatchEventConfigQuery() {
  return useQuery<MatchEventConfig>({
    queryKey: qk.matches.eventConfig,
    queryFn: () => getMatchEventConfig(),
    staleTime: 5 * 60 * 1000,
  });
}

/** Applies the configuration to the registry and reports readiness. */
export function useMatchEventConfig() {
  const query = useMatchEventConfigQuery();

  // Applying during render (not in an effect) keeps the palette, hotkeys and
  // filters consistent with the registry on the very first render after load.
  const applied = useMemo(() => {
    if (!query.data) return false;
    applyEventConfig(buildEventConfigPayload(query.data));
    return true;
  }, [query.data]);

  return {
    config: query.data,
    ready: applied,
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
