// DashboardCategorySections — renders a list of category-based
// DashboardSection cards using a shared SectionSpec shape. Every page
// with grouped widgets uses this to eliminate duplicate render loops.
//
// Composition only. No calculations, no transformations beyond a
// stable groupBy on `widget.category` and a priority sort.
import type {
  DashboardWidget,
  DashboardWidgetCategory,
} from "@/lib/dashboard/core/dashboard-types";
import { DashboardSection } from "./DashboardSection";

export interface DashboardSectionSpec {
  key: DashboardWidgetCategory;
  title: string;
  description?: string;
}

export interface DashboardCategorySectionsProps {
  sections: readonly DashboardSectionSpec[];
  widgets: readonly DashboardWidget[];
}

function groupByCategory(
  widgets: readonly DashboardWidget[],
): Record<DashboardWidgetCategory, DashboardWidget[]> {
  const grouped: Record<DashboardWidgetCategory, DashboardWidget[]> = {
    overview: [],
    metrics: [],
    profiles: [],
    insights: [],
    report: [],
    timeline: [],
    visualization: [],
  };
  for (const w of widgets) {
    (grouped[w.category] ??= []).push(w);
  }
  for (const key of Object.keys(grouped) as DashboardWidgetCategory[]) {
    grouped[key].sort((a, b) => a.priority - b.priority);
  }
  return grouped;
}

export function DashboardCategorySections({
  sections,
  widgets,
}: DashboardCategorySectionsProps) {
  const grouped = groupByCategory(widgets);
  return (
    <>
      {sections.map((s) => (
        <DashboardSection
          key={s.key}
          title={s.title}
          description={s.description}
          widgets={grouped[s.key]}
          emptyMessage={`No ${s.title.toLowerCase()} widgets.`}
        />
      ))}
    </>
  );
}
