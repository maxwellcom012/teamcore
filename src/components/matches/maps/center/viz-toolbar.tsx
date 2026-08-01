// Grouped icon-tab toolbar driven entirely by the plugin registry.
// A newly registered map appears here automatically (see viz-catalogue).

import { useSyncExternalStore } from "react";
import { listMaps, subscribeMaps } from "../map-engine/map-registry";
import { groupMaps, mapIcon } from "./viz-catalogue";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function VizToolbar({
  activeId,
  onChange,
}: {
  activeId: string;
  onChange: (id: string) => void;
}) {
  const maps = useSyncExternalStore(subscribeMaps, listMaps, listMaps);
  const groups = groupMaps(maps);

  return (
    <div className="flex flex-wrap items-stretch gap-x-4 gap-y-3 rounded-xl border bg-card/60 p-2.5">
      {groups.map((g) => (
        <div key={g.key} className="flex min-w-0 flex-col gap-1.5">
          <span className="px-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {g.label}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {g.maps.map((m) => {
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
                      <span className="hidden max-w-[10rem] truncate lg:inline">{m.title}</span>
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
      ))}
    </div>
  );
}
