// Presentational table for timeline-style rows. Rows are provided by the caller.
import type { ReactNode } from "react";
import { EmptyState } from "./EmptyState";

export interface TimelineTableColumn {
  key: string;
  header: string;
  className?: string;
}

export interface TimelineTableRow {
  id: string;
  cells: Record<string, ReactNode>;
}

export interface TimelineTableProps {
  columns: TimelineTableColumn[];
  rows: TimelineTableRow[];
  emptyMessage?: string;
  className?: string;
}

export function TimelineTable({ columns, rows, emptyMessage, className }: TimelineTableProps) {
  if (rows.length === 0) {
    return <EmptyState message={emptyMessage ?? "No entries."} />;
  }
  return (
    <div className={"w-full overflow-x-auto " + (className ?? "")}>
      <table className="w-full min-w-[360px] text-sm sm:min-w-[420px]">
        <thead>
          <tr className="border-b border-border/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
            {columns.map((c) => (
              <th key={c.key} className={"py-2 pr-3 font-medium " + (c.className ?? "")}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-border/40 last:border-0">
              {columns.map((c) => (
                <td key={c.key} className={"py-2 pr-3 align-top " + (c.className ?? "")}>
                  {r.cells[c.key] ?? null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
