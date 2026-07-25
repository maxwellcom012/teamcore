// Sub-navigation for the Statistics area. Renders Overview / Team /
// Players / Comparison links using the existing design system.

import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const TABS: Array<{
  to:
    | "/matches/statistics"
    | "/matches/statistics/team"
    | "/players/compare"
    | "/players/scouting";
  label: string;
  exact: boolean;
}> = [
  { to: "/matches/statistics", label: "Overview", exact: true },
  { to: "/matches/statistics/team", label: "Team", exact: true },
  { to: "/matches/statistics", label: "Players", exact: true },
  { to: "/players/compare", label: "Comparison", exact: true },
  { to: "/players/scouting", label: "Scouting", exact: true },
];

/**
 * `active` is passed by the containing route because two links point to
 * `/matches/statistics`; TanStack's activeProps alone can't distinguish them.
 */
export function StatisticsNav({
  active,
}: {
  active: "overview" | "team" | "players" | "comparison" | "scouting";
}) {
  const activeIndex =
    active === "overview"
      ? 0
      : active === "team"
        ? 1
        : active === "players"
          ? 2
          : active === "comparison"
            ? 3
            : 4;

  return (
    <nav className="inline-flex rounded-md border border-border/60 bg-muted/40 p-1">
      {TABS.map((t, i) => (
        <Link
          key={`${t.to}-${i}`}
          to={t.to}
          activeOptions={{ exact: t.exact }}
          className={cn(
            "rounded-sm px-3 py-1.5 text-sm font-medium transition-colors",
            i === activeIndex
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
