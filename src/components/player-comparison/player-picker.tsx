// Stateless player picker dropdown.

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface PlayerPickerOption {
  id: string;
  name: string;
}

export interface PlayerPickerProps {
  label: string;
  options: PlayerPickerOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  disabledId?: string | null;
  /** Additional ids to render as disabled (used to prevent duplicate selection). */
  excludeIds?: string[];
  placeholder?: string;
}

export function PlayerPicker({
  label,
  options,
  value,
  onChange,
  disabledId,
  excludeIds,
  placeholder = "Select a player",
}: PlayerPickerProps) {
  const excludeSet = new Set(excludeIds ?? []);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</label>
      <Select
        value={value ?? ""}
        onValueChange={(v) => onChange(v || null)}
      >
        <SelectTrigger className="w-full sm:w-[240px]">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem
              key={o.id}
              value={o.id}
              disabled={o.id === disabledId || excludeSet.has(o.id)}
            >
              {o.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
