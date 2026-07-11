import { createFileRoute, Outlet } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/attendance")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "attendance",
      permission: ["attendance.view", "attendance.manage"],
    }),
  component: () => <Outlet />,
});
