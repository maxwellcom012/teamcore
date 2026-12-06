import { SetPieceFollowUpPanel } from "@/components/team-game-flow/game-flow-panels";
// Team Profile → Set Pieces & Goalkeeper (Phase 8.8).
//
// Read-only consumer. Match scope, orientation and events come from the Team
// Statistics engine; every number is computed in @/lib/team-set-pieces.
// Anything the taxonomy does not carry — save quality, corner delivery type,
// first contact, keeper receiver, free-kick type, wall behaviour — is listed as
// not tagged instead of being invented.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { useTeamAnalysis } from "@/hooks/use-team-analysis";
import { Bars, Empty, Panel, Stat, fmt, pct } from "@/components/team-passing/passing-primitives";

import {
  DELIVERY_LEGEND,
  DeliveryMap,
  MapLegend,
  RESULT_LEGEND,
  SAVE_LEGEND,
  SaveMap,
  SetPieceLocationMap,
} from "./set-piece-maps";
import { AerialDominanceMap, CornerZonesMap } from "./box-maps";
import { cornerDeliveryZones } from "@/lib/team-set-pieces/corner-zones";
import { CornerTacticsBoard } from "./corner-tactics-board";
import { FreeKickBoard } from "./free-kick-board";
import { SetPieceTakers } from "./set-piece-takers";
import { SetPieceGoalsAgainst, SetPieceShotMap } from "./set-piece-threat";
import { VizGoalFace } from "@/components/matches/maps/center/viz-goal-face";
import { useTeamFilters } from "@/lib/team-filters";
import { TeamGlobalFilterBar } from "@/components/team-profile/team-filter-bar";
import { SetPiecesPdfButton } from "./set-pieces-pdf-button";
import { MultiMatchClipProvider, useMultiMatchClip } from "@/components/matches/maps/video/multi-match-clip-provider";
import type { GoalFrameData } from "@/lib/matches/goal-frame";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

function FacedGoalFrame({ data, matchLabel }: { data: GoalFrameData; matchLabel: Map<string, string> }) {
  const clips = useMultiMatchClip();
  return (
    <VizGoalFace
      data={data}
      title="Goal frame — shots we faced"
      faced
      matchLabel={matchLabel}
      onOpenShot={(s) => { if (clips && s.matchId && s.clip) clips.openClip(s.matchId, s.clip as OverlayEvent); }}
    />
  );
}

interface RosterPlayer {
  id: string;
  full_name: string;
  primary_position?: string | null;
}

const toBars = (rows: { key: string; label: string; count: number; share: number | null }[]) =>
  rows
    .filter((r) => r.count > 0)
    .map((r) => ({ key: r.key, label: r.label, count: r.count, hint: pct(r.share) }));

