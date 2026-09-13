import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/team/defending")({
  beforeLoad: () => {
    throw redirect({ to: "/team/out-of-possession", search: { view: "defending" } });
  },
});
