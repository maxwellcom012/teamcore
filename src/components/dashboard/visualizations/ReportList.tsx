// Presentational list of report entries. Data is supplied by the caller.
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "./EmptyState";

export interface ReportListItem {
  id: string;
  title: string;
  badge?: string;
  description?: string;
  meta?: ReactNode;
}

export interface ReportListProps {
  items: ReportListItem[];
  emptyMessage?: string;
  className?: string;
}

export function ReportList({
  items,
  emptyMessage,
  className,
}: ReportListProps) {
  if (items.length === 0) {
    return <EmptyState message={emptyMessage ?? "No reports available."} />;
  }
  return (
    <ul className={"flex flex-col divide-y divide-border " + (className ?? "")}>
      {items.map((it) => (
        <li
          key={it.id}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{it.title}</p>
            {it.description ? (
              <p className="truncate text-xs text-muted-foreground">
                {it.description}
              </p>
            ) : null}
            {it.meta ? (
              <div className="text-xs text-muted-foreground">{it.meta}</div>
            ) : null}
          </div>
          {it.badge ? (
            <Badge variant="secondary" className="shrink-0 font-mono">
              {it.badge}
            </Badge>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
