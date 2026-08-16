// Coach-focused tactical output: a half-time / full-time briefing built only
// from what was tagged in this live session. No generic text, no invented data.

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CHANNEL_LABELS } from "@/lib/live-analysis/taxonomy";
import {
  dangerScore,
  topChannel,
  type ChannelCell,
  type PlayerImpact,
} from "@/lib/live-analysis/map-data";
import { isSuccessfulSequence, type BuildUpSequence } from "@/lib/live-analysis/sequence-passes";

export function CoachOutput({
  scopeLabel,
  attackCells,
  defenceCells,
  sequences,
  impacts,
  playerLabel,
  playerName,
}: {
  scopeLabel: string;
  attackCells: ChannelCell[];
  defenceCells: ChannelCell[];
  sequences: BuildUpSequence[];
  impacts: PlayerImpact[];
  playerLabel: (id: string | null) => string;
  playerName: (id: string | null) => string;
}) {
  const buildUps = sequences.length;
  const ok = sequences.filter((s) => isSuccessfulSequence(s.outcome)).length;
  const bestAttackLane =
    topChannel(attackCells, dangerScore) ?? topChannel(attackCells, (c) => c.entries);
  const problemLane =
    topChannel(defenceCells, dangerScore) ?? topChannel(defenceCells, (c) => c.entries);

  const keyPlayers = impacts
    .slice()
    .sort((a, b) => b.progressions + b.pressRegains - (a.progressions + a.pressRegains))
    .filter((p) => p.progressions + p.pressRegains > 0)
    .slice(0, 3);
  const strugglers = impacts
    .slice()
    .sort((a, b) => b.losses + b.defensiveProblems - (a.losses + a.defensiveProblems))
    .filter((p) => p.losses + p.defensiveProblems > 0)
    .slice(0, 3);

  const working: string[] = [];
  const notWorking: string[] = [];
  const adjust: string[] = [];

  if (buildUps > 0) {
    const pct = Math.round((ok / buildUps) * 100);
    (pct >= 50 ? working : notWorking).push(
      `Build-up progressed in ${ok} of ${buildUps} attempts (${pct}%).`,
    );
    if (pct < 50) adjust.push("Add a spare man in the first line to beat the first press.");
  }
  if (bestAttackLane && bestAttackLane.entries > 0) {
    working.push(
      `${CHANNEL_LABELS[bestAttackLane.channel]} produced the most danger (${bestAttackLane.boxEntries} box entries, ${bestAttackLane.shots} shots).`,
    );
    adjust.push(`Load ${CHANNEL_LABELS[bestAttackLane.channel]} again after the restart.`);
  }
  if (problemLane && problemLane.entries > 0) {
    notWorking.push(
      `Opponent kept coming through ${CHANNEL_LABELS[problemLane.channel]} (${problemLane.entries} attacks, ${problemLane.shots} shots).`,
    );
    adjust.push(`Double up defensively in ${CHANNEL_LABELS[problemLane.channel]}.`);
  }
  for (const p of keyPlayers) {
    working.push(
      `${playerLabel(p.playerId)} ${playerName(p.playerId)}: ${p.progressions} progressions, ${p.pressRegains} press regains.`,
    );
  }
  for (const p of strugglers) {
    notWorking.push(
      `${playerLabel(p.playerId)} ${playerName(p.playerId)}: ${p.losses} losses, ${p.defensiveProblems} actions in situations against us.`,
    );
  }

  const empty = working.length === 0 && notWorking.length === 0;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm">Coach briefing</CardTitle>
        <Badge variant="secondary">{scopeLabel}</Badge>
      </CardHeader>
      <CardContent className="grid gap-3 pb-3 text-sm md:grid-cols-3">
        {empty ? (
          <p className="text-muted-foreground md:col-span-3">
            Tag build-ups and defensive actions to generate the briefing.
          </p>
        ) : (
          <>
            <Section title="What worked" items={working} tone="text-emerald-600" />
            <Section title="What did not work" items={notWorking} tone="text-destructive" />
            <Section title="Adjustments" items={adjust} tone="text-foreground" />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Section({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  return (
    <div className="space-y-1">
      <p className={`text-xs font-bold uppercase tracking-wide ${tone}`}>{title}</p>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">—</p>
      ) : (
        items.map((i) => (
          <p key={i} className="text-xs leading-snug">
            • {i}
          </p>
        ))
      )}
    </div>
  );
}
