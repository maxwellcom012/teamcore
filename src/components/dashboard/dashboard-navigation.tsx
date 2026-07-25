// DashboardNavigation — pure presentational navigation. No routing library,
// no state. Emits onNavigate(page) when a nav item is clicked.

import { cn } from "@/lib/utils";
import {
  DASHBOARD_PAGE_ORDER,
  DASHBOARD_PAGE_REGISTRY,
  type DashboardPageType,
} from "./dashboard-page-factory";

export type DashboardNavigationProps = {
  current: DashboardPageType;
  onNavigate: (page: DashboardPageType) => void;
  className?: string;
  orientation?: "vertical" | "horizontal";
};

export function DashboardNavigation({
  current,
  onNavigate,
  className,
  orientation = "vertical",
}: DashboardNavigationProps) {
  return (
    <nav
      aria-label="Dashboard navigation"
      className={cn(
        "flex gap-1",
        orientation === "vertical" ? "flex-col" : "flex-row flex-wrap",
        className,
      )}
    >
      {DASHBOARD_PAGE_ORDER.map((type) => {
        const descriptor = DASHBOARD_PAGE_REGISTRY[type];
        const active = type === current;
        return (
          <button
            key={type}
            type="button"
            onClick={() => onNavigate(type)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "text-left rounded-md px-3 py-2 text-sm transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {descriptor.label}
          </button>
        );
      })}
    </nav>
  );
}
