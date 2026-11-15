// Build-up & Progression report — server function (thin wrapper).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { buildBuildupBreakdown, type BUEvent } from "@/lib/buildup-review/engine";
import { orientEvents } from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const PERMS = ["match_analysis.view", "match_analysis.manage", "match_analysis.review"];
const COLUMNS = ["id","match_id","period","minute","second","player_id","related_player_id","possession_id","sequence_index","event_type","outcome","side","tags","x_start","y_start","x_end","y_end","body_part","set_piece","metadata","video_source_id","video_start_ms","video_end_ms"];

export const generateBuildupReview = createServerFn({ method: "POST" })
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
    const raw = await getMatchEventsFromSnapshots<BUEvent & { match_id: string }>(ids, COLUMNS);
    const oriented: BUEvent[] = [];
    for (const m of matches) {
      const list = raw.filter((e) => e.match_id === m.id);
      oriented.push(...(orientEvents(list as unknown as OverlayEvent[], (m.attack_direction as never) ?? null) as unknown as BUEvent[]));
    }
    // Possession losses come from the canonical Defending path (never redefined here).
    const { computeAnalystLoss } = await import("@/lib/ai-analyst/possession-loss");
    const loss = computeAnalystLoss({ matches: matches as never, events: raw as never }, ids);
    const losses = loss.analysis.points.map((p) => ({ id: p.sequenceId, matchId: p.matchId ?? "", x: p.x, y: p.y, playerId: p.playerId ?? null }));
    const breakdown = buildBuildupBreakdown(oriented, matches.length, losses);

    const playerIds = breakdown.players.map((p) => p.playerId);
    const { data: pRows } = playerIds.length
      ? await supabase.from("players").select("id,full_name,jersey_number").in("id", playerIds)
      : { data: [] as { id: string; full_name: string; jersey_number: number | null }[] };
    const names: Record<string, string> = {};
    for (const p of pRows ?? []) names[p.id] = p.jersey_number ? `${p.full_name ?? "Player"} (#${p.jersey_number})` : (p.full_name ?? "Player");
    const matchLabels: Record<string, string> = {};
    for (const m of matches) matchLabels[m.id as string] = `vs ${m.opponent_name ?? "Unknown"}${m.score_own != null ? ` (${m.score_own}–${m.score_opponent})` : ""}`;

    let narrative = null as Awaited<ReturnType<typeof import("@/lib/buildup-review/narrate.server")["narrateBuildupBreakdown"]>> | null;
    let aiError: string | null = null;
    if (data.withAi) {
      try {
        const { narrateBuildupBreakdown } = await import("@/lib/buildup-review/narrate.server");
        narrative = await narrateBuildupBreakdown({
          matches: Object.values(matchLabels),
          kpis: breakdown.kpis,
          thirds: breakdown.thirds,
          goalKicks: { ...breakdown.goalKicks, points: undefined },
          finalThirdEntriesByChannel: breakdown.entries,
          buildupLossesByThird: breakdown.lossByThird,
          buildupLossesByChannel: breakdown.lossByChannel,
          players: breakdown.players.slice(0, 15).map((p) => ({ ...p, playerId: undefined, name: names[p.playerId] ?? "Unknown player" })),
        });
      } catch (e) {
        aiError = e instanceof Error ? e.message : "AI analysis unavailable";
      }
    }
    return { breakdown, names, matchLabels, narrative, aiError, generatedAt: new Date().toISOString() };
  });
