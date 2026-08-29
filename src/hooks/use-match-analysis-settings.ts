// Phase 2 — reads the Match & Analysis settings defaults. Always resolves to a
// full settings object so callers never need null checks.

import { useQuery } from "@tanstack/react-query";
import { getMatchAnalysisSettings } from "@/lib/matches/analysis-settings.functions";
import {
  DEFAULT_ANALYSIS_SETTINGS,
  type MatchAnalysisSettings,
} from "@/lib/matches/analysis-settings.shared";
import { qk } from "@/lib/query-keys";

export function useMatchAnalysisSettingsQuery() {
  return useQuery<MatchAnalysisSettings>({
    queryKey: qk.matches.analysisSettings,
    queryFn: () => getMatchAnalysisSettings(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useMatchAnalysisSettings(): MatchAnalysisSettings {
  const { data } = useMatchAnalysisSettingsQuery();
  return data ?? DEFAULT_ANALYSIS_SETTINGS;
}
