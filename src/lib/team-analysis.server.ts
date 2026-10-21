import { fetchAllRows, fetchRowsByMatch } from "./supabase-paging";
import { matchPassesFilters } from "./team-statistics/core/statistic-context";
import type { TeamStatisticFilters, TeamStatisticMatchRow, TeamStatisticParticipationRow, TeamStatisticEventRow } from "./team-statistics";
import type { TeamSequenceEventRow, TeamSequenceMatchRow } from "./team-sequences.functions";
import { getMatchEventsFromSnapshots } from "./match-event-snapshots.server";
import { computeTeamAnalysis } from "./team-analysis-compute";
import { analysisCacheKey } from "./team-analysis-contract";
import { cachedTeamAnalysis } from "./team-analysis-cache.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { selectScopedMatchIds } from "./team-sequence-analysis";
import { toSequenceScope } from "./team-filters";
import type { SequenceFilter } from "./sequences";
import { buildTeamMatchRollup, mergeTeamMatchRollups } from "./team-statistics/core/statistic-rollup";
import type { TeamAnalysisSection } from "./team-analysis-contract";

const columns = "id,kickoff_at,season_id,competition_type,competition_name,opponent_name,venue_type,duration_minutes,score_own,score_opponent,status,abandoned,attack_direction";
export async function readTeamAnalysisMatches(db: SupabaseClient<Database>) {
  return fetchAllRows<TeamStatisticMatchRow>((from, to) => db.from("matches").select(columns).is("deleted_at", null).order("id").range(from, to), 1000, 1);
}

export async function readTeamAnalysis(db: SupabaseClient<Database>, filters: TeamStatisticFilters, sequenceFilter?: SequenceFilter, section?: TeamAnalysisSection) {
  // RLS still scopes match visibility, BEFORE any shared privileged cache read.
  const all = await readTeamAnalysisMatches(db);
  const selected = all.filter(m => matchPassesFilters(m, filters));
  const sequenceIds = new Set(selectScopedMatchIds(all, toSequenceScope(filters)));
  const matches = all.filter(m => selected.some(s => s.id === m.id) || sequenceIds.has(m.id));
  const ids = matches.map(m => m.id);
  const readInput = async (id: string) => {
    const events = await getMatchEventsFromSnapshots<TeamStatisticEventRow & TeamSequenceEventRow>([id], ["id","match_id","player_id","related_player_id","parent_event_id","possession_id","sequence_index","event_type","outcome","side","tags","period","minute","second","x_start","y_start","x_end","y_end","body_part","set_piece","metadata","video_source_id","video_start_ms","video_end_ms"]);
    const participations = await fetchRowsByMatch<TeamStatisticParticipationRow & { id: string }>([id], (matchId, after, limit) => {
      let q = db.from("match_participations").select("id,match_id,player_id,minutes_played").eq("match_id", matchId).is("deleted_at", null);
      if (after) q = q.gt("id", after);
      return q.order("id").limit(limit);
    }, 1000, 1);
    return { events, participations };
  };
  // Statistics reads scale with matches, not event volume. Cold rebuilding is
  // restricted to the invalidated match; ratios merge sufficient statistics.
  if (section === "statistics") {
    const rows = [];
    for (const match of selected) {
      rows.push(await cachedTeamAnalysis(analysisCacheKey("statistics-rollup", [match.id], match), [match.id], async () => {
        const fresh = (await readTeamAnalysisMatches(db)).find(m => m.id === match.id);
        if (!fresh) throw new Error("Match is no longer available");
        return buildTeamMatchRollup({ matches: [fresh], ...await readInput(match.id) });
      }));
    }
    return { matches: selected, statistics: mergeTeamMatchRollups(rows) };
  }
  // Include authorized roster scope in the cache key: shared cache data must
  // never widen a caller's RLS-visible player directory.
  const players = await fetchAllRows<{ id: string; full_name: string; primary_position: string | null; jersey_number: number | null }>((from, to) => db.from("players").select("id,full_name,primary_position,jersey_number").is("deleted_at", null).order("id").range(from, to), 1000, 1);
  const scopeKey = { filters, sequenceFilter, matches, roster: players };
  return cachedTeamAnalysis(analysisCacheKey("bundle", ids, scopeKey), ids, async () => {
    const partitions = [];
    // Bounded sequential matches: never materialize the complete event history
    // until a genuinely new cross-match filter needs canonical recomputation.
    for (const match of matches) {
      // Reuse the existing snapshot input store; never duplicate event arrays
      // in the analytics summary cache.
      const one = await readInput(match.id);
      const sequenceMatch = match as unknown as TeamSequenceMatchRow;
      // The per-match computed summary is durable and independently invalidated.
      const summary = await cachedTeamAnalysis(analysisCacheKey("match-summary", [match.id], { match, roster: players }), [match.id], async () => {
        // Read inside the claimed lease. Inputs captured before claiming could
        // otherwise be committed against a newer revision.
        const current = await readInput(match.id);
        return computeTeamAnalysis({ matches: [match], ...current }, { matches: [sequenceMatch], events: current.events }, { include_in_progress: true, include_unplayed: true }, players);
      });
      partitions.push({ match, sequenceMatch, ...one, summary });
    }
    // A single-match scope already has exactly the canonical result cached.
    if (partitions.length === 1 && selected.length === 1 && sequenceIds.size === 1 && !sequenceFilter) return partitions[0].summary;
    const bundle = computeTeamAnalysis({ matches, events: partitions.flatMap(p => p.events), participations: partitions.flatMap(p => p.participations) }, { matches: matches as unknown as TeamSequenceMatchRow[], events: partitions.flatMap(p => p.events) }, filters, players, sequenceFilter);
    return bundle;
  });
}