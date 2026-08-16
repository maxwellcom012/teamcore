// Live Analysis results — maps first. Every card answers a coach question
// visually; numeric tables are secondary support underneath.

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CHANNEL_LABELS,
  type LiveEventRow,
  type LiveSequenceRow,
} from "@/lib/live-analysis/taxonomy";
import { computeLiveResults, type ChannelRow, type ResultScope } from "@/lib/live-analysis/results";
import {
  attackingChannelCells,
  defensiveChannelCells,
  eventsOfType,
  playerImpacts,
  scopeEvents,
  scopeSequences,
} from "@/lib/live-analysis/map-data";
import { BuildUpRouteMap } from "./maps/build-up-route-map";
import { AttackingChannelMap, DefensiveChannelMap } from "./maps/channel-maps";
import { EventPointMap } from "./maps/event-point-map";
import { CoachOutput } from "./maps/coach-output";

function Stat({ label, value }: { label: string; value: string | number | null }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b py-1 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{value ?? "—"}</span>
    </div>
  );
}

function ChannelTable({ rows, title }: { rows: ChannelRow[]; title: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{title}</p>
      <div className="overflow-hidden rounded-md border">
        <table className="w-full text-xs">
          <thead className="bg-muted/50">
            <tr>
              <th className="p-1.5 text-left font-semibold">Channel</th>
              <th className="p-1.5 text-right font-semibold">Entries</th>
              <th className="p-1.5 text-right font-semibold">Chances</th>
              <th className="p-1.5 text-right font-semibold">Shots</th>
              <th className="p-1.5 text-right font-semibold">Goals</th>
              <th className="p-1.5 text-right font-semibold">%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.channel} className="border-t">
                <td className="p-1.5">{CHANNEL_LABELS[r.channel]}</td>
                <td className="p-1.5 text-right tabular-nums">{r.entries}</td>
                <td className="p-1.5 text-right tabular-nums">{r.chances}</td>
                <td className="p-1.5 text-right tabular-nums">{r.shots}</td>
                <td className="p-1.5 text-right tabular-nums">{r.goals}</td>
                <td className="p-1.5 text-right tabular-nums">{r.share ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const SCOPE_LABELS: Record<ResultScope, string> = {
  first_half: "1st Half",
  second_half: "2nd Half",
  full_match: "Full Match",
};

export function LiveResultsDashboard({
  events,
  sequences,
  playerLabel,
  playerName,
  defaultScope = "full_match",
}: {
  events: LiveEventRow[];
  sequences: LiveSequenceRow[];
  playerLabel: (id: string | null) => string;
  playerName?: (id: string | null) => string;
  defaultScope?: ResultScope;
}) {
  const [scope, setScope] = useState<ResultScope>(defaultScope);
  const nameOf = playerName ?? playerLabel;

  const r = useMemo(
    () => computeLiveResults(events, sequences, scope, playerLabel),
    [events, sequences, scope, playerLabel],
  );

  const scopedEvents = useMemo(() => scopeEvents(events, scope), [events, scope]);
  const scopedSequences = useMemo(() => scopeSequences(sequences, scope), [sequences, scope]);
  const attackCells = useMemo(
    () => attackingChannelCells(scopedEvents, scopedSequences),
    [scopedEvents, scopedSequences],
  );
  const defenceCells = useMemo(() => defensiveChannelCells(scopedEvents), [scopedEvents]);
  const impacts = useMemo(
    () => playerImpacts(scopedEvents, scopedSequences),
    [scopedEvents, scopedSequences],
  );

  const pressEvents = useMemo(() => eventsOfType(scopedEvents, "high_press"), [scopedEvents]);
  const midBlock = useMemo(() => eventsOfType(scopedEvents, "mid_block"), [scopedEvents]);
  const lowBlock = useMemo(() => eventsOfType(scopedEvents, "low_block"), [scopedEvents]);
  const directBalls = useMemo(() => eventsOfType(scopedEvents, "direct_ball"), [scopedEvents]);
  const secondBalls = useMemo(() => eventsOfType(scopedEvents, "second_ball"), [scopedEvents]);
  const boxEntries = useMemo(() => eventsOfType(scopedEvents, "box_entry"), [scopedEvents]);
  const transitions = useMemo(
    () => eventsOfType(scopedEvents, "attacking_transition"),
    [scopedEvents],
  );

  return (
    <div className="space-y-3">
      <Tabs value={scope} onValueChange={(v) => setScope(v as ResultScope)}>
        <TabsList>
          <TabsTrigger value="first_half">1st Half</TabsTrigger>
          <TabsTrigger value="second_half">2nd Half</TabsTrigger>
          <TabsTrigger value="full_match">Full Match</TabsTrigger>
        </TabsList>
      </Tabs>

      {r.totalEvents + r.totalSequences === 0 && (
        <p className="text-sm text-muted-foreground">
          No live events tagged in this period yet — maps appear as soon as you tag.
        </p>
      )}

      <CoachOutput
        scopeLabel={SCOPE_LABELS[scope]}
        attackCells={attackCells}
        defenceCells={defenceCells}
        sequences={scopedSequences}
        impacts={impacts}
        playerLabel={playerLabel}
        playerName={nameOf}
      />

      <BuildUpRouteMap
        sequences={scopedSequences}
        playerLabel={playerLabel}
        playerName={nameOf}
      />

      <div className="grid gap-3 xl:grid-cols-2">
        <AttackingChannelMap cells={attackCells} />
        <DefensiveChannelMap cells={defenceCells} />
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <EventPointMap
          title="Pressing Map"
          explanation="Where we pressed and what it produced — regains and forced turnovers versus presses that were played through."
          events={pressEvents}
          playerLabel={playerLabel}
          positiveLabel="Regain / forced error"
          negativeLabel="Press broken"
        />
        <EventPointMap
          title="Attacking Transitions"
          explanation="Where we won the ball and attacked immediately, and what the transition led to."
          events={transitions}
          playerLabel={playerLabel}
          positiveLabel="Progressed"
          negativeLabel="Lost"
        />
        <EventPointMap
          title="Mid Block"
          explanation="Our mid-block actions and whether they stopped the opponent's progression."
          events={midBlock}
          playerLabel={playerLabel}
          positiveLabel="Blocked / regained"
          negativeLabel="Played through"
        />
        <EventPointMap
          title="Low Block"
          explanation="Low-block defending near our box and the outcome of each action."
          events={lowBlock}
          playerLabel={playerLabel}
          positiveLabel="Cleared / stopped"
          negativeLabel="Conceded entry"
        />
        <EventPointMap
          title="Direct Balls"
          explanation="Long/direct balls in this period and whether we kept the ball after them."
          events={directBalls}
          playerLabel={playerLabel}
          positiveLabel="Retained"
          negativeLabel="Lost"
        />
        <EventPointMap
          title="Second Balls"
          explanation="The duels after direct balls and knock-downs — where they happened and who won them."
          events={secondBalls}
          playerLabel={playerLabel}
          positiveLabel="Second ball won"
          negativeLabel="Second ball lost"
        />
        <EventPointMap
          title="Box Entries"
          explanation="Every entry into the opposition box and what it produced."
          events={boxEntries}
          playerLabel={playerLabel}
          positiveLabel="Chance / shot"
          negativeLabel="No outcome"
        />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Our Attack</CardTitle>
          </CardHeader>
          <CardContent className="py-0 pb-3">
            <Stat label="Build-Ups" value={r.attack.buildUps} />
            <Stat label="Successful Build-Ups" value={r.attack.successfulBuildUps} />
            <Stat
              label="Progression %"
              value={r.attack.progressionPct === null ? null : `${r.attack.progressionPct}%`}
            />
            <Stat label="Final Third Entries" value={r.attack.finalThirdEntries} />
            <Stat label="Box Entries" value={r.attack.boxEntries} />
            <Stat label="Chances Created" value={r.attack.chances} />
            <Stat label="Shots" value={r.attack.shots} />
            <Stat label="Goals" value={r.attack.goals} />
            <Stat label="Build-Up Losses" value={r.attack.losses} />
            <Stat label="Main Breakdown" value={r.attack.mainBreakdown} />
            <Stat label="Most Successful Route" value={r.attack.bestRoute} />
            <Stat label="Most Frequent Route" value={r.attack.mostFrequentRoute} />
            <Stat label="Most Common Combination" value={r.attack.mostCommonCombination} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Our Defence</CardTitle>
          </CardHeader>
          <CardContent className="py-0 pb-3">
            <Stat label="High Press Attempts" value={r.defence.highPress} />
            <Stat label="Press Regains" value={r.defence.pressRegains} />
            <Stat label="Forced Long Balls" value={r.defence.forcedLongBalls} />
            <Stat
              label="Press Success %"
              value={r.defence.pressSuccessPct === null ? null : `${r.defence.pressSuccessPct}%`}
            />
            <Stat label="Mid Block Actions" value={r.defence.midBlock} />
            <Stat label="Low Block Actions" value={r.defence.lowBlock} />
            <Stat label="Direct Balls" value={r.defence.directBalls} />
            <Stat label="Second Balls Won" value={r.defence.secondBallsWon} />
            <Stat label="Second Balls Lost" value={r.defence.secondBallsLost} />
            <Stat label="Opponent Entries" value={r.defence.opponentEntries} />
            <Stat label="Opponent Chances" value={r.defence.opponentChances} />
            <Stat label="Opponent Shots" value={r.defence.opponentShots} />
            <Stat label="Opponent Goals" value={r.defence.opponentGoals} />
            <Stat
              label="Main Defensive Problem"
              value={r.defence.mainProblem ? CHANNEL_LABELS[r.defence.mainProblem] : null}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Channels (numeric)</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 pb-3 md:grid-cols-2">
          <ChannelTable rows={r.channelsFor} title="Our attack" />
          <ChannelTable rows={r.channelsAgainst} title="Opponent attacks against us" />
        </CardContent>
      </Card>
    </div>
  );
}
