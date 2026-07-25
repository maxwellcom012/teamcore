// DashboardTwoColumn — shared two-column responsive grid used for
// side-by-side comparisons and split layouts.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface DashboardTwoColumnProps {
  children: ReactNode;
  className?: string;
}

export function DashboardTwoColumn({
  children,
  className,
}: DashboardTwoColumnProps) {
  return (
    <div className={cn("grid grid-cols-1 gap-4 lg:grid-cols-2", className)}>
      {children}
    </div>
  );
}
