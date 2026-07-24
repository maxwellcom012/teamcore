// Report Template Engine — Phase 7A.2
//
// Template definition contract. Templates arrange pre-computed
// ReportSection[] into reusable documents. They do NOT modify sections,
// NOT rewrite text, NOT summarize, NOT compute football logic.

import type { TemplateContext } from "./template-context";
import type { ReportDocument } from "./template-result";

export type ReportScope =
  | "match"
  | "opponent"
  | "team"
  | "player"
  | "training"
  | "scouting";

export interface ReportTemplateDefinition {
  id: string;                          // stable template id
  title: string;                       // short human label
  description?: string;
  priority?: number;                   // registry sort order; lower first

  // Which scopes this template can be used for.
  supportedScopes: ReportScope[];

  // Ordered list of section ids the template wants (in display order).
  // Missing sections are silently omitted at build time.
  sections: string[];

  // Assemble a document from the provided context. Pure — no I/O.
  build: (ctx: TemplateContext) => ReportDocument;
}
