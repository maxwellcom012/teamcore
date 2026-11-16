// Counter-attacks & Transitions report — server function (thin wrapper).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { buildTransitionBreakdown, type SeqMeta } from "@/lib/transition-review/engine";

const PERMS = ["match_analysis.view", "match_analysis.manage", "match_analysis.review"];
const COLUMNS = ["id","match_id","period","minute","second","player_id","related_player_id","possession_id","sequence_index","event_type","outcome","side","tags","x_start","y_start","x_end","y_end","body_part","set_piece","metadata","video_source_id","video_start_ms","video_end_ms"];

export const generateTransitionReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ matchIds: z.array(z.string().uuid()).min(1).max(20), withAi: z.boolean().default(true) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, PERMS);
    const { data: mRows, error } = await supabase
      .from("matches")
      .select("id,opponent_name,competition_name,competition_type,season_id,status,kickoff_at,attack_direction,venue_type,score_own,score_opponent")
      .in("id", data.matchIds)
      .is("deleted_at", null);
    if (error) throw new Error(error.message);
    const matches = mRows ?? [];
    if (!matches.length) throw new Error("No accessible matches selected");
    const ids = matches.map((m) => m.id as string);
    const idSet = new Set(ids);

    const { getMatchEventsFromSnapshots } = await import("@/lib/match-event-snapshots.server");
    const raw = await getMatchEventsFromSnapshots<{ id: string; match_id: string }>(ids, COLUMNS);
    // Canonical path: Sequence Engine → team transitions → Defending possession loss.
    const { buildSequenceDataset } = await import("@/lib/sequences/sequence-dataset");
    const { analyseTeamTransitions } = await import("@/lib/team-transitions");
    const { analyseDefensivePossessionLoss } = await import("@/lib/team-defending/possession-loss");
    const sequences = buildSequenceDataset({ matches, events: raw } as never).sequences.filter((s) => s.match_id && idSet.has(s.match_id));
    const transitions = analyseTeamTransitions(sequences, raw as never, ids.length);
    const loss = analyseDefensivePossessionLoss(transitions.defensive.rows);
    const meta = new Map<string, SeqMeta>(sequences.map((s) => [s.sequence_id, { period: s.period, minute: s.start_time.minute, second: s.start_time.second, fast: s.fast_attack }]));
    const breakdown = buildTransitionBreakdown(transitions, loss, meta);

    const playerIds = [...new Set([
      ...breakdown.attacking.players.map((p) => p.playerId),
      ...breakdown.defensive.players.map((p) => p.playerId),
      ...breakdown.attacking.dangerous.map((d) => d.firstPlayerId).filter((x): x is string => !!x),
      ...breakdown.defensive.concededAfterLoss.map((d) => d.playerId).filter((x): x is string => !!x),
    ])];
    const { data: pRows } = playerIds.length
      ? await supabase.from("players").select("id,full_name,jersey_number").in("id", playerIds)
      : { data: [] as { id: string; full_name: string; jersey_number: number | null }[] };
    const names: Record<string, string> = {};
    for (const p of pRows ?? []) names[p.id] = p.jersey_number ? `${p.full_name ?? "Player"} (#${p.jersey_number})` : (p.full_name ?? "Player");
    const matchLabels: Record<string, string> = {};
    for (const m of matches) matchLabels[m.id as string] = `vs ${m.opponent_name ?? "Unknown"}${m.score_own != null ? ` (${m.score_own}–${m.score_opponent})` : ""}`;
    const nm = (id: string | null) => (id ? names[id] ?? "Unknown player" : null);

    let narrative = null as Awaited<ReturnType<typeof import("@/lib/transition-review/narrate.server")["narrateTransitionBreakdown"]>> | null;
    let aiError: string | null = null;
    if (data.withAi) {
      try {
        const { narrateTransitionBreakdown } = await import("@/lib/transition-review/narrate.server");
        const b = breakdown;
        narrative = await narrateTransitionBreakdown({
          matches: Object.values(matchLabels),
          kpis: b.kpis,
          regainSources: b.attacking.bySource.map((r) => ({ source: r.label, count: r.count })),
          regainThirds: b.attacking.thirdConversion,
          regainChannels: b.attacking.byChannel.map((r) => ({ channel: r.label, count: r.count })),
          firstActionAfterRegain: b.attacking.byFirstAction.map((r) => ({ action: r.label, count: r.count })),
          funnel: b.attacking.funnel,
          transitionsWithShot: b.attacking.dangerous.map((d) => ({ match: d.matchId ? matchLabels[d.matchId] : null, clock: d.clock, source: d.source, regainThird: d.third, firstAction: d.firstAction, firstPlayer: nm(d.firstPlayerId), passes: d.passes, shots: d.shots, onTarget: d.onTarget, goals: d.goals, fast: d.fast })),
          lossOutcomes: b.defensive.byOutcome,
          lossReasons: b.defensive.byReason.map((r) => ({ reason: r.label, count: r.count })),
          lossThirds: b.defensive.byThird.map((r) => ({ third: r.label, count: r.count })),
          goalsConcededAfterLoss: b.defensive.concededAfterLoss.map((d) => ({ match: d.matchId ? matchLabels[d.matchId] : null, clock: d.clock, reason: d.reason, third: d.third, player: nm(d.playerId) })),
          playersInTransitions: b.attacking.players.map((p) => ({ name: nm(p.playerId), transitions: p.transitions, firstActions: p.firstActions, shots: p.shots, goals: p.goals })),
          playersLosingBall: b.defensive.players.map((p) => ({ name: nm(p.playerId), losses: p.losses, defensiveThird: p.defensiveThird, middleThird: p.middleThird, finalThird: p.finalThird, leadingReason: p.leadingReason })),
          coverage: b.coverage,
        });
      } catch (e) {
        aiError = e instanceof Error ? e.message : "AI analysis unavailable";
      }
    }
    return { breakdown, names, matchLabels, narrative, aiError, generatedAt: new Date().toISOString() };
  });
