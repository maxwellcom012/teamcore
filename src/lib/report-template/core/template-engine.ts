// Report Template Engine — Phase 7A.2
//
// Sits above the Report Engine. Consumes only:
//   - ReportSection[]
//   - Optional MatchMetadata
//   - A scope + template id
//
// Pure, deterministic, no I/O, no LLM, no UI, no football logic.

import type { ReportSection } from "@/lib/report/core/report-result";
import {
  buildAnalyticsContext,
  runMetrics,
  type EngineInput,
} from "@/lib/analytics/core/analytics-engine";
import { runIntelligence } from "@/lib/intelligence/core/intelligence-engine";
import { runCoachInsights } from "@/lib/coach-insights/core/insight-engine";
import { runProfiles } from "@/lib/profile/core/profile-engine";
import { runReport } from "@/lib/report/core/report-engine";
import { getReportTemplate } from "./template-registry";
import {
  buildTemplateContext,
  type MatchMetadata,
} from "./template-context";
import type { ReportDocument, TableOfContentsEntry } from "./template-result";
import type { ReportScope } from "./template-types";

export interface TemplateRunInput {
  sections: ReportSection[];
  match?: MatchMetadata;
  scope?: ReportScope;
}

// Shared helper — templates use this to produce the canonical document
// shape without duplicating boilerplate. Templates only decide the
// section order via `orderedIds`; the helper handles omission, ToC, and
// metadata assembly.
export function assembleDocument(input: {
  templateId: string;
  title: string;
  scope: ReportScope;
  orderedIds: string[];
  sections: ReadonlyMap<string, ReportSection>;
  match: MatchMetadata;
  metadata?: Record<string, unknown>;
}): ReportDocument {
  const ordered: ReportSection[] = [];
  const toc: TableOfContentsEntry[] = [];

  input.orderedIds.forEach((id, idx) => {
    const s = input.sections.get(id);
    if (!s) return; // silently omit missing sections
    ordered.push(s);
    toc.push({ id: s.id, title: s.title, order: idx + 1 });
  });

  return {
    id: input.templateId,
    title: input.title,
    template: input.templateId,
    scope: input.scope,
    sections: ordered,
    tableOfContents: toc,
    generatedAt: new Date().toISOString(),
    metadata: {
      match: input.match,
      ...(input.metadata ?? {}),
    },
  };
}

// Run a specific template over pre-computed report sections.
export function runTemplate(
  templateId: string,
  input: TemplateRunInput,
): ReportDocument {
  const template = getReportTemplate(templateId);
  const scope: ReportScope =
    input.scope ??
    (template.supportedScopes[0] ?? "match");

  if (!template.supportedScopes.includes(scope)) {
    throw new Error(
      `Template "${templateId}" does not support scope "${scope}"`,
    );
  }

  const ctx = buildTemplateContext({
    sections: input.sections,
    match: input.match,
    scope,
  });
  return template.build(ctx);
}

// One-shot convenience — runs the full pipeline and then a template.
export function runEngine(
  templateId: string,
  input: EngineInput,
  options?: {
    metricIds?: string[];
    match?: MatchMetadata;
    scope?: ReportScope;
  },
): ReportDocument {
  const analytics = buildAnalyticsContext(input);
  const metrics = runMetrics(analytics, options?.metricIds);
  const intel = runIntelligence({ analytics, metrics, match: options?.match });
  const coach = runCoachInsights({
    findings: intel.findings,
    metrics,
    match: options?.match,
  });
  const profiles = runProfiles({
    insights: coach.insights,
    findings: intel.findings,
    metrics,
    match: options?.match,
  });
  const report = runReport({
    metrics,
    findings: intel.findings,
    insights: coach.insights,
    profiles: profiles.profiles,
    match: options?.match,
  });
  return runTemplate(templateId, {
    sections: report.sections,
    match: options?.match,
    scope: options?.scope,
  });
}

// Ensure built-in templates self-register whenever the template engine
// module is loaded (including when consumers — e.g. the Workspace
// manifest — import it directly rather than through the package barrel).
// Placed at the bottom so template-registry / assembleDocument are fully
// initialised before templates evaluate their `registerReportTemplate`
// calls. Safe against circular init: templates capture `assembleDocument`
// inside a lazy `build(ctx)` closure.
import "../templates";
