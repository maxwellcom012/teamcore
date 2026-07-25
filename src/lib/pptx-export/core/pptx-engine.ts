// PPTX Export Engine — Phase 9A.2
//
// Sits above the Report Template Engine. Consumes only a ReportDocument
// and produces a PresentationDefinition. Pure, deterministic, no I/O,
// no PowerPoint library, no UI.

import type { ReportDocument } from "@/lib/report-template/core/template-result";
import type { ReportSection } from "@/lib/report/core/report-result";
import {
  findPptxTemplatesForReport,
  getPptxTemplate,
} from "./pptx-registry";
import { buildPptxContext } from "./pptx-context";
import type {
  SlideBlock,
  SlideDefinition,
  PptxTemplateDefinition,
} from "./pptx-types";
import type {
  PresentationDefinition,
  PresentationMetadata,
} from "./pptx-result";

export interface PptxRunOptions {
  metadata?: Partial<PresentationMetadata>;
}

// Shared helper — pptx templates use this to render a ReportSection into
// a canonical set of slides without duplicating boilerplate. Templates
// decide only which sections to include and in what order.
export function sectionToSlides(section: ReportSection): SlideDefinition[] {
  const slides: SlideDefinition[] = [];

  const overviewBlocks: SlideBlock[] = [];
  if (section.summary) {
    overviewBlocks.push({ type: "paragraph", text: section.summary });
  }

  slides.push({
    id: `${section.id}__overview`,
    layout: "section-header",
    title: section.title,
    blocks: overviewBlocks,
  });

  if (section.strengths.length > 0) {
    slides.push({
      id: `${section.id}__strengths`,
      layout: "content",
      title: `${section.title} — Strengths`,
      blocks: [
        {
          type: "bullet-list",
          ordered: false,
          items: [...section.strengths],
        },
      ],
    });
  }

  if (section.weaknesses.length > 0) {
    slides.push({
      id: `${section.id}__weaknesses`,
      layout: "content",
      title: `${section.title} — Weaknesses`,
      blocks: [
        {
          type: "bullet-list",
          ordered: false,
          items: [...section.weaknesses],
        },
      ],
    });
  }

  if (section.recommendations.length > 0) {
    slides.push({
      id: `${section.id}__recommendations`,
      layout: "content",
      title: `${section.title} — Recommendations`,
      blocks: [
        {
          type: "bullet-list",
          ordered: true,
          items: [...section.recommendations],
        },
      ],
    });
  }

  return slides;
}

// Shared helper — assemble a canonical PresentationDefinition. Templates
// pass only the ordered section ids; the helper handles omission, title
// slide, table of contents, and metadata assembly.
export function assemblePresentation(input: {
  templateId: string;
  sourceReportTemplate: string;
  title: string;
  orderedIds: string[];
  document: ReportDocument;
  metadata?: Partial<PresentationMetadata>;
}): PresentationDefinition {
  const sectionMap = new Map<string, ReportSection>();
  for (const s of input.document.sections) sectionMap.set(s.id, s);

  const slides: SlideDefinition[] = [];

  slides.push({
    id: "__title",
    layout: "title",
    title: input.title,
    blocks: [
      { type: "title", text: input.title },
    ],
  });

  const tocRefs: SlideBlock[] = input.orderedIds
    .map((id) => {
      const s = sectionMap.get(id);
      if (!s) return null;
      return {
        type: "section-reference" as const,
        sectionId: s.id,
        title: s.title,
      };
    })
    .filter((b): b is Extract<SlideBlock, { type: "section-reference" }> =>
      b !== null,
    );

  if (tocRefs.length > 0) {
    slides.push({
      id: "__toc",
      layout: "table-of-contents",
      title: "Contents",
      blocks: tocRefs,
    });
  }

  for (const id of input.orderedIds) {
    const s = sectionMap.get(id);
    if (!s) continue;
    slides.push(...sectionToSlides(s));
  }

  slides.push({
    id: "__closing",
    layout: "closing",
    title: "Thank you",
    blocks: [],
  });

  const metadata: PresentationMetadata = {
    title: input.title,
    createdAt: new Date().toISOString(),
    ...(input.metadata ?? {}),
  };

  return {
    id: input.templateId,
    template: input.templateId,
    sourceReportTemplate: input.sourceReportTemplate,
    metadata,
    slides,
  };
}

// Run a specific pptx template against a ReportDocument.
export function runPptxTemplate(
  templateId: string,
  document: ReportDocument,
): PresentationDefinition {
  const template = getPptxTemplate(templateId);
  if (!template.supportedReportTemplates.includes(document.template)) {
    throw new Error(
      `PPTX template "${templateId}" does not support report template "${document.template}"`,
    );
  }
  const ctx = buildPptxContext(document);
  return template.build(ctx);
}

// One-shot convenience — discovers the first pptx template for the given
// ReportDocument via the registry and runs it. No hardcoded lists.
export function runEngine(
  document: ReportDocument,
  options?: { templateId?: string } & PptxRunOptions,
): PresentationDefinition {
  if (options?.templateId) {
    return runPptxTemplate(options.templateId, document);
  }
  const candidates: PptxTemplateDefinition[] = findPptxTemplatesForReport(
    document.template,
  );
  const chosen = candidates[0];
  if (!chosen) {
    throw new Error(
      `No PPTX template registered for report template "${document.template}"`,
    );
  }
  return runPptxTemplate(chosen.id, document);
}
