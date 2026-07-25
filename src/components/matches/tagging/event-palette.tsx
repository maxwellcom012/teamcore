import { useState } from "react";
import { EVENT_CATEGORIES, eventsByCategory, type EventCategory } from "@/lib/matches/event-schema";
import { cn } from "@/lib/utils";

export function EventPalette({
  onPick,
  activeType,
}: {
  onPick: (type: string) => void;
  activeType?: string | null;
}) {
  const grouped = eventsByCategory();
  const [openCat, setOpenCat] = useState<EventCategory>("passing");

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap gap-1 border-b p-2">
        {EVENT_CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setOpenCat(c.key)}
            className={cn(
              "rounded-md px-2 py-1 text-xs font-medium transition",
              openCat === c.key
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/70",
            )}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5 overflow-y-auto p-2">
        {(grouped.get(openCat) ?? []).map((d) => (
          <button
            key={d.type}
            type="button"
            onClick={() => onPick(d.type)}
            className={cn(
              "flex flex-col items-start gap-0.5 rounded-md border px-2 py-2 text-left text-xs transition hover:shadow",
              d.colorClass,
              activeType === d.type && "ring-2 ring-primary",
            )}
          >
            <span className="font-semibold">{d.label}</span>
            {d.hotkey && (
              <span className="text-[10px] opacity-70">Shortcut: {d.hotkey.toUpperCase()}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
