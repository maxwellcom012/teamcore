// Presentation helper: turn the match rows already loaded by the Team
// Statistics engine into readable identities for per-match tables, so no
// table has to fall back to "Match 1 / Match 2".
//
// Nothing is invented: the opponent name, kickoff date and score come from the
// match row as tagged. Missing values are reported as missing.

export interface MatchLabel {
  name: string;
  date: string;
  score: string | null;
}

interface MatchLike {
  id: string;
  kickoff_at?: string | null;
  opponent_name?: string | null;
  score_own?: number | null;
  score_opponent?: number | null;
}

export function buildMatchLabels(matches: readonly MatchLike[]): Map<string, MatchLabel> {
  const map = new Map<string, MatchLabel>();
  for (const m of matches) {
    let date = "";
    if (m.kickoff_at) {
      const d = new Date(m.kickoff_at);
      if (!Number.isNaN(d.getTime())) {
        date = d.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
      }
    }
    const opponent = m.opponent_name?.trim();
    map.set(m.id, {
      name: opponent ? `vs ${opponent}` : "Opponent not recorded",
      date,
      score:
        m.score_own != null && m.score_opponent != null
          ? `${m.score_own}\u2013${m.score_opponent}`
          : null,
    });
  }
  return map;
}
