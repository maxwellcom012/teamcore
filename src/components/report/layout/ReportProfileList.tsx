import * as React from "react";
import { ReportItemList } from "./ReportItemList";

export interface ReportProfileListProps {
  items: readonly string[];
  title?: string;
  className?: string;
}

export function ReportProfileList({
  items,
  title = "Profiles",
  className,
}: ReportProfileListProps) {
  return (
    <ReportItemList title={title} items={items} variant="chip" className={className} />
  );
}
