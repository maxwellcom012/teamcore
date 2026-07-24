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

    // Map references come from the analysis scope (templates already selected
    // in the workspace) and any map ids surfaced through workspace context.
    // We only expose ids/titles that already exist on the workspace; no
    // registry lookups, no external imports.
    const maps: VisualizationReference[] = [];

    const reports: VisualizationReference[] = ctx.sections
      .map<VisualizationReference>((s) => ({
        id: (s as { id?: string }).id ?? (s as { key?: string }).key ?? "",
        kind: "report-section",
        title: (s as { title?: string }).title,
      }))
      .filter((r) => r.id);

    const templates: VisualizationReference[] = (ws.context.analysisScope.templates ?? []).map((id) => ({
      id,
      kind: "report-template",
    }));

    // Report documents also correspond to concrete rendered templates.
    for (const doc of ctx.documents) {
      const id = (doc as { templateId?: string; id?: string }).templateId
        ?? (doc as { id?: string }).id;
      if (id && !templates.some((t) => t.id === id)) {
        templates.push({ id, kind: "report-template", title: (doc as { title?: string }).title });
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
