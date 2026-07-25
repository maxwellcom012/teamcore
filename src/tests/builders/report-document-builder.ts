// Builder for ReportDocument.

import type {
  ReportDocument,
  TableOfContentsEntry,
} from "@/lib/report-template/core/template-result";
import type { ReportSection } from "@/lib/report/core/report-result";

export function buildReportSection(overrides: Partial<ReportSection> = {}): ReportSection {
  return {
    id: "section_test",
    title: "Test Section",
    category: "overview",
    order: 1,
    summary: "Test summary.",
    profiles: [],
    strengths: [],
    weaknesses: [],
    recommendations: [],
    metrics: [],
    findings: [],
    insights: [],
    ...overrides,
  };
}

export function buildReportDocument(overrides: Partial<ReportDocument> = {}): ReportDocument {
  const sections = overrides.sections ?? [buildReportSection()];
  const toc: TableOfContentsEntry[] =
    overrides.tableOfContents ??
    sections.map((s) => ({ id: s.id, title: s.title, order: s.order }));
  return {
    id: "doc_test",
    title: "Test Report",
    template: "match_report",
    scope: "match",
    sections,
    tableOfContents: toc,
    generatedAt: new Date().toISOString(),
    metadata: {},
    ...overrides,
  };
}
