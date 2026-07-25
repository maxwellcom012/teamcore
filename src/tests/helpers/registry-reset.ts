// Reset every plugin registry so tests can install a fresh, deterministic
// registry state. All engines expose an internal __clear...ForTests helper;
// this module wraps them in one call.

import { __clearRegistryForTests as clearMetrics } from "@/lib/analytics/core/metric-registry";
import { __clearIntelligenceRegistryForTests as clearIntelligence } from "@/lib/intelligence/core/intelligence-registry";
import { __clearInsightRegistryForTests as clearInsights } from "@/lib/coach-insights/core/insight-registry";
import { __clearProfileRegistryForTests as clearProfiles } from "@/lib/profile/core/profile-registry";
import { __clearReportRegistryForTests as clearReport } from "@/lib/report/core/report-registry";
import { __clearReportTemplateRegistryForTests as clearReportTemplates } from "@/lib/report-template/core/template-registry";

export function clearMetricRegistry(): void {
  clearMetrics();
}
export function clearIntelligenceRegistry(): void {
  clearIntelligence();
}
export function clearInsightRegistry(): void {
  clearInsights();
}
export function clearProfileRegistry(): void {
  clearProfiles();
}
export function clearReportRegistry(): void {
  clearReport();
}
export function clearReportTemplateRegistry(): void {
  clearReportTemplates();
}

export function clearAllRegistries(): void {
  clearMetrics();
  clearIntelligence();
  clearInsights();
  clearProfiles();
  clearReport();
  clearReportTemplates();
}
