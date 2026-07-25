// Fake report / dashboard generators. Deterministic — never call engines.

import type { ReportDocument } from "@/lib/report-template/core/template-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import { buildReportDocument, buildReportSection } from "../builders/report-document-builder";
import { buildDashboardResult, buildDashboardWidget } from "../builders/dashboard-result-builder";
import type { ReportSectionCategory } from "@/lib/report/core/report-result";
import type { DashboardWidgetCategory } from "@/lib/dashboard/core/dashboard-types";

export function generateFakeReport(sectionCount = 3): ReportDocument {
  const cats: ReportSectionCategory[] = [
    "overview",
    "build_up",
    "progression",
    "attacking",
    "defensive",
  ];
  const sections = Array.from({ length: sectionCount }, (_, i) =>
    buildReportSection({
      id: `section_${i + 1}`,
      title: `Section ${i + 1}`,
      order: i + 1,
      category: cats[i % cats.length],
      summary: `Fake summary ${i + 1}.`,
    }),
  );
  return buildReportDocument({ sections });
}

export function generateFakeDashboard(widgetCount = 3): DashboardResult {
  const cats: DashboardWidgetCategory[] = [
    "overview",
    "metrics",
    "insights",
    "report",
    "visualization",
  ];
  const widgets = Array.from({ length: widgetCount }, (_, i) =>
    buildDashboardWidget({
      id: `widget_${i + 1}`,
      title: `Widget ${i + 1}`,
      priority: (i + 1) * 10,
      category: cats[i % cats.length],
    }),
  );
  return buildDashboardResult({ widgets });
}
