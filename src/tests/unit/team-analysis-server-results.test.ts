import { describe, expect, it } from "vitest";
import { computeTeamAnalysis } from "@/lib/team-analysis-compute";
import { analysisCacheKey, teamAnalysisRequest } from "@/lib/team-analysis-contract";
import { createTeamStatisticsEngine, type TeamStatisticsDataset } from "@/lib/team-statistics";
import { analyseTeamPassing } from "@/lib/team-passing";
import type { TeamSequenceDataset } from "@/lib/team-sequences.functions";
import { buildTeamMatchRollup, mergeTeamMatchRollups } from "@/lib/team-statistics/core/statistic-rollup";

const dataset: TeamStatisticsDataset = {
  matches: ["m1", "m2"].map((id, i) => ({ id, kickoff_at: `2026-01-0${i + 1}T12:00:00Z`, season_id: "s1", competition_type: "league", competition_name: "League", opponent_name: "Rivals", venue_type: i ? "away" : "home", duration_minutes: i ? 60 : 90, score_own: 1, score_opponent: 0, status: "completed", attack_direction: { first_half: "right", second_half: "left" } })),
  participations: [],
  events: Array.from({ length: 10 }, (_, i) => ({ id: `e${i}`, match_id: i ? "m2" : "m1", period: i ? "second_half" : "first_half", minute: i ? 60 : 10, second: i, event_type: "pass", outcome: i < 2 ? "successful" : "unsuccessful", player_id: "p1", side: "own", x_start: i ? 80 : 20, y_start: 50, x_end: i ? 60 : 40, y_end: 50 })),
};
const seq = { matches: dataset.matches, events: dataset.events } as unknown as TeamSequenceDataset;
const players = [{ id: "p1", full_name: "Test player", primary_position: "CM", jersey_number: 8 }];

describe("canonical server result contracts", () => {
  it("includes penalty awards in restart totals without turning an award into a taken shot", () => {
    const base = dataset.events[0];
    if (!base) throw new Error("Missing event fixture");
    const data: TeamStatisticsDataset = { ...dataset, events: [
      { ...base, id: "award", event_type: "penalty_won", outcome: "neutral" },
      { ...base, id: "kick", event_type: "penalty", parent_event_id: "award" },
      { ...base, id: "unplayed-award", event_type: "penalty_won", outcome: "neutral" },
    ] };
    const stats = createTeamStatisticsEngine(data).getTeamStatistics();
    expect(stats.set_pieces?.raw).toBe(2);
    expect(stats.penalties_taken?.raw).toBe(1);
    const rollups = data.matches.map(match => buildTeamMatchRollup({ ...data, matches: [match], events: data.events.filter(e => e.match_id === match.id) }));
    expect(mergeTeamMatchRollups(rollups).stats.set_pieces?.raw).toBe(2);
  });

  it("preserves all canonical statistics rather than averaging match percentages", () => {
    const bundle = computeTeamAnalysis(dataset, seq, {}, players);
    expect(bundle.statistics.stats).toEqual(createTeamStatisticsEngine(dataset).getTeamStatistics());
    expect(bundle.statistics.stats.pass_accuracy?.raw).toBe(20);
    expect(bundle.statistics.stats.total_passes?.per90).toBe(6);
  });
  it("preserves filtered orientation and exact passing map points", () => {
    const filters = { away_only: true };
    const bundle = computeTeamAnalysis(dataset, seq, filters, players);
    const context = createTeamStatisticsEngine(dataset).getContext(filters);
    expect(bundle.passing).toEqual(analyseTeamPassing(context.events, context.totalMatches));
    expect(bundle.matches.map(m => m.id)).toEqual(["m2"]);
    expect(dataset.events[1]?.x_start).toBe(80);
  });
  it("returns summaries without raw event or sequence-history buckets", () => {
    const bundle = computeTeamAnalysis(dataset, seq, {}, players);
    expect(Object.keys(bundle)).not.toContain("events");
    expect(Object.keys(bundle.statistics)).toEqual(["stats", "perMatch"]);
    expect(bundle.statistics.perMatch).toHaveLength(2);
  });
  it("uses deterministic keys but changes keys for different filters", () => {
    expect(analysisCacheKey("bundle", ["m2", "m1"], { away_only: true, season_id: "s1" })).toBe(analysisCacheKey("bundle", ["m1", "m2"], { season_id: "s1", away_only: true }));
    expect(analysisCacheKey("bundle", ["m1"], {})).not.toBe(analysisCacheKey("bundle", ["m1"], { away_only: true }));
  });
  it("rejects unknown analysis sections and invalid match identifiers", () => {
    expect(() => teamAnalysisRequest.parse({ section: "admin", filters: {} })).toThrow();
    expect(() => teamAnalysisRequest.parse({ section: "statistics", filters: { match_ids: ["bad-id"] } })).toThrow();
  });
  it("merges exact match accumulators with 20 percent accuracy and six passes per90", () => {
    const rows = dataset.matches.map(match => buildTeamMatchRollup({ matches: [match], events: dataset.events.filter(e => e.match_id === match.id), participations: [] }));
    const merged = mergeTeamMatchRollups(rows);
    const expected = createTeamStatisticsEngine(dataset).getTeamStatistics();
    for (const [id, stat] of Object.entries(expected)) {
      if (stat.raw == null) expect(merged.stats[id]?.raw, id).toBeNull();
      else expect(merged.stats[id]?.raw, id).toBeCloseTo(stat.raw, 12);
    }
    expect(merged.stats.pass_accuracy?.raw).toBe(20);
    expect(merged.stats.total_passes?.per90).toBe(6);
  });
  it("preserves xG, decided denominators, unknown shots, and saves from a match without shots faced", () => {
    const kinds = ["shot", "goal", "penalty", "pass", "cross", "long_ball", "tackle", "duel", "aerial_duel", "dribble", "save"];
    const data = { ...dataset, events: Array.from({ length: 120 }, (_, i) => ({ ...dataset.events[0], id: `r${i}`, match_id: i % 3 ? "m1" : "m2", player_id: `player${i}`, event_type: kinds[i % kinds.length], outcome: ["successful", "unsuccessful", "not_tagged", "goal", "on_target"][i % 5], side: i % 7 ? "own" : "opponent", minute: i, x_start: i % 4 ? 90 : null, y_start: i % 4 ? 50 : null, x_end: i % 4 ? 99 : null })) } as TeamStatisticsDataset;
    const rows = data.matches.map(match => buildTeamMatchRollup({ matches: [match], events: data.events.filter(e => e.match_id === match.id), participations: [] }));
    const merged = mergeTeamMatchRollups(rows);
    const expected = createTeamStatisticsEngine(data).getTeamStatistics();
    for (const [id, stat] of Object.entries(expected)) {
      if (stat.raw == null) expect(merged.stats[id]?.raw, id).toBeNull();
      else expect(merged.stats[id]?.raw, id).toBeCloseTo(stat.raw, 10);
    }
    expect(JSON.stringify(rows)).not.toContain('"event_type"');
  });
  it("matches canonical empty-scope results", () => {
    expect(mergeTeamMatchRollups([]).stats).toEqual(createTeamStatisticsEngine({ matches: [], events: [], participations: [] }).getTeamStatistics());
  });
});