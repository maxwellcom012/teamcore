// Stateless sub-navigation for the Matches section. Rendered on the
// Matches index and the Statistics Center; not on match detail routes.

import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const TABS: Array<{
  to: "/matches" | "/matches/statistics" | "/matches/trash";
  label: string;
  exact: boolean;
}> = [
  { to: "/matches", label: "Matches", exact: true },
  { to: "/matches/statistics", label: "Statistics", exact: true },
  { to: "/matches/trash", label: "Archive", exact: true },
];

export function MatchesTabs() {
  return (
    <nav className="inline-flex rounded-md border border-border/60 bg-muted/40 p-1">
      {TABS.map((t) => (
        <Link
          key={t.to}
          to={t.to}
          activeOptions={{ exact: t.exact }}
          activeProps={{
            className: "bg-background text-foreground shadow-sm",
          }}
          inactiveProps={{
            className: "text-muted-foreground hover:text-foreground",
          }}
          className={cn("rounded-sm px-3 py-1.5 text-sm font-medium transition-colors")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
