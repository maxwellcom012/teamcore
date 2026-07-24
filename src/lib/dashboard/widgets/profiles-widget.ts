// profiles widget — projection of workspace.profiles.profiles.

import { registerDashboardWidget } from "../core/dashboard-registry";
import type { DashboardContext } from "../core/dashboard-context";
import type { DashboardWidget, DashboardWidgetDefinition } from "../core/dashboard-types";
import type { TacticalProfile } from "@/lib/profile/core/profile-result";

export interface ProfilesPayload {
  profiles: readonly TacticalProfile[];
  count: number;
}

const DEFINITION: DashboardWidgetDefinition<ProfilesPayload> = {
  id: "profiles",
  title: "Tactical Profiles",
  category: "profiles",
  priority: 30,
  build(ctx: DashboardContext): DashboardWidget<ProfilesPayload> {
    return {
      id: "profiles",
      title: "Tactical Profiles",
      category: "profiles",
      priority: 30,
      payload: {
        profiles: ctx.profiles,
        count: ctx.profiles.length,
      },
      meta: { source: "workspace.profiles" },
    };
  },
};

registerDashboardWidget(DEFINITION);
export default DEFINITION;
