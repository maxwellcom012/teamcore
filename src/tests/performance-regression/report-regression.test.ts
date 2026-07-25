import { describe, it, expect } from "vitest";
import { DATASETS, fixtureFor } from "./regression-helpers";
import { thresholdsFor } from "./performance-thresholds";
import { benchmarkReport, benchmarkReportTemplate } from "../performance/report-benchmark";

describe("performance-regression: report", () => {
  for (const dataset of DATASETS) {
    describe(dataset, () => {
      const t = thresholdsFor(dataset);

      it("report sections stage stays under threshold", () => {
        const r = benchmarkReport(fixtureFor(dataset));
        expect(r.timing.totalMs).toBeLessThanOrEqual(t.report.maxMs);
      });

      it("report template (artifacts) stage stays under threshold", () => {
        const r = benchmarkReportTemplate(fixtureFor(dataset));
        expect(r.timing.totalMs).toBeLessThanOrEqual(t.reportTemplate.maxMs);
      });
    });
  }
});
