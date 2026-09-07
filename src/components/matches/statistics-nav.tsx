// Sub-navigation for the Statistics area.

import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const TABS: Array<{
  to: "/matches/statistics" | "/team" | "/players/compare" | "/matches/data-quality";
  label: string;
  exact: boolean;
}> = [
  { to: "/matches/statistics", label: "Overview", exact: true },
  { to: "/team", label: "Team", exact: true },
  { to: "/players/compare", label: "Player Analysis", exact: true },
  { to: "/matches/data-quality", label: "Data Quality", exact: true },
];

export function StatisticsNav({
  active,
}: {
  active: "overview" | "team" | "comparison" | "data-quality";
}) {
  const activeIndex =
    active === "overview" ? 0 : active === "team" ? 1 : active === "comparison" ? 2 : 3;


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
