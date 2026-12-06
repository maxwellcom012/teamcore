// Set-piece takers leaderboard — presentation only; rows from setPieceTakers().
import type { TakerRow } from "@/lib/team-set-pieces/corner-tactics";
import { Empty } from "@/components/team-passing/passing-primitives";

export function SetPieceTakers({ rows, name }: { rows: TakerRow[]; name: (id: string) => string }) {
  if (rows.length === 0) return <Empty>No corner or free kick carries a taker.</Empty>;
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-xs">
        <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
          <tr className="border-b border-border/60">
            <th className="py-2 text-left font-medium">#</th>
            <th className="py-2 text-left font-medium">Player</th>
            <th className="py-2 text-right font-medium">Corners (won)</th>
            <th className="py-2 text-right font-medium">Free kicks (won)</th>
            <th className="py-2 pl-3 text-left font-medium">Volume</th>
            <th className="py-2 text-right font-medium">Success</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 10).map((r, i) => (
            <tr key={r.playerId} className="border-b border-border/30">
              <td className="py-2 tabular-nums text-muted-foreground">{i + 1}</td>
              <td className="py-2 font-medium">{name(r.playerId)}</td>
              <td className="py-2 text-right tabular-nums">{r.corners} <span className="text-muted-foreground">({r.cornersWon})</span></td>
              <td className="py-2 text-right tabular-nums">{r.freeKicks} <span className="text-muted-foreground">({r.freeKicksWon})</span></td>
              <td className="py-2 pl-3">
                <div className="flex h-2 w-28 overflow-hidden rounded-full bg-muted">
                  <div style={{ width: `${(r.corners / max) * 100}%` }} className="bg-sky-400" />
                  <div style={{ width: `${(r.freeKicks / max) * 100}%` }} className="bg-violet-400" />
                </div>
              </td>
              <td className="py-2 text-right tabular-nums font-semibold">{r.successRate == null ? "—" : `${r.successRate.toFixed(0)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Counts restarts tagged with a pitch location. Ranked by successful deliveries. Success = won ÷ deliveries with a tagged result. Blue bar: corners · violet: free kicks.
      </p>
    </div>
  );
}
