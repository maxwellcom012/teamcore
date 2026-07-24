// Read-only view over the pre-built ReportSection[] plus optional match
// metadata. This is the ONLY input a template ever sees.

import type { ReportSection } from "@/lib/report/core/report-result";
import type { MatchMetadata } from "@/lib/intelligence/core/intelligence-context";
import type { ReportScope } from "./template-types";

export type { MatchMetadata };

export interface TemplateContext {
  sections: ReadonlyMap<string, ReportSection>;
  sectionList: readonly ReportSection[];
  match: MatchMetadata;
  scope: ReportScope;

  getSection(id: string): ReportSection | undefined;
  hasSection(id: string): boolean;
}

export function buildTemplateContext(input: {
  sections: ReportSection[];
  match?: MatchMetadata;
  scope: ReportScope;
}): TemplateContext {
  const byId = new Map<string, ReportSection>();
  for (const s of input.sections) byId.set(s.id, s);

  return {
    sections: byId,
    sectionList: input.sections,
    match: input.match ?? {},
    scope: input.scope,
    getSection: (id) => byId.get(id),
    hasSection: (id) => byId.has(id),
  };
}
