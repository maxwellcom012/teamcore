// Sub-navigation for the Team section (order fixed in Phase 8.10).

import { Link, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const TABS = [
  { label: "Profile", to: "/team/profile" as const },
  { label: "Statistics", to: "/team" as const },
  { label: "Benchmarks", to: "/team/benchmarks" as const },
  { label: "Attacking", to: "/team/attacking" as const },
  { label: "Passing", to: "/team/passing" as const },
  { label: "Sequences", to: "/team/sequences" as const },
  { label: "Defending", to: "/team/defending" as const },
  { label: "Transitions", to: "/team/transitions" as const },
  { label: "Set Pieces & GK", to: "/team/set-pieces" as const },
  { label: "Player Analysis", to: "/players/compare" as const },
  { label: "Intelligence", to: "/team/intelligence" as const },
  { label: "Squad Intelligence", to: "/squad-intelligence" as const },
];

export function TeamNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-border/60 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {TABS.map((t) => {
        const active =
          t.to === "/team" ? pathname === "/team" || pathname === "/team/" : pathname.startsWith(t.to);
        return (
          <Link
            key={t.to}
            to={t.to}
            className={cn(
              "shrink-0 whitespace-nowrap border-b-2 -mb-px px-3 py-2 text-sm font-medium transition-colors sm:px-4",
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
