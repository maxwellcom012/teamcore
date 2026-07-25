import * as React from "react";
import type { TableOfContentsEntry } from "@/lib/report-template/core/template-result";
import { ReportTableOfContents } from "./ReportTableOfContents";
import { cn } from "@/lib/utils";

export interface ReportSidebarProps {
  entries: readonly TableOfContentsEntry[];
  activeId?: string;
  className?: string;
}

/**
 * Presentation-only sidebar. Renders the Table of Contents. No routing,
 * no scrolling logic, no state.
 */
export function ReportSidebar({ entries, activeId, className }: ReportSidebarProps) {
  return (
    <div className={cn("rounded-lg border bg-card p-2", className)}>
      <ReportTableOfContents entries={entries} activeId={activeId} />
    </div>
  );
}
