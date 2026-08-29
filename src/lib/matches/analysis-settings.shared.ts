// Phase 2 — Match & Analysis settings (shared, isomorphic).
// A thin configuration layer over the existing Matches / Tagging / Visualization
// code. Nothing here changes stored event data; it only carries defaults.

export interface WorkspaceSettings {
  /** Palette/player rail default view. */
  playerView: "formation" | "list";
  /** Show the keyboard shortcut hint on palette buttons. */
  showHotkeys: boolean;
  /** Auto-start the next event with the same verb after saving. */
  repeatLastEvent: boolean;
  /** Require a possession sequence to be open before tagging. */
  requireOpenPossession: boolean;
}

export interface VisualizationSettings {
  /** Map opened first in the Visualization Center. */
  defaultMapId: string;
  /** Heatmap layer on by default. */
  heatmapsOn: boolean;
  /** Show player jersey numbers on maps by default. */
  showPlayerNumbers: boolean;
}

export interface AnalysisPreferences {
  /** Default period filter in analysis screens. */
  defaultPeriod: "all" | "first_half" | "second_half";
  /** Show per-90 values by default in analysis tables. */
  per90ByDefault: boolean;
}

export interface MatchAnalysisSettings {
  workspace: WorkspaceSettings;
  visualization: VisualizationSettings;
  preferences: AnalysisPreferences;
}

export const DEFAULT_ANALYSIS_SETTINGS: MatchAnalysisSettings = {
  workspace: {
    playerView: "formation",
    showHotkeys: true,
    repeatLastEvent: false,
    requireOpenPossession: false,
  },
  visualization: {
    defaultMapId: "pass-map",
    heatmapsOn: false,
    showPlayerNumbers: true,
  },
  preferences: {
    defaultPeriod: "all",
    per90ByDefault: false,
  },
};

type Unknown = Record<string, unknown> | null | undefined;

/** Merge persisted jsonb over the defaults, ignoring unknown/invalid keys. */
export function mergeAnalysisSettings(row: {
  workspace?: Unknown;
  visualization?: Unknown;
  preferences?: Unknown;
}): MatchAnalysisSettings {
  const pick = <T extends object>(base: T, raw: Unknown): T => {
    if (!raw || typeof raw !== "object") return { ...base };
    const out = { ...base } as Record<string, unknown>;
    for (const key of Object.keys(base)) {
      const v = (raw as Record<string, unknown>)[key];
      if (v !== undefined && v !== null && typeof v === typeof (base as Record<string, unknown>)[key])
        out[key] = v;
    }
    return out as T;
  };
  return {
    workspace: pick(DEFAULT_ANALYSIS_SETTINGS.workspace, row.workspace),
    visualization: pick(DEFAULT_ANALYSIS_SETTINGS.visualization, row.visualization),
    preferences: pick(DEFAULT_ANALYSIS_SETTINGS.preferences, row.preferences),
  };
}
