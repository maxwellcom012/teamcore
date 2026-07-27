// Reusable Radar view for both Player and Team comparisons.
//
// Wraps the stateless RadarChart with dynamic controls:
//   • Position-aware template selector (Auto / Attacker / Midfielder /
//     Defender / Goalkeeper / All) — inspired by StatsBomb & Wyscout
//     positional radars.
//   • Category multi-select (filtered to the active template's categories)
//   • Value mode toggle (Raw / Per — engine-agnostic label)
//   • Per-statistic hide toggles (chips)
//   • Optional position-mismatch advisory (passed in, not computed)
//
// This component invokes NO statistics engines. It consumes a RadarInput
// produced upstream from an already-computed comparison result and simply
// projects it through the selected radar template.

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";

import {
  applyRadarTemplate,
  radarCategories,
  RADAR_TEMPLATES,
  RADAR_TEMPLATE_BY_ID,
  type RadarInput,
  type RadarTemplate,
  type RadarTemplateId,
  type RadarValueMode,
} from "@/lib/radar";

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
  /** Default selected categories (defaults to the template's categories). */
  defaultCategories?: string[];
  /** Optional advisory shown above the chart. */
  positionMismatchMessage?: string | null;
  title?: string;
  /**
   * Auto-picked template based on the selected entities. When provided and
   * the user is in "auto" mode, the template is applied automatically.
   */
  autoTemplate?: RadarTemplate | null;
  /** Hide the template selector (e.g. for team radars). */
  showTemplates?: boolean;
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
  autoTemplate = null,
  showTemplates = true,
}: RadarViewProps) {
  // Template selection. "auto" defers to the caller-provided autoTemplate.
  const [templateId, setTemplateId] = useState<RadarTemplateId>("auto");

  const activeTemplate: RadarTemplate | null = useMemo(() => {
    if (!showTemplates) return null;
    if (templateId === "auto") return autoTemplate ?? null;
    return RADAR_TEMPLATE_BY_ID[templateId] ?? null;
  }, [templateId, autoTemplate, showTemplates]);

  const projected = useMemo<RadarInput>(
    () => (activeTemplate ? applyRadarTemplate(input, activeTemplate) : input),
    [input, activeTemplate],
  );

  const categories = useMemo(() => radarCategories(projected), [projected]);

  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(
    () => new Set(defaultCategories ?? categories),
  );
  const [mode, setMode] = useState<RadarValueMode>("per");
  const [hidden, setHidden] = useState<Set<string>>(
    () => new Set(activeTemplate?.defaultHiddenIds ?? []),
  );
  // Reset category selection AND default-hidden ids when the template
  // (and therefore the visible axis universe) changes. Participation
  // counters like matches_played / starts / minutes_per_match remain in
  // the chip list so the user can click to enable them.
  useEffect(() => {
    setSelectedCategories(new Set(categories));
    setHidden(new Set(activeTemplate?.defaultHiddenIds ?? []));
  }, [categories, activeTemplate]);


  const visibleStats = useMemo(
    () =>
      projected.stats.filter(
        (s) => selectedCategories.has(s.category) && !hidden.has(s.id),
      ),
    [projected.stats, selectedCategories, hidden],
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
        <div className="flex flex-col gap-0.5">
          <CardTitle>{title}</CardTitle>
          {showTemplates && templateId === "auto" && autoTemplate && (
            <p className="text-xs text-muted-foreground">
              Auto template: <span className="font-medium">{autoTemplate.label}</span>
            </p>
          )}
        </div>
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

        {showTemplates && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Radar template
            </p>
            <div className="flex flex-wrap gap-2">
              <TemplateChip
                active={templateId === "auto"}
                onClick={() => setTemplateId("auto")}
              >
                Auto{autoTemplate ? ` · ${autoTemplate.label}` : ""}
              </TemplateChip>
              {RADAR_TEMPLATES.map((tpl) => (
                <TemplateChip
                  key={tpl.id}
                  active={templateId === tpl.id}
                  onClick={() => setTemplateId(tpl.id)}
                >
                  {tpl.label}
                </TemplateChip>
              ))}
            </div>
          </div>
        )}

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

        <RadarChart input={projected} axisIds={axisIds} mode={mode} />

        {visibleStats.length + hidden.size > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Statistics · click to toggle
            </p>
            <div className="flex flex-wrap gap-1.5">
              {projected.stats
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

function TemplateChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} className="focus:outline-none">
      <Badge variant={active ? "default" : "outline"} className="cursor-pointer">
        {children}
      </Badge>
    </button>
  );
}
