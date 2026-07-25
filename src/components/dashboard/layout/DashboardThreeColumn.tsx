// DashboardThreeColumn — shared three-column responsive grid.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface DashboardThreeColumnProps {
  children: ReactNode;
  className?: string;
}

export function DashboardThreeColumn({
  children,
  className,
}: DashboardThreeColumnProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
}
