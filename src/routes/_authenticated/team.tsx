import { Outlet, createFileRoute } from "@tanstack/react-router";

// Layout route for the /team section. Renders the shared nav via children
// (see team.index.tsx, team.profile.tsx, team.rankings.tsx, team.compare.tsx).
export const Route = createFileRoute("/_authenticated/team")({
  component: () => <Outlet />,
});
