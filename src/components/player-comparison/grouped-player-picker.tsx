// Grouped player picker: Popover + Command combobox that lists players
// bucketed by position group, with search and collapsible sections.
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
import {
  POSITION_GROUP_LABEL,
  POSITION_GROUP_ORDER,
  positionGroup,
  type PositionGroup,
} from "@/lib/player-comparison";

export interface GroupedPlayerOption {
  id: string;
  name: string;
  position: string | null;
  team: string | null;
}

export interface GroupedPlayerPickerProps {
  label: string;
  options: GroupedPlayerOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  excludeIds?: string[];
  placeholder?: string;
}

function optionLabel(o: GroupedPlayerOption): string {
  const meta = [o.position, o.team].filter(Boolean).join(" • ");
  return meta ? `${o.name} — ${meta}` : o.name;
}

export function GroupedPlayerPicker({
  label,
  options,
  value,
  onChange,
  excludeIds,
  placeholder = "Select a player",
}: GroupedPlayerPickerProps) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<PositionGroup>>(new Set());

  const excludeSet = useMemo(
    () => new Set(excludeIds ?? []),
    [excludeIds],
  );

  const grouped = useMemo(() => {
    const map: Record<PositionGroup, GroupedPlayerOption[]> = {
      goalkeepers: [],
      defenders: [],
      midfielders: [],
      attackers: [],
      other: [],
    };
    for (const o of options) map[positionGroup(o.position)].push(o);
    for (const g of POSITION_GROUP_ORDER) {
      map[g].sort((a, b) => a.name.localeCompare(b.name));
    }
    return map;
  }, [options]);

  const selected = options.find((o) => o.id === value) ?? null;

  const toggleGroup = (g: PositionGroup) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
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
            className="w-full justify-between text-left sm:w-[260px]"
          >
            {selected ? (
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-sm font-medium">
                  {selected.name}
                </span>
                <span className="truncate text-[11px] text-muted-foreground">
                  {[selected.position, selected.team]
                    .filter(Boolean)
                    .join(" • ") || "—"}
                </span>
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">{placeholder}</span>
            )}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(300px,calc(100vw-1.5rem))] p-0" align="start">
          <Command
            filter={(itemValue, search) =>
              itemValue.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
            }
          >
            <CommandInput placeholder="Search players…" />
            <CommandList className="max-h-[320px]">
              <CommandEmpty>No players found.</CommandEmpty>
              {POSITION_GROUP_ORDER.map((g) => {
                const rows = grouped[g];
                if (rows.length === 0) return null;
                const isCollapsed = collapsed.has(g);
                return (
                  <div key={g} className="py-1">
                    <button
                      type="button"
                      onClick={() => toggleGroup(g)}
                      className="flex w-full items-center gap-1 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                      {POSITION_GROUP_LABEL[g]}
                      <span className="ml-1 text-muted-foreground/70">
                        ({rows.length})
                      </span>
                    </button>
                    {!isCollapsed &&
                      rows.map((o) => {
                        const isSelected = o.id === value;
                        const isExcluded = excludeSet.has(o.id) && !isSelected;
                        return (
                          <CommandItem
                            key={o.id}
                            value={optionLabel(o)}
                            disabled={isExcluded}
                            onSelect={() => {
                              if (isExcluded) return;
                              onChange(isSelected ? null : o.id);
                              setOpen(false);
                            }}
                            className={cn(
                              "flex items-start gap-2 pl-6",
                              isExcluded && "opacity-40",
                            )}
                          >
                            <Check
                              className={cn(
                                "mt-0.5 h-3.5 w-3.5",
                                isSelected ? "opacity-100" : "opacity-0",
                              )}
                            />
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate text-sm">{o.name}</span>
                              <span className="truncate text-[11px] text-muted-foreground">
                                {[o.position, o.team]
                                  .filter(Boolean)
                                  .join(" • ") || "—"}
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
