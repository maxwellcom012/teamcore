// Presentation only — every number comes from @/lib/team-game-flow.
import type {
  FlankBalance,
  GameFlowAnalysis,
  SetPieceFollowUp,
} from "@/lib/team-game-flow";
import { SET_PIECE_FOLLOW_SECONDS } from "@/lib/team-game-flow";
import {
  Empty,
  Panel,
  PitchFrame,
  Stat,
  fmt,
  pct,
  px,
  py,
} from "@/components/team-passing/passing-primitives";

const MIN_SAMPLE = 5;

function ratio(n: number, d: number): number | null {
  return d > 0 ? Math.round((n / d) * 1000) / 10 : null;
}

// ---------- 1. 15-minute periods + game state ----------

export function GameFlowPanel({ flow }: { flow: GameFlowAnalysis }) {
  const total = flow.bins.reduce((s, b) => s + b.shotsFor + b.shotsAgainst + b.losses, 0);
  const max = Math.max(1, ...flow.bins.map((b) => Math.max(b.shotsFor, b.shotsAgainst)));
  const maxLoss = Math.max(1, ...flow.bins.map((b) => b.losses));
  return (
    <Panel
      title="When it happens — 15-minute periods"
      source="derived"
      note="Our shots (gold) against shots conceded (red) per period, with our ball losses below. A late drop in our shots or a rise in shots against points to fatigue or loss of control."
    >
      {total < MIN_SAMPLE ? (
        <Empty>Not enough timed events for a reliable picture yet.</Empty>
      ) : (
        <>
          <div className="overflow-x-auto">
            <div className="grid min-w-[480px] grid-cols-7 gap-2">
              {flow.bins.map((b) => (
                <div key={b.key} className="flex flex-col items-center gap-1">
                  <div className="flex h-32 w-full items-end justify-center gap-1">
                    <div
                      className="w-1/3 rounded-t bg-primary"
                      style={{ height: `${(b.shotsFor / max) * 100}%` }}
                      title={`${b.shotsFor} shots, ${b.xgFor} xG`}
                    />
                    <div
                      className="w-1/3 rounded-t bg-destructive"
                      style={{ height: `${(b.shotsAgainst / max) * 100}%` }}
                      title={`${b.shotsAgainst} shots against`}
                    />
                  </div>
                  <div className="text-[11px] font-semibold tabular-nums">
                    <span className="text-primary">{b.shotsFor}</span>
                    <span className="text-muted-foreground"> / </span>
                    <span className="text-destructive">{b.shotsAgainst}</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground tabular-nums">
                    xG {fmt(b.xgFor, 2)}
                  </div>
                  <div className="text-[10px] text-muted-foreground tabular-nums">
                    Goals {b.goalsFor}–{b.goalsAgainst}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded bg-muted">
                    <div
                      className="h-full bg-warning"
                      style={{ width: `${(b.losses / maxLoss) * 100}%` }}
                    />
                  </div>
                  <div className="text-[10px] tabular-nums">{b.losses} lost</div>
                  <div className="text-[11px] font-medium">{b.label}′</div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span>
              <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-primary" />
              Our shots
            </span>
            <span>
              <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-destructive" />
              Shots against
            </span>
            <span>
              <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-warning" />
              Ball losses
            </span>
            {flow.untimed > 0 ? <span>{flow.untimed} events with an invalid minute left out</span> : null}
          </div>
        </>
      )}

      <div className="mt-5">
        <div className="mb-2 text-sm font-semibold">By scoreline</div>
        <p className="mb-2 text-[11px] text-muted-foreground">
          Scoreline rebuilt from tagged goals in time order. Rates per 10 minutes spent in each
          state; under 10 minutes shows “—”.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-sm">
            <thead className="text-[11px] uppercase text-muted-foreground">
              <tr className="text-left">
                <th className="py-1.5">State</th>
                <th className="py-1.5 text-right">Minutes</th>
                <th className="py-1.5 text-right">Shots /10′</th>
                <th className="py-1.5 text-right">xG /10′</th>
                <th className="py-1.5 text-right">Shots against /10′</th>
                <th className="py-1.5 text-right">Losses /10′</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {flow.states.map((s) => (
                <tr key={s.state} className="border-t border-border/60">
                  <td className="py-1.5 font-medium">{s.label}</td>
                  <td className="py-1.5 text-right">{s.minutes}</td>
                  <td className="py-1.5 text-right">{fmt(s.shotsForPer10, 2)}</td>
                  <td className="py-1.5 text-right">{fmt(s.xgForPer10, 2)}</td>
                  <td className="py-1.5 text-right">{fmt(s.shotsAgainstPer10, 2)}</td>
                  <td className="py-1.5 text-right">{fmt(s.lossesPer10, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Panel>
  );
}

// ---------- 2. flank balance ----------

export function FlankBalancePanel({ balance }: { balance: FlankBalance }) {
  const total = balance.rows.reduce((s, r) => s + r.attacks + r.losses, 0);
  const max = Math.max(1, ...balance.rows.map((r) => Math.max(r.attacks, r.losses)));
  return (
    <Panel
      title="Flank balance — where we attack vs where we lose it"
      source="derived"
      note="Left: our final-third entries and shots per lane. Right: our ball losses from the same lane, with the own-half (dangerous) part in red. A lane we attack a lot but also lose a lot in is where we get exposed."
    >
      {total < MIN_SAMPLE ? (
        <Empty>Not enough located actions yet.</Empty>
      ) : (
        <div className="flex flex-col gap-2">
          {balance.rows.map((r) => (
            <div
              key={r.channel}
              className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-[11px]"
            >
              <div className="flex items-center justify-end gap-2">
                <span className="tabular-nums">
                  {r.attacks} <span className="text-muted-foreground">({r.shots} shots)</span>
                </span>
                <div className="h-4 w-3/5 overflow-hidden rounded bg-muted">
                  <div
                    className="ml-auto h-full bg-primary"
                    style={{ width: `${(r.attacks / max) * 100}%` }}
                  />
                </div>
              </div>
              <div className="w-24 text-center font-medium sm:w-32">{r.label}</div>
              <div className="flex items-center gap-2">
                <div className="relative h-4 w-3/5 overflow-hidden rounded bg-muted">
                  <div
                    className="absolute inset-y-0 left-0 bg-warning"
                    style={{ width: `${(r.losses / max) * 100}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 bg-destructive"
                    style={{ width: `${(r.ownHalfLosses / max) * 100}%` }}
                  />
                </div>
                <span className="tabular-nums">
                  {r.losses}{" "}
                  <span className="text-muted-foreground">({r.ownHalfLosses} own half)</span>
                </span>
              </div>
            </div>
          ))}
          <div className="mt-1 grid grid-cols-[1fr_auto_1fr] text-[11px] text-muted-foreground">
            <span className="text-right">Attacks →</span>
            <span className="w-24 sm:w-32" />
            <span>← Losses</span>
          </div>
          {balance.withoutLocation > 0 ? (
            <p className="text-[11px] text-muted-foreground">
              {balance.withoutLocation} actions without a location are left out.
            </p>
          ) : null}
        </div>
      )}
    </Panel>
  );
}

// ---------- 3. set-piece follow-up ----------

export function SetPieceFollowUpPanel({ data }: { data: SetPieceFollowUp }) {
  return (
    <Panel
      title="What happens after the set piece"
      source="derived"
      note={`Corners and free kicks followed by a shot from the taking side within ${SET_PIECE_FOLLOW_SECONDS} seconds in the same half. The map shows where our deliveries landed.`}
    >
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Ours → shot"
          value={pct(ratio(data.forShots, data.forTaken))}
          hint={`${data.forShots} of ${data.forTaken} · ${data.forGoals} goals`}
        />
        <Stat
          label="Against → shot"
          value={pct(ratio(data.againstShots, data.againstTaken))}
          hint={`${data.againstShots} of ${data.againstTaken} · ${data.againstGoals} goals`}
        />
        <Stat label="Deliveries mapped" value={fmt(data.deliveries.length)} />
        <Stat
          label="No delivery point"
          value={fmt(data.withoutDelivery)}
          hint="Older tags — not estimated"
        />
      </div>
      <div className="mt-3">
        {data.deliveries.length === 0 ? (
          <Empty>No deliveries with an end point tagged yet.</Empty>
        ) : (
          <PitchFrame>
            {data.deliveries.map((d) => (
              <circle
                key={d.id}
                cx={px(d.x)}
                cy={py(d.y)}
                r={d.ledToGoal ? 2.4 : 1.8}
                fill={
                  d.ledToGoal
                    ? "var(--success)"
                    : d.ledToShot
                      ? "var(--primary)"
                      : "var(--pitch-ink)"
                }
                fillOpacity={d.ledToShot ? 0.95 : 0.45}
                stroke="var(--pitch-surface)"
                strokeWidth={0.3}
              >
                <title>
                  {d.kind === "corner" ? "Corner" : "Free kick"} —{" "}
                  {d.ledToGoal ? "goal" : d.ledToShot ? "shot" : "no shot"}
                </title>
              </circle>
            ))}
          </PitchFrame>
        )}
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
          <span>● Goal (green)</span>
          <span>● Shot (gold)</span>
          <span>● No shot (light)</span>
          {data.untimed > 0 ? <span>{data.untimed} set pieces without a valid time left out</span> : null}
        </div>
      </div>
    </Panel>
  );
}
