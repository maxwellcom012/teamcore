import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SHABANA FC — Team Operations" },
      { name: "description", content: "SHABANA FC team operations, player management and match analysis." },
      { property: "og:title", content: "SHABANA FC — Team Operations" },
      { property: "og:description", content: "SHABANA FC team operations, player management and match analysis." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Navigate to="/dashboard" replace />,
});
