// Session-scoped object URLs for LOCAL video files, keyed `${matchId}:${period}`.
//
// A local file picked from the analyst's computer can only be played through an
// object URL, and that URL dies with the tab. The database row survives (so we
// know WHICH file a half expects), but the bytes must be re-attached after a
// reload. Keeping the registry in its own module lets both the Tagging
// Workspace video store (writer) and the Visualization clip player (reader)
// share exactly one map — no duplicated state, no second engine.

export interface SessionVideoEntry {
  url: string;
  fileName: string;
}

export const sessionVideoUrls = new Map<string, SessionVideoEntry>();

export const sessionUrlKey = (matchId: string, period: string) => `${matchId}:${period}`;

/** Object URL for a half's local file in THIS browser session, if attached. */
export function getSessionVideoUrl(matchId: string, period: string): string | null {
  return sessionVideoUrls.get(sessionUrlKey(matchId, period))?.url ?? null;
}

export function getSessionVideoFileName(matchId: string, period: string): string | null {
  return sessionVideoUrls.get(sessionUrlKey(matchId, period))?.fileName ?? null;
}
