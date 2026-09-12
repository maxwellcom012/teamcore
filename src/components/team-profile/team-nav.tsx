// Sub-navigation for the Team section.

import { Link, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const TABS = [
  { label: "Profile", to: "/team/profile" as const },
  { label: "Statistics", to: "/team" as const },
  { label: "Attacking", to: "/team/attacking" as const },
  { label: "Defending", to: "/team/defending" as const },
  { label: "Passing", to: "/team/passing" as const },
  { label: "Transitions", to: "/team/transitions" as const },
  { label: "Set Pieces & GK", to: "/team/set-pieces" as const },
  { label: "Sequences", to: "/team/sequences" as const },
  { label: "Team Intelligence", to: "/team/intelligence" as const },
  { label: "Player Analysis", to: "/players/compare" as const },
  { label: "Squad Intelligence", to: "/squad-intelligence" as const },
];

export function TeamNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="flex gap-1 border-b border-border/60">
      {TABS.map((t) => {
        const active =
          t.to === "/team" ? pathname === "/team" : pathname.startsWith(t.to);
        return (
          <Link
            key={t.to}
            to={t.to}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
