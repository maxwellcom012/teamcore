import * as React from "react";
import type { ReportSection as ReportSectionData } from "@/lib/report/core/report-result";
import { ReportSection } from "./ReportSection";

export interface ReportSectionRendererProps {
  section: ReportSectionData;
}

/**
 * Single dispatch point for section rendering. Switches ONLY on
 * ReportSection.category. No other component in this layer may switch
 * on category. Presentation only — never computes, summarizes, or
 * rewrites text.
 */
export function ReportSectionRenderer({ section }: ReportSectionRendererProps) {
  switch (section.category) {
    case "overview":
    case "build_up":
    case "progression":
    case "attacking":
    case "defensive":
    case "transition":
    case "set_pieces":
    case "summary":
      return <ReportSection section={section} />;
    default:
      return <ReportSection section={section} />;
  }
}
