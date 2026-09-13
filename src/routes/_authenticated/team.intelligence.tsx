import { createFileRoute, redirect } from "@tanstack/react-router";

// Team Intelligence now lives inside the Overview section.
export const Route = createFileRoute("/_authenticated/team/intelligence")({
  beforeLoad: () => {
    throw redirect({ to: "/team/profile" });
  },
});
