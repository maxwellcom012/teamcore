// AI Analyst (Stage 1.1) — fixed questions answered from the canonical
// Defending lost-possession path. Read-only: no match or event is modified.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { resolveInclusion, sampleConfidence, type InclusionReason } from "@/lib/ai-analyst/match-inclusion";
import { computeAnalystLoss } from "@/lib/ai-analyst/possession-loss";
import { thirdOfX } from "@/lib/team-defending";
import type { TeamSequenceDataset, TeamSequenceEventRow, TeamSequenceMatchRow } from "@/lib/team-sequences.functions";

const input = z.object({
  includeFriendlies: z.boolean().default(true),
  manualExcluded: z.array(z.string().uuid()).max(200).default([]),
});

const COLUMNS = ["id","match_id","period","minute","second","player_id","related_player_id","possession_id","sequence_index","event_type","outcome","side","tags","x_start","y_start","x_end","y_end","body_part","set_piece","metadata","video_source_id","video_start_ms","video_end_ms"];

export const getAiAnalystLosses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => input.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["match_analysis.view", "match_analysis.manage", "match_analysis.review"]);

    const { data: mRows, error } = await supabase
      .from("matches")
      .select("id,opponent_name,competition_name,competition_type,season_id,status,kickoff_at,attack_direction,venue_type,abandoned")
      .is("deleted_at", null)
      .order("kickoff_at", { ascending: false });
    if (error) throw new Error(error.message);
    const matches = (mRows ?? []) as (TeamSequenceMatchRow & { abandoned: boolean | null })[];

    const inclusion = resolveInclusion(matches, data);
    // Training sessions are never listed or analysed.
    const listed = matches.filter((m) => inclusion.reasons[m.id] !== "training");
    const { getMatchEventsFromSnapshots } = await import("@/lib/match-event-snapshots.server");
    const events = await getMatchEventsFromSnapshots<TeamSequenceEventRow>(inclusion.included, COLUMNS);
    const ds: TeamSequenceDataset = { matches: matches.filter((m) => inclusion.reasons[m.id] === "included"), events };
    const r = computeAnalystLoss(ds, inclusion.included);

    const playerIds = r.analysis.players.map((p) => p.playerId);
    const { data: pRows } = playerIds.length
      ? await supabase.from("players").select("id,full_name,jersey_number").in("id", playerIds)
      : { data: [] };
    const names = new Map((pRows ?? []).map((p) => [p.id, p.jersey_number ? `${p.full_name} (${p.jersey_number})` : p.full_name]));

    const label = new Map(matches.map((m) => [m.id, `vs ${m.opponent_name ?? "Unknown"}`]));
    return {
      matches: listed.map((m) => ({
        id: m.id,
        label: label.get(m.id)!,
        kickoffAt: m.kickoff_at,
        competition: m.competition_type,
        status: m.status,
        reason: inclusion.reasons[m.id] as InclusionReason,
      })),
      includedCount: inclusion.included.length,
      excludedCounts: Object.fromEntries(Object.entries(inclusion.excluded).map(([k, v]) => [k, v.length])),
      confidence: sampleConfidence(inclusion.included.length, r.eventCount),
      possessionsLost: r.possessionsLost,
      recoveries: r.recoveries,
      turnoverTags: r.turnoverTags,
      located: r.analysis.located,
      withoutLocation: r.analysis.withoutLocation,
      thirds: {
        defensive: r.analysis.points.filter((p) => thirdOfX(p.x) === "defensive").length,
        middle: r.analysis.points.filter((p) => thirdOfX(p.x) === "middle").length,
        attacking: r.analysis.points.filter((p) => thirdOfX(p.x) === "attacking").length,
      },
      byReason: r.analysis.byReason,
      byOutcome: r.analysis.byOutcome,
      players: r.analysis.players.slice(0, 8).map((p) => ({ ...p, name: names.get(p.playerId) ?? "Archived player" })),
      trends: r.analysis.trends.map((t) => ({ ...t, label: label.get(t.matchId) ?? t.matchId })),
      eventsByMatch: events.reduce<Record<string, number>>((acc, e) => {
        acc[e.match_id] = (acc[e.match_id] ?? 0) + 1;
        return acc;
      }, {}),
    };
  });
