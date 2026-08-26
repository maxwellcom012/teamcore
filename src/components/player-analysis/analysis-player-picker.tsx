// Multi-select player picker for the Player Analysis page.
// Popover + Command list grouped by position with checkboxes.
// Stateless: the parent owns the selection.

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PickerPlayer {
  id: string;
  name: string;
  position: string | null;
}

const GROUP_ORDER: Array<{ key: string; label: string; positions: Set<string> }> = [
  { key: "gk", label: "Goalkeepers", positions: new Set(["GK"]) },
  {
    key: "def",
    label: "Defenders",
    positions: new Set(["CB", "SW", "DF", "RB", "LB", "RWB", "LWB"]),
  },
  {
    key: "mid",
    label: "Midfielders",
    positions: new Set(["CDM", "DM", "CM", "MF", "CAM", "AM", "LM", "RM"]),
  },
  {
    key: "att",
    label: "Attackers",
    positions: new Set(["LW", "RW", "ST", "CF", "SS", "FW"]),
  },
];

function groupOf(pos: string | null): (typeof GROUP_ORDER)[number] {
  const p = pos?.trim().toUpperCase() ?? "";
  return (
    GROUP_ORDER.find((g) => g.positions.has(p)) ?? {
      key: "other",
      label: "Other",
      positions: new Set<string>(),
    }
  );
}

export interface AnalysisPlayerPickerProps {
  players: PickerPlayer[];
  selected: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
}

export function AnalysisPlayerPicker({
  players,
  selected,
  onChange,
  placeholder = "Select players",
}: AnalysisPlayerPickerProps) {
  const [open, setOpen] = useState(false);

  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const groups = useMemo(() => {
    const buckets = new Map<string, PickerPlayer[]>();
    for (const p of players) {
      const g = groupOf(p.position);
      const list = buckets.get(g.label);
      if (list) list.push(p);
      else buckets.set(g.label, [p]);
    }
    for (const list of buckets.values()) list.sort((a, b) => a.name.localeCompare(b.name));
    return [...buckets.entries()];
  }, [players]);

  const toggle = (id: string) => {
    onChange(
      selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id],
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between sm:w-[280px]"
          >
            <span className="truncate">
              {selected.length === 0 ? placeholder : `${selected.length} selected`}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[280px] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search players..." />
            <CommandList>
              <CommandEmpty>No players found.</CommandEmpty>
              {groups.map(([label, list]) => (
                <CommandGroup key={label} heading={label}>
                  {list.map((p) => {
                    const active = selected.includes(p.id);
                    return (
                      <CommandItem
                        key={p.id}
                        value={`${p.name} ${p.position ?? ""}`}
                        onSelect={() => toggle(p.id)}
                      >
                        <Check className={cn("mr-2 h-4 w-4", active ? "opacity-100" : "opacity-0")} />
                        <span className="min-w-0 flex-1 truncate">{p.name}</span>
                        {p.position && (
                          <span className="ml-2 text-xs text-muted-foreground">{p.position}</span>
                        )}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((id) => {
            const p = byId.get(id);
            if (!p) return null;
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-0.5 text-xs"
              >
                <span className="max-w-[160px] truncate">{p.name}</span>
                {p.position && (
                  <span className="text-[10px] text-muted-foreground">{p.position}</span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${p.name}`}
                  onClick={() => toggle(id)}
                  className="ml-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
