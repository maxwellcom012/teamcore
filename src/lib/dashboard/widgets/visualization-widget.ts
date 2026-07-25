// visualization widget — exposes REFERENCES to visualization producers
// available in the workspace: maps, report sections, and report documents.
// Does NOT render, does NOT compute — only lists what already exists.

import { registerDashboardWidget } from "../core/dashboard-registry";
import type { DashboardContext } from "../core/dashboard-context";
import type { DashboardWidget, DashboardWidgetDefinition } from "../core/dashboard-types";

export interface VisualizationReference {
  id: string;
  kind: "map" | "report-section" | "report-template";
  title?: string;
}

export interface VisualizationPayload {
  maps: VisualizationReference[];
  reports: VisualizationReference[];
  templates: VisualizationReference[];
}

const DEFINITION: DashboardWidgetDefinition<VisualizationPayload> = {
  id: "visualization",
  title: "Visualizations",
  category: "visualization",
  priority: 70,
  build(ctx: DashboardContext): DashboardWidget<VisualizationPayload> {
    const ws = ctx.workspace;

    // Maps are not yet produced by the pipeline. Expose an empty
    // placeholder list until a map producer is implemented.
    const maps: VisualizationReference[] = [];

    const reports: VisualizationReference[] = ctx.sections.map((s) => ({
      id: s.id,
      kind: "report-section",
      title: s.title,
    }));

    const templates: VisualizationReference[] = (ws.context.analysisScope.templates ?? []).map(
      (id) => ({
        id,
        kind: "report-template",
      }),
    );

    // Report documents also correspond to concrete rendered templates.
    // Use only the canonical ReportDocument.template field.
    for (const doc of ctx.documents) {
      const id = doc.template;
      if (id && !templates.some((t) => t.id === id)) {
        templates.push({ id, kind: "report-template", title: doc.title });
      }
    }

    return {
      id: "visualization",
      title: "Visualizations",
      category: "visualization",
      priority: 70,
      payload: { maps, reports, templates },
      meta: { source: "workspace.context+report+artifacts" },
    };
  },
};

registerDashboardWidget(DEFINITION);
export default DEFINITION;
