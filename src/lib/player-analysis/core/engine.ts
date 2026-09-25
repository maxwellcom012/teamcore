// Player Analysis — engine.
//
// Pure: takes a persisted dataset + filters and produces PlayerAnalysis objects
// plus normalized radar scores. No I/O, no globals, no hardcoded statistics.

import {
  isFailureOutcome,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import { canonicalEventId } from "@/lib/matches/shot-resolution";
import { METRICS, getMetric } from "./metrics";
import { orientAnalysisEvents } from "./orient";
import { buildScales, comparableValue, scorePlayer } from "./normalize";
import type { MetricScale, RadarScore } from "./normalize";
import { buildTaxonomyReports, type FamilyReport } from "./taxonomy";
import { templateForPosition, type PositionTemplate } from "./templates";
import type {
  AnalysisEvent,
  AnalysisFilters,
  AnalysisMatch,
  AnalysisParticipation,
  MetricAttempts,
  MetricReliability,
  MetricValue,
  PlayerAnalysis,
  PlayerAnalysisDataset,
} from "./types";


const NON_OFFICIAL = new Set(["friendly", "training_match"]);

function matchPasses(m: AnalysisMatch, f: AnalysisFilters): boolean {
  if (f.match_ids && f.match_ids.length > 0 && !f.match_ids.includes(m.id)) return false;
  if (f.season_id && m.season_id !== f.season_id) return false;
  if (f.competition_type && m.competition_type !== f.competition_type) return false;
  if (f.official_only && NON_OFFICIAL.has(m.competition_type)) return false;
  if (f.venue_type && m.venue_type !== f.venue_type) return false;
  if (f.date_from && m.kickoff_at < f.date_from) return false;
  if (f.date_to && m.kickoff_at > `${f.date_to}T23:59:59.999Z`) return false;
  return true;
}

export interface AnalysisScope {
  matches: AnalysisMatch[];
  participations: AnalysisParticipation[];
  /** Oriented + filtered events (our team always attacks right). */
  events: AnalysisEvent[];
}

/** Apply filters once and orient coordinates once. */
export function buildScope(
  dataset: PlayerAnalysisDataset,
  filters: AnalysisFilters,
): AnalysisScope {
  const matches = dataset.matches.filter((m) => matchPasses(m, filters));
  const ids = new Set(matches.map((m) => m.id));
  const participations = dataset.participations.filter((p) => ids.has(p.match_id));

  let events = dataset.events.filter((e) => ids.has(e.match_id));
  events = orientAnalysisEvents(events, matches);
  if (filters.half && filters.half !== "all") {
    events = events.filter((e) => e.period === filters.half);
  }
  return { matches, participations, events };
}

function computeMetrics(
  playerId: string,
  events: AnalysisEvent[],
  participations: AnalysisParticipation[],
  minutes: number,
  taxonomy: Record<string, FamilyReport>,
): Record<string, MetricValue> {
  const ctx = { playerId, events, participations, minutes };
  const out: Record<string, MetricValue> = {};
  for (const def of METRICS) {
    const raw = def.compute(ctx);
    const per90 =
      def.kind === "count" && raw != null && minutes > 0 ? (raw * 90) / minutes : null;

    let attempts: MetricAttempts | undefined;
    let reliability: MetricReliability | undefined;
    let lowSample: boolean | undefined;

    if (def.ratio) {
      // Attempt bookkeeping is per player…
      const list = dedupeByAction(events.filter(def.ratio.attempt));
      let successful = 0;
      let unsuccessful = 0;
      let untagged = 0;
      for (const e of list) {
        if (def.ratio.mode === "share") {
          if (def.ratio.numerator?.(e)) successful++;
        } else if (isSuccessOutcome(e)) successful++;
        else if (isFailureOutcome(e)) unsuccessful++;
        else untagged++;
      }
      const decided =
        def.ratio.mode === "share" ? list.length : successful + unsuccessful;
      attempts = { attempts: list.length, successful, unsuccessful, decided, untagged };

      // …but reliability is decided by the DATASET taxonomy, never by this
      // player's own results. A player with zero unsuccessful attempts stays
      // reliable as long as the event family records failures at all.
      const family = taxonomy[def.ratio.family];
      reliability =
        list.length === 0 ? "unavailable" : (family?.reliability ?? "reliable");
      if (reliability === "unavailable") reliability = "unavailable";
      else if (family?.reliability === "unreliable") reliability = "unreliable";
      else reliability = "reliable";

      lowSample = list.length > 0 && list.length < (def.minSample ?? 0);
    }

    out[def.id] = {
      id: def.id,
      label: def.label,
      section: def.section,
      kind: def.kind,
      unit: def.unit,
      raw,
      per90,
      attempts,
      reliability,
      lowSample,
    };
  }
  return out;
}

/** De-duplicate rows that describe the same canonical action. */
function dedupeByAction(list: AnalysisEvent[]): AnalysisEvent[] {
  const byId = new Map<string, AnalysisEvent>();
  for (const e of list) {
    const key = canonicalEventId(e);
    const kept = byId.get(key);
    const decided = (x: AnalysisEvent) => isSuccessOutcome(x) || isFailureOutcome(x);
    if (!kept || (!decided(kept) && decided(e))) byId.set(key, e);
  }
  return [...byId.values()];
}


export interface PlayerAnalysisEngine {
  scope: AnalysisScope;
  /** Dataset-wide outcome-tagging completeness, keyed by event family. */
  taxonomy: Record<string, FamilyReport>;
  /** Analysis for one player. */

  analyse(playerId: string): PlayerAnalysis | null;
  /** Analysis for every player with a participation row in scope. */
  analyseAll(): PlayerAnalysis[];
  /** Radar scores for a set of players against a shared template. */
  radar(
    players: PlayerAnalysis[],
    template: PositionTemplate,
  ): { scales: Record<string, MetricScale>; series: Array<{ player: PlayerAnalysis; scores: RadarScore[] }> };
}

export function createPlayerAnalysisEngine(
  dataset: PlayerAnalysisDataset,
  filters: AnalysisFilters = {},
): PlayerAnalysisEngine {
  const scope = buildScope(dataset, filters);
  const directory = new Map(dataset.players.map((p) => [p.id, p]));

  const partsByPlayer = new Map<string, AnalysisParticipation[]>();
  for (const p of scope.participations) {
    const list = partsByPlayer.get(p.player_id);
    if (list) list.push(p);
    else partsByPlayer.set(p.player_id, [p]);
  }

  const eventsByPlayer = new Map<string, AnalysisEvent[]>();
  const ownPlayerEvents: AnalysisEvent[] = [];
  for (const e of scope.events) {
    if (!e.player_id) continue;
    if (e.side === "opponent") continue; // we only analyse our own team
    ownPlayerEvents.push(e);
    const list = eventsByPlayer.get(e.player_id);
    if (list) list.push(e);
    else eventsByPlayer.set(e.player_id, [e]);
  }

  // Outcome-tagging completeness, judged once over the whole filtered dataset.
  const taxonomy = buildTaxonomyReports(ownPlayerEvents);



  function analyse(playerId: string): PlayerAnalysis | null {
    const parts = partsByPlayer.get(playerId) ?? [];
    const info = directory.get(playerId);
    const evs = eventsByPlayer.get(playerId) ?? [];
    if (!info && parts.length === 0) return null;
    if (parts.length === 0 && evs.length === 0) return null;

    const minutes = parts.reduce((s, p) => s + (p.minutes_played || 0), 0);
    const events = evs;
    const position =
      info?.primary_position ?? parts.find((p) => p.position)?.position ?? null;

    return {
      playerId,
      name: info?.display_name ?? "Unknown player",
      position,
      jerseyNumber: info?.jersey_number ?? null,
      templateId: templateForPosition(position).id,
      secondaryPosition: info?.secondary_position ?? null,
      secondaryTemplateId: info?.secondary_position ? templateForPosition(info.secondary_position).id : null,
      matches: parts.length > 0 ? parts.length : new Set(evs.map((e) => e.match_id)).size,
      starts: parts.filter((p) => p.is_starter).length,
      minutes,
      minutesPerMatch: parts.length === 0 || minutes === 0 ? null : minutes / parts.length,
      metrics: computeMetrics(playerId, events, parts, minutes, taxonomy),
      events,
    };
  }

  function analyseAll(): PlayerAnalysis[] {
    const out: PlayerAnalysis[] = [];
    // Union of players with participation rows and players who only have
    // tagged events — a match tagged without a participation/squad sheet must
    // still surface its players instead of emptying the whole page.
    const ids = new Set<string>([...partsByPlayer.keys(), ...eventsByPlayer.keys()]);
    for (const pid of ids) {
      const a = analyse(pid);
      if (a) out.push(a);
    }
    return out.sort((a, b) => b.minutes - a.minutes);
  }

  return {
    scope,
    taxonomy,
    analyse,
    analyseAll,

    radar(players, template) {
      const all = analyseAll();
      // Cohort = squad players sharing the template, so scores are benchmarked
      // against comparable roles rather than against the whole squad.
      const cohort = all.filter((p) => p.templateId === template.id);
      const pool = cohort.length >= 3 ? cohort : all;
      const scales = buildScales(template.radar, pool);
      return {
        scales,
        series: players.map((p) => ({ player: p, scores: scorePlayer(p, template.radar, scales) })),
      };
    },
  };
}

export { comparableValue, getMetric };
export type { MetricScale, RadarScore };
