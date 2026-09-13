// Sub-navigation for the Team section. Five sections (consolidation of the
// previous twelve tabs — same views, grouped by phase of play).
//
// Small screens get a single dropdown so no section can hide off-screen;
// from `md` up the five sections are shown as a segmented bar.

import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TABS = [
  { label: "Overview", to: "/team/profile" as const },
  { label: "In possession", to: "/team/in-possession" as const },
  { label: "Out of possession", to: "/team/out-of-possession" as const },
  { label: "Set Pieces & GK", to: "/team/set-pieces" as const },
  { label: "Players", to: "/team/players" as const },
];

export function TeamNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const current = TABS.find((t) => pathname.startsWith(t.to)) ?? TABS[0];

  return (
    <div className="flex flex-col gap-2">
      {/* mobile / PWA: one dropdown, nothing can be scrolled out of sight */}
      <div className="md:hidden">
        <Select
          value={current.to}
          onValueChange={(v) => navigate({ to: v })}
        >
          <SelectTrigger
            aria-label="Team section"
            className="h-11 w-full rounded-xl bg-card text-sm font-semibold"
          >
            <SelectValue placeholder="Section" />
          </SelectTrigger>
          <SelectContent>
            {TABS.map((t) => (
              <SelectItem key={t.to} value={t.to} className="text-sm">
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* tablet and up: segmented bar, every section visible at once */}
      <nav
        aria-label="Team section"
        className="hidden rounded-xl border border-border/60 bg-muted/40 p-1 md:grid md:grid-cols-5 md:gap-1"
      >
        {TABS.map((t) => {
          const active = pathname.startsWith(t.to);
          return (
            <Link
              key={t.to}
              to={t.to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "truncate rounded-lg px-3 py-2 text-center text-sm font-medium transition-colors",
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      <ChevronDown className="hidden" aria-hidden />
    </div>
  );
}
