import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

// Player Report references only sections produced by the Report Engine.

const SECTIONS = ["overview", "summary"];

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
