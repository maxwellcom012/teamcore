import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

// Player Report expects section ids "technical", "tactical", "physical"
// to be produced upstream by future player-scoped report sections.
// Missing sections are silently omitted, so the template works today.

const SECTIONS = ["overview", "technical", "tactical", "physical", "summary"];

registerReportTemplate({
  id: "player_report",
  title: "Player Report",
  description: "Individual player performance report.",
  priority: 40,
  supportedScopes: ["player"],
  sections: SECTIONS,
  build: (ctx) =>
    assembleDocument({
      templateId: "player_report",
      title: "Player Report",
      scope: ctx.scope,
      orderedIds: SECTIONS,
      sections: ctx.sections,
      match: ctx.match,
    }),
});
