import * as React from "react";
import type { ReportSection as ReportSectionData } from "@/lib/report/core/report-result";
import { cn } from "@/lib/utils";
import {
  ReportSectionCard,
  ReportSectionHeader,
  ReportSectionBody,
  ReportStrengthList,
  ReportWeaknessList,
  ReportRecommendationList,
} from "./layout";

export interface ReportSectionProps {
  section: ReportSectionData;
  className?: string;
  children?: React.ReactNode;
}

export function ReportSection({ section, className, children }: ReportSectionProps) {
  return (
    <ReportSectionCard id={section.id} className={cn(className)}>
      <ReportSectionHeader title={section.title} category={section.category} />
      <ReportSectionBody>
        {section.summary ? (
          <p className="text-sm text-muted-foreground">{section.summary}</p>
        ) : null}
        <ReportStrengthList items={section.strengths} />
        <ReportWeaknessList items={section.weaknesses} />
        <ReportRecommendationList items={section.recommendations} />
        {children}
      </ReportSectionBody>
    </ReportSectionCard>
  );
}
