// Structured visualization navigation (Phase 2 UX).
//
// Desktop: a left-hand panel with collapsible category sections.
// Mobile/tablet: a compact category chip row + a select of the maps inside it.
// Both read the plugin registry, so a newly registered map appears with no
// change here. Presentation only — no filtering or metric logic.

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ChevronDown } from "lucide-react";
import { listMaps, subscribeMaps } from "../map-engine/map-registry";
import { CATEGORY_ICON_FOR, groupMaps, mapIcon } from "./viz-catalogue";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { MapCategory } from "../map-engine/map-types";

function useVizGroups() {
  const maps = useSyncExternalStore(subscribeMaps, listMaps, listMaps);
  return useMemo(() => groupMaps(maps), [maps]);
}

function useActiveCategory(activeId: string) {
  const groups = useVizGroups();
  const activeCategory = useMemo<MapCategory | undefined>(
    () => groups.find((g) => g.maps.some((m) => m.id === activeId))?.key,
    [groups, activeId],
  );
  const [category, setCategory] = useState<MapCategory>(
    () => activeCategory ?? groups[0]?.key ?? "passing",
  );
  useEffect(() => {
    if (activeCategory) setCategory(activeCategory);
  }, [activeCategory]);
  return { groups, category, setCategory };
}

/** Left-hand navigation panel — desktop and laptop. */
export function VizNavPanel({
  activeId,
  onChange,
  counts,
  className,
}: {
  activeId: string;
  onChange: (id: string) => void;
  counts?: ReadonlyMap<string, number>;
  className?: string;
}) {
  const groups = useVizGroups();
  const activeCategory = groups.find((g) => g.maps.some((m) => m.id === activeId))?.key;
  const [open, setOpen] = useState<ReadonlySet<MapCategory>>(
    () => new Set<MapCategory>(activeCategory ? [activeCategory] : [groups[0]?.key ?? "passing"]),
  );

  useEffect(() => {
    if (!activeCategory) return;
    setOpen((prev) => (prev.has(activeCategory) ? prev : new Set([...prev, activeCategory])));
  }, [activeCategory]);

  const toggle = (key: MapCategory) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <nav
      aria-label="Visualizations"
      className={cn("flex min-w-0 flex-col rounded-2xl border bg-card shadow-sm", className)}
    >
      <div className="border-b px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Visualizations
        </p>
      </div>
      <ScrollArea className="max-h-[70vh]">
        <div className="flex flex-col gap-1 p-2">
          {groups.map((g) => {
            const Icon = CATEGORY_ICON_FOR(g.key);
            const expanded = open.has(g.key);
            return (
              <div key={g.key} className="min-w-0">
                <button
                  type="button"
                  onClick={() => toggle(g.key)}
                  aria-expanded={expanded}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{g.label}</span>
                  <span className="shrink-0 rounded bg-muted px-1 text-[10px] tabular-nums">
                    {g.maps.length}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 transition-transform",
                      expanded && "rotate-180",
                    )}
                  />
                </button>

                {expanded && (
                  <ul className="mb-1 mt-0.5 flex flex-col gap-0.5 pl-1.5">
                    {g.maps.map((m) => {
                      const MIcon = mapIcon(m);
                      const active = m.id === activeId;
                      const count = counts?.get(m.id);
                      return (
                        <li key={m.id} className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onChange(m.id)}
                            aria-current={active ? "true" : undefined}
                            className={cn(
                              "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                              active
                                ? "bg-primary/10 font-semibold text-primary"
                                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                            )}
                          >
                            <MIcon className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">{m.title}</span>
                            {count != null && (
                              <span
                                className={cn(
                                  "shrink-0 tabular-nums text-[10px]",
                                  count === 0 && "opacity-50",
                                )}
                              >
                                {count}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </nav>
  );
}

/** Compact navigation — mobile and tablet. */
export function VizNavCompact({
  activeId,
  onChange,
  counts,
  className,
}: {
  activeId: string;
  onChange: (id: string) => void;
  counts?: ReadonlyMap<string, number>;
  className?: string;
}) {
  const { groups, category, setCategory } = useActiveCategory(activeId);
  const current = groups.find((g) => g.key === category) ?? groups[0];

  return (
    <div className={cn("flex flex-col gap-2 rounded-xl border bg-card p-2.5 shadow-sm", className)}>
      <div className="-mx-0.5 flex gap-1 overflow-x-auto px-0.5 pb-0.5">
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
                "flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold uppercase tracking-wide transition-colors",
                on
                  ? "bg-foreground/10 text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {g.label}
            </button>
          );
        })}
      </div>

      <Select value={activeId} onValueChange={onChange}>
        <SelectTrigger className="h-9 text-xs">
          <SelectValue placeholder="Choose a visualization" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>{current?.label ?? "Visualizations"}</SelectLabel>
            {(current?.maps ?? []).map((m) => {
              const count = counts?.get(m.id);
              return (
                <SelectItem key={m.id} value={m.id} className="text-xs">
                  {m.title}
                  {count != null ? ` · ${count}` : ""}
                </SelectItem>
              );
            })}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
