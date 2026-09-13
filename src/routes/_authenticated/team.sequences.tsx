import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/team/sequences")({
  beforeLoad: () => {
    throw redirect({ to: "/team/in-possession", search: { view: "sequences" } });
  },
});
