import * as React from "react";
import { ReportItemList } from "./ReportItemList";

export interface ReportFindingListProps {
  items: readonly string[];
  title?: string;
  className?: string;
}

export function ReportFindingList({
  items,
  title = "Findings",
  className,
}: ReportFindingListProps) {
  return (
    <ReportItemList title={title} items={items} variant="chip" className={className} />
  );
}
