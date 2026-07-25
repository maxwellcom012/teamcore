// Reusable Radar view for both Player and Team comparisons.
//
// Wraps the stateless RadarChart with dynamic controls:
//   • Category multi-select (auto-discovered from the projection)
//   • Value mode toggle (Raw / Per — engine-agnostic label)
//   • Per-statistic hide toggles (chips)
//   • Optional position-mismatch advisory (passed in, not computed)
//
// This component invokes NO statistics engines. It consumes a RadarInput
// produced upstream from an already-computed comparison result.

import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";

import type { RadarInput, RadarValueMode } from "@/lib/radar";
import { radarCategories } from "@/lib/radar";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RadarChart } from "./radar-chart";

export interface RadarViewProps {
  input: RadarInput;
  /**
   * Optional category label overrides (e.g. "creation" → "Passing &
   * Creation"). Any category missing from the map falls back to its raw
   * id with a first-letter capitalization.
   */
  categoryLabels?: Record<string, string>;
  /** Default selected categories (defaults to all). */
  defaultCategories?: string[];
  /** Optional advisory shown above the chart. */
  positionMismatchMessage?: string | null;
  title?: string;
}

function humanizeCategory(key: string, overrides?: Record<string, string>): string {
  if (overrides && overrides[key]) return overrides[key];
  if (!key) return "Other";
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function RadarView({
  input,
  categoryLabels,
  defaultCategories,
  positionMismatchMessage,
  title = "Radar Comparison",
}: RadarViewProps) {
  const categories = useMemo(() => radarCategories(input), [input]);

  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(
    () => new Set(defaultCategories ?? categories),
  );
  const [mode, setMode] = useState<RadarValueMode>("per");
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());

  const visibleStats = useMemo(
    () =>
      input.stats.filter(
        (s) => selectedCategories.has(s.category) && !hidden.has(s.id),
      ),
    [input.stats, selectedCategories, hidden],
  );
  const axisIds = useMemo(() => visibleStats.map((s) => s.id), [visibleStats]);

  const toggleCategory = (c: string) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  };
  const toggleStat = (id: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle>{title}</CardTitle>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={mode === "raw" ? "default" : "outline"}
            onClick={() => setMode("raw")}
          >
            Raw
          </Button>
          <Button
            size="sm"
            variant={mode === "per" ? "default" : "outline"}
            onClick={() => setMode("per")}
          >
            {input.perLabel}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {positionMismatchMessage ? (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Position mismatch</AlertTitle>
            <AlertDescription>{positionMismatchMessage}</AlertDescription>
          </Alert>
        ) : null}

        {categories.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Categories
            </p>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => {
                const active = selectedCategories.has(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCategory(c)}
                    className="focus:outline-none"
                  >
                    <Badge variant={active ? "default" : "outline"}>
                      {humanizeCategory(c, categoryLabels)}
                    </Badge>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <RadarChart input={input} axisIds={axisIds} mode={mode} />

        {visibleStats.length + hidden.size > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Statistics · click to toggle
            </p>
            <div className="flex flex-wrap gap-1.5">
              {input.stats
                .filter((s) => selectedCategories.has(s.category))
                .map((s) => {
                  const isHidden = hidden.has(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleStat(s.id)}
                      className="focus:outline-none"
                    >
                      <Badge
                        variant={isHidden ? "outline" : "secondary"}
                        className={isHidden ? "opacity-60 line-through" : ""}
                      >
                        {s.label}
                      </Badge>
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
