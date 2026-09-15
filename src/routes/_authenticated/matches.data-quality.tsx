import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { StatisticsNav } from "@/components/matches/statistics-nav";
import { DataQualityReport } from "@/components/data-quality/data-quality-report";
import { ReadinessOverviewSection } from "@/components/analysis-readiness/readiness-overview";

export const Route = createFileRoute("/_authenticated/matches/data-quality")({
  component: DataQualityRoute,
  head: () => ({
    meta: [
      { title: "Data Quality Audit — SHABANA FC" },
      {
        name: "description",
        content:
          "Read-only audit of tagged match data: completeness, video coverage, result reliability and what can be trusted for coaching.",
      },
      { property: "og:title", content: "Data Quality Audit — SHABANA FC" },
      {
        property: "og:description",
        content:
          "How trustworthy the tagged match-analysis dataset is, match by match and event type by event type.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

function DataQualityRoute() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title="Data Quality Audit"
        description="Diagnosis only — this page reads the tagged data and never changes it."
      />
      <StatisticsNav active="data-quality" />
      <ReadinessOverviewSection />
      <DataQualityReport />
    </div>
  );
}
