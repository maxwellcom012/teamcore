// Final Third & Finishing report — server function (thin wrapper).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { buildFinalThirdBreakdown, ORIGIN_LABEL, type FTEvent } from "@/lib/final-third-review/engine";
import { buildGoalFrame } from "@/lib/matches/goal-frame";
import { orientEvents } from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const PERMS = ["match_analysis.view", "match_analysis.manage", "match_analysis.review"];
const COLUMNS = ["id","match_id","period","minute","second","player_id","related_player_id","possession_id","sequence_index","event_type","outcome","side","tags","x_start","y_start","x_end","y_end","body_part","set_piece","metadata","video_source_id","video_start_ms","video_end_ms"];

export const generateFinalThirdReview = createServerFn({ method: "POST" })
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
    const raw = await getMatchEventsFromSnapshots<FTEvent & { match_id: string }>(ids, COLUMNS);
    const oriented: FTEvent[] = [];
    for (const m of matches) {
      const list = raw.filter((e) => e.match_id === m.id);
      oriented.push(...(orientEvents(list as unknown as OverlayEvent[], (m.attack_direction as never) ?? null) as unknown as FTEvent[]));
    }
    // Sequences come from the shared Sequence Engine (never rebuilt here).
    const { buildSequenceDataset } = await import("@/lib/sequences/sequence-dataset");
    const idSet = new Set(ids);
    const sequences = buildSequenceDataset({ matches, events: raw } as never).sequences.filter((s) => s.match_id && idSet.has(s.match_id));
    const breakdown = buildFinalThirdBreakdown(oriented, matches.length, sequences);
    const goalFrame = buildGoalFrame(oriented.filter((e) => e.side !== "opponent") as unknown as OverlayEvent[]);

    const playerIds = [...new Set([
      ...breakdown.finishers.map((p) => p.playerId),
      ...breakdown.creators.map((p) => p.playerId),
      ...breakdown.goals.flatMap((g) => g.chain.map((s) => s.playerId).filter((x): x is string => !!x)),
    ])];
    const { data: pRows } = playerIds.length
      ? await supabase.from("players").select("id,full_name,jersey_number").in("id", playerIds)
      : { data: [] as { id: string; full_name: string; jersey_number: number | null }[] };
    const names: Record<string, string> = {};
    for (const p of pRows ?? []) names[p.id] = p.jersey_number ? `${p.full_name ?? "Player"} (#${p.jersey_number})` : (p.full_name ?? "Player");
    const matchLabels: Record<string, string> = {};
    for (const m of matches) matchLabels[m.id as string] = `vs ${m.opponent_name ?? "Unknown"}${m.score_own != null ? ` (${m.score_own}–${m.score_opponent})` : ""}`;
    const nm = (id: string | null) => (id ? names[id] ?? "Unknown player" : null);

    let narrative = null as Awaited<ReturnType<typeof import("@/lib/final-third-review/narrate.server")["narrateFinalThirdBreakdown"]>> | null;
    let aiError: string | null = null;
    if (data.withAi) {
      try {
        const { narrateFinalThirdBreakdown } = await import("@/lib/final-third-review/narrate.server");
        narrative = await narrateFinalThirdBreakdown({
          matches: Object.values(matchLabels),
          kpis: breakdown.kpis,
          shotOrigins: breakdown.origins,
          shotZones: breakdown.zones,
          bodyParts: breakdown.bodyParts,
          byWindow: breakdown.byWindow,
          shotChannels: breakdown.shotChannels.map((c) => ({ channel: c.label, shots: c.shots, goals: c.goals, xg: c.xg })),
          creation: breakdown.creation,
          crosses: { left: breakdown.crosses.left, leftCompleted: breakdown.crosses.leftOk, right: breakdown.crosses.right, rightCompleted: breakdown.crosses.rightOk },
          sequenceFunnel: breakdown.funnel,
          highQualityChancesMissed: breakdown.bigMissed.map((s) => ({ match: matchLabels[s.matchId], clock: s.clock, xg: s.xg, distanceM: s.distanceM, origin: ORIGIN_LABEL[s.origin], shooter: nm(s.playerId) })),
          goals: breakdown.goals.map((g) => ({
            shotId: g.shotId, match: matchLabels[g.matchId], clock: g.clock, origin: ORIGIN_LABEL[g.origin],
            chain: g.chain.map((s) => `${s.clock} ${s.side === "own" ? "us" : "opp"} ${s.type}${s.success === false ? " (failed)" : ""}${s.side === "own" && nm(s.playerId) ? ` — ${nm(s.playerId)}` : ""}`),
          })),
          finishers: breakdown.finishers.slice(0, 12).map((p) => ({ ...p, playerId: undefined, name: nm(p.playerId) })),
          creators: breakdown.creators.slice(0, 12).map((p) => ({ ...p, playerId: undefined, name: nm(p.playerId) })),
        });
      } catch (e) {
        aiError = e instanceof Error ? e.message : "AI analysis unavailable";
      }
    }
    return { breakdown, goalFrame, names, matchLabels, narrative, aiError, generatedAt: new Date().toISOString() };
  });
