// Pure canonical computation, shared by server reads and parity tests.
import { createTeamStatisticsEngine, type TeamStatisticsDataset, type TeamStatisticFilters } from "@/lib/team-statistics";
import { analyseTeamPassing, type PassAnalysisEvent } from "@/lib/team-passing";
import { analyseTeamAttacking, analyseAttackingSequences, type AttackEvent } from "@/lib/team-attacking";
import { analyseTeamDefending, analyseDefensivePossessionLoss, analyseDefensiveTransitions, type DefendEvent } from "@/lib/team-defending";
import { analyseTeamSetPieces, analyseTeamGoalkeeping, type SetPieceEvent } from "@/lib/team-set-pieces";
import { analyseGameFlow, analyseFlankBalance, analyseSetPieceFollowUp, analyseSetPieceContributors, analyseSetPieceThreat, type FlowEvent } from "@/lib/team-game-flow";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import { analysePossessionLoss } from "@/lib/team-possession-loss";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { analyseTeamSequences, selectScopedMatchIds } from "@/lib/team-sequence-analysis";
import { toSequenceScope } from "@/lib/team-filters";
import { buildTeamIntelligence } from "@/lib/team-intelligence";
import type { TeamSequenceDataset } from "@/lib/team-sequences.functions";
import type { TeamAnalysisSection } from "./team-analysis-contract";
import type { SequenceFilter } from "@/lib/sequences";
import { buildTeamStyleFingerprint } from "@/lib/team-style";

export function computeTeamAnalysis(dataset: TeamStatisticsDataset, sequenceDataset: TeamSequenceDataset, filters: TeamStatisticFilters, players: { id: string; full_name: string; primary_position: string | null; jersey_number: number | null }[], sequenceFilter?: SequenceFilter) {
  const engine = createTeamStatisticsEngine(dataset);
  const ctx = engine.getContext(filters);
  const built = buildSequenceDataset(sequenceDataset);
  const scope = toSequenceScope(filters);
  const matchIds = selectScopedMatchIds(sequenceDataset.matches, scope);
  const ids = new Set(matchIds);
  const sequences = built.sequences.filter(s => s.match_id && ids.has(s.match_id));
  const raw = sequenceDataset.events.filter(e => ids.has(e.match_id));
  const passing = analyseTeamPassing(ctx.events as unknown as PassAnalysisEvent[], ctx.totalMatches);
  const attacking = analyseTeamAttacking(ctx.events as unknown as AttackEvent[], ctx.totalMatches);
  const defending = analyseTeamDefending(ctx.events as unknown as DefendEvent[], ctx.totalMatches);
  const setPieces = analyseTeamSetPieces(ctx.events as unknown as SetPieceEvent[], ctx.totalMatches);
  const attackingSequences = analyseAttackingSequences(sequences);
  const transitions = analyseTeamTransitions(sequences, raw as unknown as TransitionEvent[], ctx.totalMatches);
  const eventsByMatch = new Map<string, typeof raw>();
  for (const e of raw) { const rows = eventsByMatch.get(e.match_id) ?? []; rows.push(e); eventsByMatch.set(e.match_id, rows); }
  const roster = new Map(players.map(p => [p.id, p]));
  const nameOf = (id: string) => { const p = roster.get(id); return p ? `${p.full_name}${p.jersey_number ? ` (${p.jersey_number})` : ""}` : "an untagged player"; };
  const sequenceAnalysis = analyseTeamSequences({ sequences: built.sequences, contexts: built.contexts, matches: sequenceDataset.matches, scope, filter: sequenceFilter });
  // Only the aggregate and spatial primitives leave the server, never a
  // reconstructed possession's complete event list.
  const { sequences: _sequenceHistory, ...sequenceSummary } = sequenceAnalysis;
  return {
    matches: ctx.matches,
    sequences: { analysis: sequenceSummary, fingerprint: buildTeamStyleFingerprint(sequenceAnalysis.aggregate) },
    statistics: { stats: engine.getTeamStatistics(filters), perMatch: engine.getPerMatchStatistics(filters) },
    passing,
    attacking: { analysis: attacking, flow: analyseGameFlow(ctx.events as unknown as FlowEvent[]), sequenceReport: attackingSequences },
    defending: { analysis: defending, flank: analyseFlankBalance(ctx.events as unknown as FlowEvent[]), transition: transitions, recoveryToAttack: analyseDefensiveTransitions(sequences), lossAnalysis: analyseDefensivePossessionLoss(transitions.defensive.rows) },
    setPieces: { sp: setPieces, gk: analyseTeamGoalkeeping(ctx.events as unknown as SetPieceEvent[], ctx.totalMatches, new Set(players.filter(p => p.primary_position === "GK").map(p => p.id))), follow: analyseSetPieceFollowUp(ctx.events as unknown as FlowEvent[]), contributors: analyseSetPieceContributors(ctx.events as unknown as FlowEvent[]), threat: analyseSetPieceThreat(ctx.events as unknown as FlowEvent[]) },
    transitions: { analysis: transitions, lossAnalysis: analysePossessionLoss({ sequences, eventsByMatch: eventsByMatch as never, orientationByMatch: new Map([...built.orientationByMatch].map(([id, o]) => [id, o.config])) }), labels: built.contexts.map(c => [c.matchId, c.label] as [string, string]) },
    intelligence: buildTeamIntelligence({ matchIds, matches: ctx.totalMatches, passing, attacking, defending, setPieces, attackingSequences, transitions: analyseTeamTransitions(sequences, ctx.events as unknown as TransitionEvent[], ctx.totalMatches), sequences: analyseTeamSequences({ sequences: built.sequences, contexts: built.contexts, matches: sequenceDataset.matches, scope }) }, { nameOf }),
  };
}
export type TeamAnalysisBundle = ReturnType<typeof computeTeamAnalysis>;
export type TeamSectionResult<K extends TeamAnalysisSection> = { matches: TeamAnalysisBundle["matches"]; result: TeamAnalysisBundle[K] };