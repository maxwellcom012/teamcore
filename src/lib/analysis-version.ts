// Analysis versioning — lightweight, on purpose.
//
// Metrics in this app are recomputed from the stored events every time a screen
// is opened. That keeps history honest when a calculation is corrected, but it
// also means a number shown today can differ from the same number shown last
// month, with nothing on the screen explaining why.
//
// This module is the explanation. It carries ONE version number for the
// analysis layer plus the dated list of changes behind it. Every readiness /
// report surface stamps the version it was produced with, so a past result can
// always be traced to the rules that produced it. Tagged events themselves are
// never versioned here — `match_event_revisions` already records their history.
//
// Rules for changing this file:
//   * Any change that can move an existing number adds a new CHANGELOG entry at
//     the top and bumps ANALYSIS_VERSION.
//   * Pure UI work, new screens and new (previously absent) metrics do not.

export interface AnalysisVersionEntry {
  version: string;
  /** ISO date the change went live. */
  date: string;
  /** What changed, in analyst language. */
  summary: string;
  /** Which metric families can move because of it. */
  affects: string[];
}

export const ANALYSIS_CHANGELOG: AnalysisVersionEntry[] = [
  {
    version: "2026.09.2",
    date: "2026-09-15",
    summary:
      "Analysis Readiness added: completeness of tagging, coordinates, video, receivers and outcomes is now reported next to the metrics, and every metric carries a High/Medium/Low confidence rating. No calculation changed.",
    affects: ["readiness", "confidence"],
  },
  {
    version: "2026.09.1",
    date: "2026-09-10",
    summary:
      "Shooting attempts resolved once, centrally: a goal and its shot row are paired instead of counted twice, penalties count as goals and as on-target attempts, and every screen reads the same denominators.",
    affects: ["shots", "goals", "xg", "conversion"],
  },
  {
    version: "2026.08.1",
    date: "2026-08-20",
    summary:
      "Pass accuracy defined once: accuracy is successful ÷ decided attempts, and passes with no recorded result are excluded rather than counted as failures.",
    affects: ["passing", "progression", "sequences"],
  },
];

export const ANALYSIS_VERSION: string = ANALYSIS_CHANGELOG[0]!.version;

export function currentAnalysisVersion(): AnalysisVersionEntry {
  return ANALYSIS_CHANGELOG[0]!;
}

/** One line suitable for a report footer or a card caption. */
export function analysisVersionCaption(): string {
  const entry = currentAnalysisVersion();
  return `Analysis rules v${entry.version} · ${entry.date}`;
}

/** Metric families whose values may have moved since a given version. */
export function changesSince(version: string): AnalysisVersionEntry[] {
  const index = ANALYSIS_CHANGELOG.findIndex((e) => e.version === version);
  if (index < 0) return [...ANALYSIS_CHANGELOG];
  return ANALYSIS_CHANGELOG.slice(0, index);
}
