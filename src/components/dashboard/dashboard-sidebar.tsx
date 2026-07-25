// DashboardSidebar — static sidebar shell wrapping DashboardNavigation.
// Presentation only. No logic.

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  DashboardNavigation,
  type DashboardNavigationProps,
} from "./dashboard-navigation";

export type DashboardSidebarProps = DashboardNavigationProps & {
  title?: string;
  footer?: ReactNode;
};

export function DashboardSidebar({
  title = "Dashboard",
  footer,
  className,
  ...navProps
}: DashboardSidebarProps) {
  return (
    <aside
      className={cn(
        "flex w-56 shrink-0 flex-col gap-3 border-r bg-background p-3",
        className,
      )}
    >
      <div className="px-2 pt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      <DashboardNavigation {...navProps} />
      {footer ? <div className="mt-auto pt-3">{footer}</div> : null}
    </aside>
  );
}
