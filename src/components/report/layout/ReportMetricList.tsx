import * as React from "react";
import { ReportItemList } from "./ReportItemList";

export interface ReportMetricListProps {
  items: readonly string[];
  title?: string;
  className?: string;
}

export function ReportMetricList({
  items,
  title = "Metrics",
  className,
}: ReportMetricListProps) {
  return (
    <ReportItemList title={title} items={items} variant="chip" className={className} />
  );
}
