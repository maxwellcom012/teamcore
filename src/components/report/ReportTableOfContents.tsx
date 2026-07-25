import * as React from "react";
import type { TableOfContentsEntry } from "@/lib/report-template/core/template-result";
import { cn } from "@/lib/utils";

export interface ReportTableOfContentsProps {
  entries: readonly TableOfContentsEntry[];
  activeId?: string;
  className?: string;
}

export function ReportTableOfContents({
  entries,
  activeId,
  className,
}: ReportTableOfContentsProps) {
  if (!entries || entries.length === 0) return null;
  return (
    <nav className={cn("flex flex-col gap-1", className)} aria-label="Table of contents">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground px-2 py-1">
        Contents
      </div>
      <ol className="flex flex-col">
        {entries.map((entry) => (
          <li key={entry.id}>
            <a
              href={`#${entry.id}`}
              className={cn(
                "block px-2 py-1.5 rounded-md text-sm hover:bg-muted transition-colors",
                activeId === entry.id && "bg-muted font-medium",
              )}
            >
              {entry.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
