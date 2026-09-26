// Who moves the ball forward — per-player passing contribution, our team only.
// Progression / entries count only completed passes with both ends tagged.

import { useState } from "react";
import type { PlayerPassingRow } from "@/lib/team-passing";
import type { NetworkPlayer } from "./pass-network-map";
import { Empty, pct } from "./passing-primitives";

type SortKey = "attempts" | "accuracy" | "progressive" | "finalThirdEntries" | "boxEntries" | "keyPasses";

const COLS: { key: SortKey; label: string }[] = [
  { key: "attempts", label: "Passes" },
  { key: "accuracy", label: "Compl." },
  { key: "progressive", label: "Prog." },
  { key: "finalThirdEntries", label: "Final 3rd" },
  { key: "boxEntries", label: "Into box" },
  { key: "keyPasses", label: "Key" },
];

export function PlayerPassingTable({
  rows,
  roster,
}: {
  rows: readonly PlayerPassingRow[];
  roster: Map<string, NetworkPlayer>;
}) {
  const [sort, setSort] = useState<SortKey>("progressive");
  const [all, setAll] = useState(false);
  if (rows.length === 0) return <Empty>No pass has a tagged passer yet.</Empty>;
  const sorted = [...rows].sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const max = Math.max(...rows.map((r) => (r[sort] as number | null) ?? 0), 1);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-xs">
        <thead>
          <tr className="border-b border-border/60 text-muted-foreground">
            <th className="py-2 text-left font-medium">Player</th>
            {COLS.map((c) => (
              <th key={c.key} className="py-2 text-right font-medium">
                <button
                  type="button"
                  onClick={() => setSort(c.key)}
                  className={sort === c.key ? "text-foreground underline" : "hover:text-foreground"}
                >
                  {c.label}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(all ? sorted : sorted.slice(0, 12)).map((r) => {
            const p = roster.get(r.playerId);
            const v = (r[sort] as number | null) ?? 0;
            return (
              <tr key={r.playerId} className="border-b border-border/30 last:border-0">
                <td className="py-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-6 text-right tabular-nums text-muted-foreground">
                      {p?.jersey ?? ""}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{p?.name ?? "Unknown"}</div>
                      <div className="mt-0.5 h-1 w-full rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary/70"
                          style={{ width: `${(v / max) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </td>
                {COLS.map((c) => (
                  <td
                    key={c.key}
                    className={`py-1.5 text-right tabular-nums ${sort === c.key ? "font-semibold" : ""}`}
                  >
                    {c.key === "accuracy" ? pct(r.accuracy) : (r[c.key] as number)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {sorted.length > 12 ? (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="mt-2 text-xs text-primary hover:underline"
        >
          {all ? "Show top 12" : `Show all ${sorted.length} players`}
        </button>
      ) : null}
    </div>
  );
}
