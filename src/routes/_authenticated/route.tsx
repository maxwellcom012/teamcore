import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/layout/app-shell";
import { meQueryOptions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const cachedUser = sessionData.session?.user;
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;

    if (offline && cachedUser) {
      return { user: cachedUser };
    }

    const { data, error } = await supabase.auth.getUser();
    const user = data.user ?? cachedUser;

    if ((error && !cachedUser) || !user) {
      throw redirect({ to: "/auth" });
    }
    // Warm the me cache so sidebar, badge, guards render immediately.
    // Tolerate transient failures so a stale token never blanks the shell.
    await context.queryClient
      .ensureQueryData(meQueryOptions())
      .catch(() => undefined);
    return { user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
