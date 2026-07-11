import { Badge } from "@/components/ui/badge";

export function scoreBand(
  score: number | null | undefined,
  thresholds: { green: number; amber: number } = { green: 75, amber: 50 },
): "green" | "amber" | "red" | null {
  if (score === null || score === undefined) return null;
  if (score < thresholds.amber) return "red";
  if (score < thresholds.green) return "amber";
  return "green";
}

const META = {
  green: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  amber: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  red: "bg-red-500/15 text-red-600 border-red-500/30",
} as const;

export function ScoreBadge({
  score,
  thresholds,
}: {
  score: number | null;
  thresholds?: { green: number; amber: number };
}) {
  const band = scoreBand(score, thresholds);
  if (band === null) return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <Badge variant="outline" className={META[band]}>
      {score}
    </Badge>
  );
}

export function BandBadge({ band }: { band: "green" | "amber" | "red" | null }) {
  if (band === null) return <span className="text-sm text-muted-foreground">—</span>;
  const labels = { green: "Green", amber: "Amber", red: "Red" };
  return (
    <Badge variant="outline" className={META[band]}>
      {labels[band]}
    </Badge>
  );
}
