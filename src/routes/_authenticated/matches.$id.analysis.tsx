// Legacy URL: the old Match Analysis page was retired in Stage 1.1.
// Bookmarks and old links land on the same match's Visualization page.
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/matches/$id/analysis")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/matches/$id/visualization", params: { id: params.id }, replace: true });
  },
});
