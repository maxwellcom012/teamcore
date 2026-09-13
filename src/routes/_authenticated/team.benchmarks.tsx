import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/team/benchmarks")({
  beforeLoad: () => {
    throw redirect({ to: "/team/players", search: { view: "benchmarks" } });
  },
});
