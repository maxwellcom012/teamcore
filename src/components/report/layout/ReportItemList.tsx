import * as React from "react";
import { cn } from "@/lib/utils";

export interface ReportItemListProps {
  title: string;
  items: readonly string[];
  variant?: "bullet" | "chip";
  className?: string;
  emptyLabel?: string;
}

/**
 * Internal list primitive used by every specialized list wrapper below.
 * Renders exactly the strings provided — never rewrites or summarizes.
 */
export function ReportItemList({
  title,
  items,
  variant = "bullet",
  className,
  emptyLabel,
}: ReportItemListProps) {
  if (!items || items.length === 0) {
    if (!emptyLabel) return null;
    return (
      <div className={cn("flex flex-col gap-1", className)}>
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {title}
        </div>
        <div className="text-sm text-muted-foreground">{emptyLabel}</div>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </div>
      {variant === "chip" ? (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((item, i) => (
            <li
              key={i}
              className="text-xs rounded-md border bg-muted/40 px-2 py-0.5"
            >
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <ul className="list-disc pl-5 space-y-1 text-sm">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
