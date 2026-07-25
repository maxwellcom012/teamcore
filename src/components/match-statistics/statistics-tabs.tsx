// Stateless tab switcher for the Match Statistics Center.

import { cn } from "@/lib/utils";

export type StatisticsTabKey = "team" | "player";

export interface StatisticsTabsProps {
  value: StatisticsTabKey;
  onChange: (next: StatisticsTabKey) => void;
}

const TABS: Array<{ key: StatisticsTabKey; label: string }> = [
  { key: "team", label: "Team Statistics" },
  { key: "player", label: "Player Statistics" },
];

export function StatisticsTabs({ value, onChange }: StatisticsTabsProps) {
  return (
    <div className="inline-flex rounded-md border border-border/60 bg-muted/40 p-1">
      {TABS.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            className={cn(
              "rounded-sm px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
