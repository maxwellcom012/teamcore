// Defensive Breakdown report — server functions (thin wrappers).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { buildDefensiveBreakdown, CAUSE_LABEL, type DREvent } from "@/lib/defensive-review/engine";
import { orientEvents } from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const PERMS = ["match_analysis.view", "match_analysis.manage", "match_analysis.review"];
const COLUMNS = ["id","match_id","period","minute","second","player_id","related_player_id","possession_id","sequence_index","event_type","outcome","side","tags","x_start","y_start","x_end","y_end","body_part","set_piece","metadata","video_source_id","video_start_ms","video_end_ms"];

export const listDefensiveReviewMatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAnyPermission(context.supabase, context.userId, PERMS);
    const { data, error } = await context.supabase
      .from("matches")
      .select("id,opponent_name,competition_name,competition_type,kickoff_at,status,score_own,score_opponent")
      .is("deleted_at", null)
      .not("competition_type", "eq", "training_match")
      .order("kickoff_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []).map((m) => ({
      id: m.id as string,
      opponent: (m.opponent_name as string | null) ?? "Unknown",
      competition: (m.competition_name as string | null) ?? (m.competition_type as string | null) ?? "",
      competitionType: (m.competition_type as string | null) ?? "",
      kickoffAt: m.kickoff_at as string | null,
      score: m.score_own != null && m.score_opponent != null ? `${m.score_own}–${m.score_opponent}` : null,
    }));
  });

export const generateDefensiveReview = createServerFn({ method: "POST" })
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

    const { getMatchEventsFromSnapshots } = await import("@/lib/match-event-snapshots.server");
    const raw = await getMatchEventsFromSnapshots<DREvent & { match_id: string }>(ids, COLUMNS);
    const oriented: DREvent[] = [];
    for (const m of matches) {
      const list = raw.filter((e) => e.match_id === m.id);
      oriented.push(...(orientEvents(list as unknown as OverlayEvent[], (m.attack_direction as never) ?? null) as unknown as DREvent[]));
    }
    // Defensive-third losses come from the canonical Defending path (never redefined here).
    const { computeAnalystLoss } = await import("@/lib/ai-analyst/possession-loss");
    const { thirdOfX } = await import("@/lib/team-defending");
    const loss = computeAnalystLoss({ matches: matches as never, events: raw as never }, ids);
    const defLosses = loss.analysis.points
      .filter((p) => thirdOfX(p.x) === "defensive")
      .map((p) => ({ id: p.sequenceId, matchId: p.matchId ?? "", x: p.x, y: p.y, playerId: p.playerId }));
    const breakdown = buildDefensiveBreakdown(oriented, matches.length, defLosses);

    const playerIds = [...new Set([
      ...breakdown.players.map((p) => p.playerId),
      ...breakdown.chances.flatMap((c) => c.chain.map((s) => s.playerId).filter((x): x is string => !!x)),
    ])];
    const { data: pRows } = playerIds.length
      ? await supabase.from("players").select("id,full_name,jersey_number").in("id", playerIds)
      : { data: [] as { id: string; full_name: string; jersey_number: number | null }[] };
    const names: Record<string, string> = {};
    for (const p of pRows ?? []) names[p.id] = p.jersey_number ? `${p.full_name ?? "Player"} (#${p.jersey_number})` : (p.full_name ?? "Player");
    const matchLabels: Record<string, string> = {};
    for (const m of matches) matchLabels[m.id as string] = `vs ${m.opponent_name ?? "Unknown"}${m.score_own != null ? ` (${m.score_own}–${m.score_opponent})` : ""}`;

    let narrative = null as Awaited<ReturnType<typeof import("@/lib/defensive-review/narrate.server")["narrateDefensiveBreakdown"]>> | null;
    let aiError: string | null = null;
    if (data.withAi) {
      try {
        const { narrateDefensiveBreakdown } = await import("@/lib/defensive-review/narrate.server");
        narrative = await narrateDefensiveBreakdown({
          matches: Object.values(matchLabels),
          kpis: breakdown.kpis,
          causeCounts: breakdown.causeCounts,
          byWindow: breakdown.byWindow,
          clearanceZones: breakdown.clearanceZones,
          corners: { left: breakdown.corners.left, right: breakdown.corners.right },
          chances: breakdown.chances.map((c) => ({
            chanceId: c.id, match: matchLabels[c.matchId], clock: c.clock, period: c.period, result: c.result,
            distanceM: c.distanceM, xg: c.xg, cause: CAUSE_LABEL[c.cause], factors: c.factors.map((f) => CAUSE_LABEL[f]),
            chain: c.chain.map((s) => `${s.clock} ${s.side === "own" ? "us" : "opp"} ${s.type}${s.success === false ? " (failed)" : s.success ? " (won)" : ""}${s.playerId && names[s.playerId] ? ` — ${names[s.playerId]}` : ""}`),
          })),
          players: breakdown.players.map((p) => ({ ...p, playerId: undefined, name: names[p.playerId] ?? "Unknown player" })),
        });
      } catch (e) {
        aiError = e instanceof Error ? e.message : "AI analysis unavailable";
      }
    }
    return { breakdown, names, matchLabels, narrative, aiError, generatedAt: new Date().toISOString() };
  });
