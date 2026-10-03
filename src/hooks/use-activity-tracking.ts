import { useEffect } from "react";
import { useMatches } from "@tanstack/react-router";

import { activityTracker } from "@/lib/activity/tracker";
import { describeRoute } from "@/lib/activity/route-describer";
import { usePermissions } from "@/hooks/use-permissions";

export const PENDING_LOGIN_KEY = "teamcore_activity_pending_login";

/** Mounted once in the signed-in shell: sessions + every page change. */
export function useActivityTracking() {
  const { profile, roleKeys } = usePermissions();
  const userId = profile?.id ?? null;
  const role = roleKeys[0] ?? null;
  const matches = useMatches();
  const leaf = matches[matches.length - 1];
  const pathname = leaf?.pathname ?? "";
  const routeId = leaf?.routeId ?? "";
  const failed = leaf?.status === "error" || leaf?.status === "notFound";

  useEffect(() => {
    if (!userId) return;
    activityTracker.start(userId, role);
    try {
      if (sessionStorage.getItem(PENDING_LOGIN_KEY)) {
        sessionStorage.removeItem(PENDING_LOGIN_KEY);
        activityTracker.enqueue({ eventType: "login" });
      }
    } catch {
      /* ignore */
    }
  }, [userId, role]);

  useEffect(() => {
    if (!userId || !pathname || failed) return;
    const { base, domain } = describeRoute(
      routeId,
      (leaf?.params ?? {}) as Record<string, string | undefined>,
    );
    activityTracker.trackPage(pathname, base, domain);
    // Path is the identity of a visit; params are part of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, pathname, routeId, failed]);
}
