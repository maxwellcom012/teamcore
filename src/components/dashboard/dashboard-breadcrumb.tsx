// DashboardBreadcrumb — displays the current dashboard location.
// Presentation only. No routing.

import { cn } from "@/lib/utils";
import {
  getDashboardPageDescriptor,
  type DashboardPageType,
} from "./dashboard-page-factory";

export type DashboardBreadcrumbProps = {
  page: DashboardPageType;
  root?: string;
  className?: string;
};

export function DashboardBreadcrumb({
  page,
  root = "Dashboard",
  className,
}: DashboardBreadcrumbProps) {
  const descriptor = getDashboardPageDescriptor(page);
  return (
    <nav
      aria-label="Breadcrumb"
      className={cn(
        "flex items-center gap-1 text-sm text-muted-foreground",
        className,
      )}
    >
      <span>{root}</span>
      <span aria-hidden="true" className="px-1">
        /
      </span>
      <span className="font-medium text-foreground">{descriptor.label}</span>
    </nav>
  );
}
