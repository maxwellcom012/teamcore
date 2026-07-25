import { registerMetric } from "../core/metric-registry";
import { PATIENT_BUILDUP_MIN_PASSES, getBuildUps, isSuccessfulBuildUp } from "./_buildup-helpers";

registerMetric({
  id: "patient_build_ups",
  label: "Patient Build-Ups",
  category: "possession",
  tags: ["build_up", "tempo"],
  description:
    "Successful build-ups that reached the final third through sustained possession (≥ 8 passes).",
  compute: (ctx) => ({
    metricId: "patient_build_ups",
    label: "Patient Build-Ups",
    category: "possession",
    total: getBuildUps(ctx).filter(
      (p) => isSuccessfulBuildUp(p) && p.passCount >= PATIENT_BUILDUP_MIN_PASSES,
    ).length,
    meta: { passThreshold: PATIENT_BUILDUP_MIN_PASSES },
  }),
});
