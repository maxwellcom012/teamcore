// Responsive grid of MetricCard-like children. Layout only.
import type { ReactNode } from "react";

export interface MetricGridProps {
  children: ReactNode;
  columns?: 2 | 3 | 4;
  className?: string;
}

const COLS: Record<NonNullable<MetricGridProps["columns"]>, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};

export function MetricGrid({
  children,
  columns = 3,
  className,
}: MetricGridProps) {
  return (
    <div
      className={`grid grid-cols-1 gap-3 ${COLS[columns]} ${className ?? ""}`}
    >
      {children}
    </div>
  );
}
