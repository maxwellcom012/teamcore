// Inner tab bar for a Team section (In possession / Out of possession /
// Players). Presentation only — the active view is carried in the URL so
// every old deep link can redirect straight to the right view.
//
// On phones the tabs are laid out in a wrapping grid instead of a horizontal
// scroller, so no tab can end up hidden off the edge of the screen.

import { cn } from "@/lib/utils";

export function TeamSectionTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center"
    >
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              "min-w-0 truncate rounded-full border px-4 py-2 text-sm font-medium transition-colors sm:py-1.5",
              active
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border/60 text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
