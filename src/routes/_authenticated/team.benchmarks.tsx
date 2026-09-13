import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamBenchmarksView } from "@/components/team-benchmarks";

export const Route = createFileRoute("/_authenticated/team/benchmarks")({
  component: TeamBenchmarksPage,
  head: () => ({
    meta: [
      { title: "Squad Benchmarks — SHABANA FC" },
      { name: "description", content: "Position-specific squad rankings using per-90 values, cohort percentiles, and minimum-minutes controls." },
      { property: "og:title", content: "Squad Benchmarks — SHABANA FC" },
      { property: "og:description", content: "Compare SHABANA FC players fairly within their position groups using tagged match data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TeamBenchmarksPage() {
  return <div className="flex flex-col gap-6"><PageHeader eyebrow="Squad" title="Squad Benchmarks" description="Compare the players of one position group using the real figures from tagged matches." /><TeamNav /><TeamBenchmarksView /></div>;
}
