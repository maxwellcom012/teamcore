import { createFileRoute, redirect } from "@tanstack/react-router";

// Team Statistics is now part of the Overview section (key numbers plus the
// full table behind "Analyst details").
export const Route = createFileRoute("/_authenticated/team/")({
  beforeLoad: () => {
    throw redirect({ to: "/team/profile" });
  },
});
