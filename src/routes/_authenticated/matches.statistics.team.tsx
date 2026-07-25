import { createFileRoute, redirect } from "@tanstack/react-router";

// The Team Statistics page has been consolidated under /team.
// This route stays only to preserve deep-links and redirects to the canonical location.
export const Route = createFileRoute("/_authenticated/matches/statistics/team")({
  beforeLoad: () => {
    throw redirect({ to: "/team" });
  },
});
