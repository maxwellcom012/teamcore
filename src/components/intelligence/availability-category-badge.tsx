import { Badge } from "@/components/ui/badge";
import type { AvailabilityCategory } from "@/lib/intelligence.shared";

const META: Record<AvailabilityCategory, { label: string; className: string }> = {
  available: {
    label: "Available",
    className: "bg-emerald-500/15 text-emerald-700 border border-emerald-500/30",
  },
  monitor: {
    label: "Monitor",
    className: "bg-sky-500/15 text-sky-700 border border-sky-500/30",
  },
  limited: {
    label: "Limited",
    className: "bg-amber-500/15 text-amber-700 border border-amber-500/30",
  },
  unavailable: {
    label: "Unavailable",
    className: "bg-destructive text-destructive-foreground",
  },
};

export function AvailabilityCategoryBadge({
  category,
  score,
  compact,
}: {
  category: AvailabilityCategory;
  score?: number;
  compact?: boolean;
}) {
  const m = META[category];
  return (
    <Badge className={m.className}>
      {m.label}
      {!compact && typeof score === "number" ? ` · ${score}` : ""}
    </Badge>
  );
}
