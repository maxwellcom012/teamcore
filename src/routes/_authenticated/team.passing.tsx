import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/team/passing")({
  beforeLoad: () => {
    throw redirect({ to: "/team/in-possession", search: { view: "passing" } });
  },
});
