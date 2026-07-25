// Presentational empty-state block. No logic, no data derivation.
import type { ReactNode } from "react";

export interface EmptyStateProps {
  title?: string;
  message?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  message = "No data available.",
  icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={
        "flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border/60 px-4 py-6 text-center " +
        (className ?? "")
      }
    >
      {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      {title ? <p className="text-sm font-medium">{title}</p> : null}
      <p className="text-xs text-muted-foreground">{message}</p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
