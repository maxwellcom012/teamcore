// Presentational metric tile. All values are supplied by the caller.
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";

export interface MetricCardProps {
  label: string;
  value: ReactNode;
  hint?: string;
  badge?: string;
  className?: string;
}

export function MetricCard({
  label,
  value,
  hint,
  badge,
  className,
}: MetricCardProps) {
  return (
    <div
      className={
        "flex flex-col gap-1 rounded-md border border-border/60 bg-card p-3 " +
        (className ?? "")
      }
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs text-muted-foreground">{label}</p>
        {badge ? (
          <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">
            {badge}
          </Badge>
        ) : null}
      </div>
      <p className="truncate text-lg font-semibold">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
