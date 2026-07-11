import { Outlet, createFileRoute } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/announcements")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["notifications.view", "notifications.manage"],
    }),
  component: () => <Outlet />,
});
