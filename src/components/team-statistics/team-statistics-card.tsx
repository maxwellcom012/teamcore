// Presentation-only card for a single team statistic. Stateless.

import { Card, CardContent } from "@/components/ui/card";

export interface TeamStatisticsCardProps {
  label: string;
  raw: number | null;
  perMatch: number | null;
  unit?: string;
}

function formatNumber(n: number | null, unit?: string): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const isInt = Number.isInteger(n);
  const s = isInt ? String(n) : n.toFixed(2);
  return unit ? `${s} ${unit}` : s;
}

export function TeamStatisticsCard({ label, raw, perMatch, unit }: TeamStatisticsCardProps) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1 p-4">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="text-2xl font-semibold leading-tight">{formatNumber(raw, unit)}</div>
        <div className="text-xs text-muted-foreground">
          {perMatch == null ? "\u00A0" : `per match: ${perMatch.toFixed(2)}`}
        </div>
      </CardContent>
    </Card>
  );
}
