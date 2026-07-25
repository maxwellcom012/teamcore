import * as React from "react";
import { ReportItemList } from "./ReportItemList";

export interface ReportWeaknessListProps {
  items: readonly string[];
  title?: string;
  className?: string;
}

export function ReportWeaknessList({
  items,
  title = "Weaknesses",
  className,
}: ReportWeaknessListProps) {
  return <ReportItemList title={title} items={items} className={className} />;
}
