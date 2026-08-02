// Two-tier visualization switcher driven entirely by the plugin registry:
//   tier 1 — category rail (Passing, Attacking, Defending, GK, Set Pieces)
//   tier 2 — the maps inside the active category, as icon tabs
// A newly registered map appears here automatically (see viz-catalogue).

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { listMaps, subscribeMaps } from "../map-engine/map-registry";
import { groupMaps, mapIcon, CATEGORY_ICON_FOR } from "./viz-catalogue";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { MapCategory } from "../map-engine/map-types";

export function VizToolbar({
  activeId,
  onChange,
}: {
  activeId: string;
  onChange: (id: string) => void;
}) {
  const maps = useSyncExternalStore(subscribeMaps, listMaps, listMaps);
  const groups = useMemo(() => groupMaps(maps), [maps]);
  const activeCategory = useMemo<MapCategory | undefined>(
    () => groups.find((g) => g.maps.some((m) => m.id === activeId))?.key,
    [groups, activeId],
  );
  const [category, setCategory] = useState<MapCategory>(
    () => activeCategory ?? groups[0]?.key ?? "passing",
  );

  // Selecting a map from elsewhere (deep link, reset) follows its category.
  useEffect(() => {
    if (activeCategory) setCategory(activeCategory);
  }, [activeCategory]);

  const current = groups.find((g) => g.key === category) ?? groups[0];

  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card/60 p-2.5">
      <div className="flex flex-wrap items-center gap-1">
        {groups.map((g) => {
          const Icon = CATEGORY_ICON_FOR(g.key);
          const on = g.key === category;
          return (
            <button
              key={g.key}
              type="button"
              onClick={() => setCategory(g.key)}
              aria-pressed={on}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold uppercase tracking-wide transition-colors",
                on
                  ? "bg-foreground/10 text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {g.label}
              <span className="rounded bg-muted px-1 text-[10px] tabular-nums text-muted-foreground">
                {g.maps.length}
              </span>
            </button>
          );
        })}
      </div>

      <div className="h-px bg-border" />

      <div className="flex flex-wrap items-center gap-1">
        {(current?.maps ?? []).map((m) => {
          const Icon = mapIcon(m);
          const active = m.id === activeId;
          return (
            <Tooltip key={m.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onChange(m.id)}
                  aria-pressed={active}
                  aria-label={m.title}
                  className={cn(
                    "flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-transparent bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="max-w-[11rem] truncate">{m.title}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                <p className="text-xs font-medium">{m.title}</p>
                {m.description && (
                  <p className="max-w-[16rem] text-xs text-muted-foreground">{m.description}</p>
                )}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
}
