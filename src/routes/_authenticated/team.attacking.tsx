import { createFileRoute, redirect } from "@tanstack/react-router";

// Kept so existing links and bookmarks keep working after the Team section
// was consolidated into five sections.
export const Route = createFileRoute("/_authenticated/team/attacking")({
  beforeLoad: () => {
    throw redirect({ to: "/team/in-possession", search: { view: "attacking" } });
  },
});
