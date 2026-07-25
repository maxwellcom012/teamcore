import * as React from "react";
import { cn } from "@/lib/utils";

export interface ReportEmptyStateProps {
  title?: string;
  message?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

export function ReportEmptyState({
  title,
  message,
  className,
  children,
}: ReportEmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed bg-muted/30 p-6 text-center",
        className
      )}
    >
      {title ? (
        <div className="text-sm font-medium">{title}</div>
      ) : null}
      {message ? (
        <div className="text-sm text-muted-foreground">{message}</div>
      ) : null}
      {children}
    </div>
  );
}
