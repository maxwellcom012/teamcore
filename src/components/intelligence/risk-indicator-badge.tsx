import { Badge } from "@/components/ui/badge";
import type { RiskIndicator } from "@/lib/intelligence.shared";

export function RiskIndicatorBadge({ indicator }: { indicator: RiskIndicator }) {
  const cls =
    indicator.level === "high"
      ? "bg-destructive text-destructive-foreground"
      : indicator.level === "moderate"
        ? "bg-amber-500/15 text-amber-700 border border-amber-500/30"
        : "bg-emerald-500/15 text-emerald-700 border border-emerald-500/30";
  return (
    <Badge className={cls}>
      {indicator.label}
      {indicator.detail ? ` · ${indicator.detail}` : ""}
    </Badge>
  );
}
