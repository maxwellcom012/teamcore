import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/corrective-programs/assignments")({
  component: () => <Outlet />,
});