export function TeamSetPiecesView() {
  const { filters } = useTeamFilters();
  const [familyKey, setFamilyKey] = useState("corner_for");
  const [section, setSection] = useState<"set-pieces" | "goalkeeper">("set-pieces");

  const datasetQ = useTeamAnalysis("setPieces", filters);
  const rosterQ = useQuery({
    queryKey: ["players", "list", { status: "all", pageSize: 200 }] as const,
    queryFn: () => listPlayers({ data: { status: "all", page: 1, pageSize: 200 } }),
  });
  const playerName = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of rosterQ.data?.rows ?? []) m.set(p.id, p.jersey_number != null ? `#${p.jersey_number} ${p.full_name}` : p.full_name);
    return (id: string) => m.get(id) ?? "Unknown player";
  }, [rosterQ.data]);
  const analysis = datasetQ.data?.result ?? null;

  const matchLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const row of datasetQ.data?.matches ?? []) {
      const date = row.kickoff_at ? row.kickoff_at.slice(0, 10) : "";
      m.set(row.id, `vs ${row.opponent_name ?? "Opponent"}${date ? ` · ${date}` : ""}`);
    }
    return m;
  }, [datasetQ.data]);


  if (datasetQ.isLoading) return <LoadingRows rows={6} />;
  if (datasetQ.error) {
    return (
      <ErrorState message={(datasetQ.error as Error).message} reset={() => datasetQ.refetch()} />
    );
  }
  if (!analysis) return null;

  const { sp, gk } = analysis;
  const family = sp.families.find((f) => f.key === familyKey) ?? sp.families[0];
  if (!family) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* ---------- filters + honesty panel ---------- */}
      <div className="flex flex-col gap-3">
        <TeamGlobalFilterBar />
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">What is included</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-[11px] text-muted-foreground">
            <div>
              <span className="font-medium text-foreground">{sp.matches}</span> played matches ·{" "}
              <span className="font-medium text-foreground">{sp.coverage.total}</span> tagged
              restarts.
            </div>
            <div>With a location on the pitch: {sp.coverage.withLocation}</div>
            {sp.coverage.withoutLocation > 0 ? (
              <div>Without a location, kept off the maps: {sp.coverage.withoutLocation}</div>
            ) : null}
            <div>With a tagged delivery target: {sp.coverage.withDeliveryTarget}</div>
            <div>With a tagged result: {sp.coverage.resultTagged}</div>
            {sp.coverage.resultNotTagged > 0 ? (
              <div>Result never tagged: {sp.coverage.resultNotTagged}</div>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Never guessed</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 text-[11px] text-muted-foreground">
            {gk.notTagged.map((n) => (
              <div key={n}>{n}</div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* ---------- analysis ---------- */}
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex justify-end">
          <SetPiecesPdfButton analysis={analysis} scopeLabel={`${sp.matches} played matches`} />
        </div>
        <div role="tablist" aria-label="Section" className="grid grid-cols-2 gap-1 rounded-xl border border-border/60 bg-muted/40 p-1">
          {([["set-pieces","Set pieces"],["goalkeeper","Goalkeeper hub"]] as const).map(([k,l]) => (
            <button key={k} role="tab" aria-selected={section===k} onClick={() => setSection(k)}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${section===k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              {l}
            </button>
          ))}
        </div>
        {section === "set-pieces" ? (<>
        {/* ===== set pieces ===== */}
        <Panel
          title="Set pieces for and against"
          source="tagged"
          note="Counted straight from the tagged restarts. A corner against us is a situation against us, not opponent analysis."
        >
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <Stat
              label="Corners won"
              value={fmt(sp.summary.cornersFor)}
              hint={`${fmt(sp.summary.cornersForPerMatch, 1)} per match`}
            />
            <Stat
              label="Corners conceded"
              value={fmt(sp.summary.cornersAgainst)}
              hint={`${fmt(sp.summary.cornersAgainstPerMatch, 1)} per match`}
            />
            <Stat label="Free kicks won" value={fmt(sp.summary.freeKicksFor)} />
            <Stat label="Free kicks conceded" value={fmt(sp.summary.freeKicksAgainst)} />
            <Stat label="Throw-ins" value={fmt(sp.summary.throwIns)} />
            <Stat label="Goal kicks" value={fmt(sp.summary.goalKicks)} />
            <Stat label="Penalties for" value={fmt(sp.summary.penaltiesFor)} />
            <Stat label="Penalties against" value={fmt(sp.summary.penaltiesAgainst)} />
            <Stat label="All restarts for us" value={fmt(sp.summary.setPiecesFor)} />
            <Stat label="All restarts against us" value={fmt(sp.summary.setPiecesAgainst)} />
          </div>
        </Panel>

        {(() => {
          const cf = sp.families.find((f) => f.key === "corner_for");
                    return (
            <>
              <Panel
                title="Attacking corners — delivery zones"
                source="derived"
                note="Every tagged delivery from the corner flag to its target, split by side and by Front / Centre / Back zone. Click a zone to isolate it."
              >
                <MultiMatchClipProvider roster={new Map()}>
                  <CornerTacticsBoard points={cf?.points ?? []} />
                </MultiMatchClipProvider>
              </Panel>
              <Panel
                title="Attacking free kicks — start, target and outcome"
                source="derived"
                note="Every free kick we took in the attacking half: where it was taken, the tagged target, and whether it was won, became a shot (on/off target, blocked) or a goal. Click any free kick to watch it."
              >
                <MultiMatchClipProvider roster={new Map()}>
                  <FreeKickBoard points={sp.families.find((f) => f.key === "free_kick_for")?.points ?? []} shots={analysis.threat?.shots ?? []} name={(id) => (id ? playerName(id) : "Unknown player")} />
                </MultiMatchClipProvider>
              </Panel>
              <Panel
                title="Set-piece contributors"
                source="derived"
                note="Our own players only. Deliverers: corners and free kicks taken, deliveries into the box, and deliveries followed by our shot or goal within 10 seconds. Finishers: shots, headers and goals from a set piece, and second balls won after our delivery."
              >
                <SetPieceTakers rows={analysis.contributors ?? []} name={playerName} />
              </Panel>
            </>
          );
        })()}

        {analysis.threat ? (
          <MultiMatchClipProvider roster={new Map()}>
            <Panel title="Set-piece shot map — attacking" source="derived" note="Where our set-piece shots came from, who took them, headers vs foot and xG.">
              <SetPieceShotMap data={analysis.threat} name={playerName} />
            </Panel>
            <Panel title="Why we concede from set pieces" source="derived" note="Opponent corners by landing zone with the goals that followed within 10 seconds, and every conceded set-piece goal with its video.">
              <SetPieceGoalsAgainst data={analysis.threat} corners={sp.families.find((f) => f.key === "corner_against")?.points ?? []} matchLabel={matchLabel} />
            </Panel>
          </MultiMatchClipProvider>
        ) : null}

        {/* family picker + maps */}
        {analysis?.follow ? <SetPieceFollowUpPanel data={analysis.follow} /> : null}

        <Panel
          title="Set-piece locations"
          source="tagged"
          note="Pick a family to see where those restarts happened and where they were delivered, when a target was tagged."
        >
          <div className="mb-3 flex flex-wrap gap-1.5">
            {sp.families.map((f) => (
              <Button
                key={f.key}
                size="sm"
                variant={f.key === family.key ? "default" : "outline"}
                onClick={() => setFamilyKey(f.key)}
                className="h-7 text-xs"
              >
                {f.label}
                <span className="ml-1 tabular-nums opacity-70">{f.totals.attempts}</span>
              </Button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-4">
            <Stat label="Tagged" value={fmt(family.totals.attempts)} />
            <Stat
              label="Result won"
              value={fmt(family.totals.successful)}
              hint={
                family.totals.accuracy == null
                  ? "No decided result"
                  : `${pct(family.totals.accuracy)} of decided`
              }
            />
            <Stat label="Result lost" value={fmt(family.totals.unsuccessful)} />
            <Stat label="Result not tagged" value={fmt(family.totals.undecided)} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium">Where the restart was taken</div>
              <SetPieceLocationMap
                points={family.points}
                emptyText="No restart in this family carries a tagged location."
              />
              <MapLegend items={RESULT_LEGEND} />
              {family.withoutLocation > 0 ? (
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {family.withoutLocation} without a location are not drawn.
                </div>
              ) : null}
            </div>
            <div>
              <div className="mb-2 text-xs font-medium">Delivery, where a target was tagged</div>
              <DeliveryMap
                points={family.points}
                emptyText="No restart in this family carries a tagged location."
              />
              <MapLegend items={DELIVERY_LEGEND} />
              <div className="mt-1 text-[11px] text-muted-foreground">
                Delivery type is not part of the taxonomy, so nothing is labelled inswinger,
                outswinger or short.
              </div>
            </div>
            <div>
              <div className="mb-2 text-xs font-medium">Third</div>
              <Bars rows={toBars(family.byThird)} />
            </div>
            <div>
              <div className="mb-2 text-xs font-medium">Lane</div>
              <Bars rows={toBars(family.byChannel)} />
            </div>
          </div>
        </Panel>

        {family.key === "corner_against" ? (
          <Panel
            title="Corner landing zones — against us"
            source="derived"
            note="Each corner is placed in a zone from its tagged delivery target only. Corners without a target are counted separately and never placed."
          >
            <CornerZonesMap
              data={cornerDeliveryZones(family.points, family.key === "corner_against")}
              defending={family.key === "corner_against"}
            />
          </Panel>
        ) : null}

        {/* set-piece shots */}
        <Panel
          title="Set-piece shots and goals"
          source="tagged"
          note="Only shots that carry a tagged set-piece phase. The link between a restart and a later shot is not stored, so it is never assumed."
        >
          {sp.shots.supported ? (
            <>
              <div className="grid gap-2 sm:grid-cols-3">
                <Stat label="Set-piece shots" value={fmt(sp.shots.taggedShots)} />
                <Stat label="Set-piece goals" value={fmt(sp.shots.taggedGoals)} />
                <Stat label="Shots with no phase tagged" value={fmt(sp.shots.shotsWithoutTag)} />
              </div>
              <div className="mt-3">
                <Bars rows={toBars(sp.shots.byPhase)} />
              </div>
            </>
          ) : (
            <Empty>
              No shot in this scope carries a set-piece phase, so set-piece conversion cannot be
              reported. Tag the phase on the shot to unlock it — {sp.shots.shotsWithoutTag} shots
              are otherwise ready.
            </Empty>
          )}
        </Panel>

        {/* defensive set pieces */}
        <Panel
          title="Set pieces against us"
          source="tagged"
          note="What we faced and what it cost. A conceded goal is attributed to a set piece only when that cause was tagged."
        >
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Corners faced" value={fmt(sp.defence.cornersAgainst)} />
            <Stat label="Free kicks faced" value={fmt(sp.defence.freeKicksAgainst)} />
            <Stat label="Throw-ins faced" value={fmt(sp.defence.throwInsAgainst)} />
            <Stat label="Penalties faced" value={fmt(sp.defence.penaltiesAgainst)} />
            <Stat
              label="Conceded from a set piece"
              value={fmt(sp.defence.concededFromSetPiece)}
              hint={`of ${sp.defence.concededGoals} conceded`}
            />
            <Stat label="Conceded from a penalty" value={fmt(sp.defence.concededFromPenalty)} />
          </div>
          {sp.defence.concededCauseNotTagged > 0 ? (
            <div className="mt-2 text-[11px] text-muted-foreground">
              {sp.defence.concededCauseNotTagged} conceded goals carry no tagged cause, so they are
              counted nowhere above. First contact and marking are not tagged either.
            </div>
          ) : null}
        </Panel>

        </>) : null}
        {section === "goalkeeper" ? (<>
        <Panel
          title="Shots against us on the goal frame"
          source="tagged"
          note="Each bubble is an opponent shot with a tagged placement, sized by the same xG model used everywhere. Shots without a placement are counted, never placed."
        >
          <MultiMatchClipProvider roster={new Map()}>
            <FacedGoalFrame data={gk.facedFrame} matchLabel={matchLabel} />
          </MultiMatchClipProvider>
        </Panel>
        <Panel
          title="Aerial dominance and sweeping"
          source="tagged"
          note="Where our keeper claimed or punched crosses and swept behind the line, from the tagged locations only."
        >
          <div className="grid gap-2 sm:grid-cols-5">
            <Stat label="Claims" value={fmt(gk.keeperWork.claims)} />
            <Stat label="Punches" value={fmt(gk.keeperWork.punches)} />
            <Stat label="Held, not punched" value={gk.keeperWork.claimShare == null ? "—" : pct(gk.keeperWork.claimShare)} />
            <Stat label="Sweeper actions" value={fmt(gk.keeperWork.sweeper)} />
            <Stat label="Penalty saves" value={fmt(gk.keeperWork.penaltySaves)} />
          </div>
          <div className="mt-4 max-w-md">
            <AerialDominanceMap aerial={gk.keeperWork.aerial} sweeper={gk.keeperWork.sweeperPoints} />
            {gk.keeperWork.aerialWithoutLocation > 0 ? (
              <div className="mt-1 text-[11px] text-muted-foreground">
                {gk.keeperWork.aerialWithoutLocation} claims/punches have no location and are not drawn.
              </div>
            ) : null}
          </div>
        </Panel>
        {/* ===== goalkeeper ===== */}
        <Panel
          title="Goalkeeper actions"
          source="tagged"
          note="Tagged keeper work. The event does not store who the keeper is, so keeper clearances are the clearances made by a squad goalkeeper."
        >
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Keeper actions" value={fmt(gk.actions.total)} />
            <Stat label="Saves" value={fmt(gk.actions.saves)} />
            <Stat label="Goal kicks" value={fmt(gk.actions.goalKicks)} />
            <Stat label="Keeper clearances" value={fmt(gk.actions.clearances)} />
            <Stat
              label="Shots faced (tagged)"
              value={gk.saves.shotsFaced == null ? "Not tagged" : fmt(gk.saves.shotsFaced)}
            />
            <Stat
              label="Save rate"
              value={gk.saves.keeperSaveRate == null ? "Not available" : pct(gk.saves.keeperSaveRate)}
              hint={
                gk.saves.keeperFaced === 0
                  ? "No saves or goals conceded tagged"
                  : `${gk.actions.saves} saves of ${gk.saves.keeperFaced} on target faced (saves + goals${gk.saves.ownGoalsExcluded ? `, ${gk.saves.ownGoalsExcluded} own goals excluded` : ""})`
              }
            />
          </div>
          <KeeperPlacement placement={gk.placement} />
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <Stat label="Saved shots xG" value={gk.saves.xg == null ? "Not available" : gk.saves.xg.toFixed(2)} hint="Pre-shot chance quality; not PSxG or goals prevented." />
            <Stat label="Saves with xG" value={`${gk.saves.xgKnown}/${gk.actions.saves}`} />
            <Stat label="Missing shot origin" value={fmt(gk.saves.xgUnknown)} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium">Save locations</div>
              <SaveMap
                points={gk.saves.points}
                emptyText="No save in this scope carries a tagged location."
              />
              <MapLegend items={SAVE_LEGEND} />
              {gk.saves.withoutLocation > 0 ? (
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {gk.saves.withoutLocation} saves have no location and are not drawn. Save
                  difficulty is not tagged, so no save is called easy or difficult.
                </div>
              ) : null}
            </div>
            <div>
              <div className="mb-2 text-xs font-medium">Action mix</div>
              <Bars rows={toBars(gk.actions.byType)} />
              <div className="mt-3 text-[11px] text-muted-foreground">
                Goals conceded in this scope: {gk.saves.goalsConceded}.
              </div>
            </div>
          </div>
        </Panel>

        <Panel
          title="Goalkeeper distribution"
          source="tagged"
          note="Measured from the two points the analyst tagged. A delivery with no end point is not classified at all, and the receiver is never inferred."
        >
          <div className="grid gap-2 sm:grid-cols-4">
            <Stat label="Deliveries" value={fmt(gk.distribution.all.totals.attempts)} />
            <Stat
              label="Measurable"
              value={fmt(
                gk.distribution.all.totals.attempts - gk.distribution.all.withoutTarget,
              )}
              hint={`${gk.distribution.all.withoutTarget} without a target`}
            />
            <Stat
              label="Average length"
              value={
                gk.distribution.all.averageLength == null
                  ? "Not available"
                  : fmt(gk.distribution.all.averageLength, 1)
              }
              hint="Normalized pitch units"
            />
            <Stat
              label="Completed"
              value={
                gk.distribution.all.totals.accuracy == null
                  ? "Not tagged"
                  : pct(gk.distribution.all.totals.accuracy)
              }
              hint={`${gk.distribution.all.totals.undecided} results not tagged`}
            />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <div>
              <div className="mb-2 text-xs font-medium">Length</div>
              <Bars rows={toBars(gk.distribution.all.byLength)} />
            </div>
            <div>
              <div className="mb-2 text-xs font-medium">Direction</div>
              <Bars rows={toBars(gk.distribution.all.byDirection)} />
            </div>
            <div>
              <div className="mb-2 text-xs font-medium">Target lane</div>
              <Bars rows={toBars(gk.distribution.all.byChannel)} />
            </div>
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium">Goal kicks</div>
              <DeliveryMap
                points={gk.distribution.goalKicks.points}
                emptyText="No goal kick carries a tagged location."
              />
              <MapLegend items={DELIVERY_LEGEND} />
            </div>
            <div>
              <div className="mb-2 text-xs font-medium">Keeper clearances</div>
              <DeliveryMap
                points={gk.distribution.clearances.points}
                emptyText="No clearance by a squad goalkeeper carries a tagged location."
              />
              <MapLegend items={DELIVERY_LEGEND} />
            </div>
          </div>
        </Panel>

        <Panel
          title="Goalkeeper in build-up"
          source="derived"
          note="Passes played by a player listed as a goalkeeper in the squad. Position comes from the squad list, never from the event."
        >
          {gk.buildUp.supported ? (
            <div className="grid gap-2 sm:grid-cols-3">
              <Stat label="Keeper passes" value={fmt(gk.buildUp.passes)} />
              <Stat label="Completed" value={fmt(gk.buildUp.completed)} />
              <Stat
                label="Completion"
                value={gk.buildUp.accuracy == null ? "Not tagged" : pct(gk.buildUp.accuracy)}
              />
            </div>
          ) : (
            <Empty>
              No squad player is listed as a goalkeeper, so keeper involvement in build-up cannot
              be separated from outfield passing.
            </Empty>
          )}
        </Panel>

        </>) : null}
        {section === "set-pieces" ? (<>
        {/* trend */}
        <Panel
          title="Match by match"
          source="derived"
          note="Same definitions in every row, so matches can be compared directly."
        >
          {sp.trends.length === 0 ? (
            <Empty>No match in this scope carries a tagged restart.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left">Match</th>
                    <th className="py-1 text-right">Corners for</th>
                    <th className="py-1 text-right">Corners against</th>
                    <th className="py-1 text-right">Free kicks</th>
                    <th className="py-1 text-right">Throw-ins</th>
                    <th className="py-1 text-right">Goal kicks</th>
                    <th className="py-1 text-right">SP shots</th>
                    <th className="py-1 text-right">SP goals</th>
                  </tr>
                </thead>
                <tbody>
                  {sp.trends.map((t) => (
                    <tr key={t.matchId} className="border-t border-border/50">
                      <td className="py-1.5">{matchLabel.get(t.matchId) ?? "Match"}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.cornersFor}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.cornersAgainst}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.freeKicksFor}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.throwIns}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.goalKicks}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.setPieceShots}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.setPieceGoals}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-2">
            <Badge variant="outline">Own team only</Badge>
          </div>
        </Panel>
        </>) : null}
      </div>
    </div>
  );
}

function KeeperPlacement({
  placement,
}: {
  placement: import("@/lib/team-set-pieces/analysis").TeamGoalkeepingAnalysis["placement"];
}) {
  const rows = ["top", "mid", "low"] as const;
  const cols = ["left", "center", "right"] as const;
  const rateText = (s: number, g: number) => (s + g ? `${Math.round((s / (s + g)) * 100)}%` : "—");
  const Breakdown = ({ title, items }: { title: string; items: { key: string; label: string; saves: number; goals: number }[] }) => (
    <div>
      <div className="mb-2 text-xs font-medium">{title}</div>
      <div className="space-y-1.5">
        {items.map((r) => (
          <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-md border px-2 py-1.5 text-xs">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="tabular-nums">
              <span className="text-emerald-600">{r.saves} saved</span> · <span className="text-red-600">{r.goals} goals</span> · <b>{rateText(r.saves, r.goals)}</b>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="mt-4 rounded-lg border p-3">
      <div className="mb-1 text-sm font-semibold">Where the keeper saves and concedes</div>
      <div className="mb-3 text-[11px] text-muted-foreground">
        From the tagged "Where on goal" of each save and goal conceded, seen from the shooter. Own goals are excluded.
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div>
          <div className="mb-2 text-xs font-medium">Goal frame — saved / conceded</div>
          <div className="grid grid-cols-3 gap-1 rounded-md border-4 border-b-0 border-foreground/70 p-1">
            {rows.flatMap((h) =>
              cols.map((sd) => {
                const c = placement.cells.find((x) => x.key === `${h}_${sd}`)!;
                const t = c.saves + c.goals;
                const bad = t > 0 && c.goals / t >= 0.5;
                return (
                  <div
                    key={c.key}
                    className={`rounded px-1 py-2 text-center text-[11px] ${t === 0 ? "bg-muted/40 text-muted-foreground" : bad ? "bg-red-500/15" : "bg-emerald-500/15"}`}
                  >
                    <div className="font-semibold tabular-nums">{c.saves} / {c.goals}</div>
                    <div className="text-[10px] text-muted-foreground">{rateText(c.saves, c.goals)}</div>
                  </div>
                );
              }),
            )}
          </div>
        </div>
        <Breakdown title="By height" items={placement.byHeight} />
        <Breakdown title="By side" items={placement.bySide} />
      </div>
      {placement.savesWithoutPlacement + placement.goalsWithoutPlacement > 0 ? (
        <div className="mt-2 text-[11px] text-muted-foreground">
          Without a tagged placement (not shown): {placement.savesWithoutPlacement} saves, {placement.goalsWithoutPlacement} goals. Tag "Where on goal" on every save and goal to complete this view.
        </div>
      ) : null}
    </div>
  );
}
