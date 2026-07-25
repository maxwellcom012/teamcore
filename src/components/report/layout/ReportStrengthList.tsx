import * as React from "react";
import { ReportItemList } from "./ReportItemList";

export interface ReportStrengthListProps {
  items: readonly string[];
  title?: string;
  className?: string;
}

export function ReportStrengthList({
  items,
  title = "Strengths",
  className,
}: ReportStrengthListProps) {
  return <ReportItemList title={title} items={items} className={className} />;
}
