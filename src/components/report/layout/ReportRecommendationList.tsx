import * as React from "react";
import { ReportItemList } from "./ReportItemList";

export interface ReportRecommendationListProps {
  items: readonly string[];
  title?: string;
  className?: string;
}

export function ReportRecommendationList({
  items,
  title = "Recommendations",
  className,
}: ReportRecommendationListProps) {
  return <ReportItemList title={title} items={items} className={className} />;
}
