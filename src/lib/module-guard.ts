import { redirect } from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import { meQueryOptions, readOfflineMe } from "@/hooks/use-permissions";

/**
 * Use inside a route's beforeLoad to redirect to /dashboard when a module is disabled.
 * Also enforces permission if `permission` is provided.
 */
export async function guardRoute(opts: {
  queryClient: QueryClient;
  module?: string;
  permission?: string | string[];
}) {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const me = offline
    ? (opts.queryClient.getQueryData(meQueryOptions().queryKey) ?? readOfflineMe())
    : await opts.queryClient.ensureQueryData(meQueryOptions());

  if (!me) {
    throw redirect({ to: "/dashboard" });
  }

  if (opts.module && !me.activeModules.includes(opts.module)) {
    throw redirect({
      to: "/dashboard",
      search: { moduleDisabled: opts.module } as never,
    });
  }

  if (opts.permission) {
    const required = Array.isArray(opts.permission) ? opts.permission : [opts.permission];
    const ok = required.some((k) => me.permissionKeys.includes(k));
    if (!ok) {
      throw redirect({
        to: "/dashboard",
        search: { forbidden: 1 } as never,
      });
    }
  }
  return me;
}
