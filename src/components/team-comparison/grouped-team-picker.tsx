// Grouped team picker. Lists (Club × Season) combinations, grouped by
// club, filterable via a search box, and disables entries already picked.
// Stateless — parent owns the selection.

import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, ChevronsUpDown } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface GroupedTeamOption {
  id: string; // stable, e.g. `${clubSlug}:${seasonId ?? 'all'}`
  clubName: string;
  seasonId: string | null;
  seasonName: string | null;
  label: string; // "SHABANA FC · 2024/25"
}

export interface GroupedTeamPickerProps {
  label: string;
  options: GroupedTeamOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  excludeIds?: string[];
  placeholder?: string;
}

export function GroupedTeamPicker({
  label,
  options,
  value,
  onChange,
  excludeIds,
  placeholder = "Select a team",
}: GroupedTeamPickerProps) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const excludeSet = useMemo(
    () => new Set(excludeIds ?? []),
    [excludeIds],
  );

  // Bucket by club (top-level), preserving alpha order within each group.
  const grouped = useMemo(() => {
    const map = new Map<string, GroupedTeamOption[]>();
    for (const o of options) {
      const arr = map.get(o.clubName) ?? [];
      arr.push(o);
      map.set(o.clubName, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => (a.seasonName ?? "").localeCompare(b.seasonName ?? ""));
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [options]);

  const selected = value ? options.find((o) => o.id === value) ?? null : null;

  const toggle = (club: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(club)) next.delete(club);
      else next.add(club);
      return next;
    });

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between font-normal sm:w-[260px]"
          >
            <span className="truncate">
              {selected ? selected.label : placeholder}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(300px,calc(100vw-1.5rem))] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search teams…" />
            <CommandList>
              <CommandEmpty>No teams found.</CommandEmpty>
              {grouped.map(([club, items]) => {
                const isCollapsed = collapsed.has(club);
                return (
                  <div key={club}>
                    <button
                      type="button"
                      onClick={() => toggle(club)}
                      className="flex w-full items-center gap-1 px-2 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-accent"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                      <span>{club}</span>
                      <span className="ml-auto normal-case text-[10px] text-muted-foreground">
                        {items.length}
                      </span>
                    </button>
                    {!isCollapsed &&
                      items.map((o) => {
                        const disabled = excludeSet.has(o.id);
                        return (
                          <CommandItem
                            key={o.id}
                            value={`${o.clubName} ${o.seasonName ?? ""} ${o.label}`}
                            disabled={disabled}
                            onSelect={() => {
                              if (disabled) return;
                              onChange(o.id === value ? null : o.id);
                              setOpen(false);
                            }}
                            className={cn(
                              "gap-2 pl-6",
                              disabled && "opacity-50",
                            )}
                          >
                            <Check
                              className={cn(
                                "h-4 w-4",
                                o.id === value ? "opacity-100" : "opacity-0",
                              )}
                            />
                            <div className="flex flex-col">
                              <span className="text-sm">
                                {o.seasonName ?? "All seasons"}
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                {o.clubName}
                              </span>
                            </div>
                          </CommandItem>
                        );
                      })}
                  </div>
                );
              })}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
