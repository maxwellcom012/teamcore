import { Badge } from "@/components/ui/badge";

export type ComplianceRiskLevel = "low" | "moderate" | "high";

export function ComplianceRiskBadge({
  level,
  score,
  className,
}: {
  level: ComplianceRiskLevel;
  score?: number;
  className?: string;
}) {
  const cls =
    level === "high"
      ? "bg-destructive text-destructive-foreground"
      : level === "moderate"
        ? "bg-amber-500/15 text-amber-600 border border-amber-500/30"
        : "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30";
  return (
    <Badge className={`${cls} ${className ?? ""}`}>
      {level}
      {typeof score === "number" ? ` · ${score}` : ""}
    </Badge>
  );
}
