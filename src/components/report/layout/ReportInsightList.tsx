import * as React from "react";
import { ReportItemList } from "./ReportItemList";

export interface ReportInsightListProps {
  items: readonly string[];
  title?: string;
  className?: string;
}

export function ReportInsightList({
  items,
  title = "Insights",
  className,
}: ReportInsightListProps) {
  return (
    <ReportItemList title={title} items={items} variant="chip" className={className} />
  );
}
