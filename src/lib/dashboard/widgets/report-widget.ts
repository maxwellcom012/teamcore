// report widget — projection of workspace.artifacts.documents (ReportDocument[]).

import { registerDashboardWidget } from "../core/dashboard-registry";
import type { DashboardContext } from "../core/dashboard-context";
import type { DashboardWidget, DashboardWidgetDefinition } from "../core/dashboard-types";
import type { ReportDocument } from "@/lib/report-template/core/template-result";

export interface ReportPayload {
  documents: readonly ReportDocument[];
  count: number;
}

const DEFINITION: DashboardWidgetDefinition<ReportPayload> = {
  id: "report",
  title: "Reports",
  category: "report",
  priority: 50,
  build(ctx: DashboardContext): DashboardWidget<ReportPayload> {
    return {
      id: "report",
      title: "Reports",
      category: "report",
      priority: 50,
      payload: {
        documents: ctx.documents,
        count: ctx.documents.length,
      },
      meta: { source: "workspace.artifacts" },
    };
  },
};

registerDashboardWidget(DEFINITION);
export default DEFINITION;
