import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { labelsFor } from "@/components/wellness/wellness-labels";

export function SegmentedScale({
  questionKey,
  scaleMin,
  scaleMax,
  value,
  onChange,
}: {
  questionKey: string;
  scaleMin: number;
  scaleMax: number;
  value: number;
  onChange: (v: number) => void;
}) {
  const options = labelsFor(questionKey, scaleMin, scaleMax);
  return (
    <ToggleGroup
      type="single"
      value={String(value)}
      onValueChange={(v) => v && onChange(Number(v))}
      variant="outline"
      size="sm"
      className="flex flex-wrap justify-start gap-1"
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={String(o.value)}
          className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
        >
          <span className="text-xs font-medium">{o.label}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
