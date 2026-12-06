// Set-piece contributors — presentation only; rows from analyseSetPieceContributors().
import { useState } from "react";
import type { SetPieceContributor } from "@/lib/team-game-flow";
import { Empty } from "@/components/team-passing/passing-primitives";

type View = "deliverers" | "finishers";

export function SetPieceTakers({ rows, name }: { rows: SetPieceContributor[]; name: (id: string) => string }) {
  const [view, setView] = useState<View>("deliverers");
  const list = view === "deliverers"
    ? rows.filter((r) => r.corners + r.freeKicks > 0).sort((a, b) => b.goalsCreated - a.goalsCreated || b.shotsCreated - a.shotsCreated || b.intoBox - a.intoBox)
    : rows.filter((r) => r.shots + r.secondBallsWon + r.secondBallsLost > 0).sort((a, b) => b.goals - a.goals || b.shots - a.shots || b.secondBallsWon - a.secondBallsWon);
  const tabs: [View, string][] = [["deliverers", "Deliverers"], ["finishers", "Finishers & second balls"]];
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" className="flex gap-1">
        {tabs.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)}
            className={`rounded-md px-3 py-1 text-xs font-medium ${view === k ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{l}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty>{view === "deliverers" ? "No corner or free kick carries a taker." : "No set-piece shot or second ball is tagged yet."}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr className="border-b border-border/60 text-right">
                <th className="py-2 text-left font-medium">#</th>
                <th className="py-2 text-left font-medium">Player</th>
                {view === "deliverers" ? (<>
                  <th className="py-2 font-medium">Corners</th>
                  <th className="py-2 font-medium">Free kicks</th>
                  <th className="py-2 font-medium">Into box</th>
                  <th className="py-2 font-medium">Led to shot</th>
                  <th className="py-2 font-medium">Led to goal</th>
                </>) : (<>
                  <th className="py-2 font-medium">Shots</th>
                  <th className="py-2 font-medium">Headers</th>
                  <th className="py-2 font-medium">Goals</th>
                  <th className="py-2 font-medium">xG</th>
                  <th className="py-2 font-medium">2nd balls won / lost</th>
                </>)}
              </tr>
            </thead>
            <tbody>
              {list.slice(0, 12).map((r, i) => (
                <tr key={r.playerId} className="border-b border-border/30 text-right tabular-nums">
                  <td className="py-2 text-left text-muted-foreground">{i + 1}</td>
                  <td className="py-2 text-left font-medium">{name(r.playerId)}</td>
                  {view === "deliverers" ? (<>
                    <td className="py-2">{r.corners}</td>
                    <td className="py-2">{r.freeKicks}</td>
                    <td className="py-2">{r.intoBox}</td>
                    <td className="py-2">{r.shotsCreated}</td>
                    <td className="py-2 font-semibold">{r.goalsCreated}</td>
                  </>) : (<>
                    <td className="py-2">{r.shots}</td>
                    <td className="py-2">{r.headers}</td>
                    <td className="py-2 font-semibold">{r.goals}</td>
                    <td className="py-2">{r.xg.toFixed(2)}</td>
                    <td className="py-2">{r.secondBallsWon} / {r.secondBallsLost}</td>
                  </>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
