// Presentational insight card. Data is supplied by the caller.
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";

export interface InsightCardProps {
  title: string;
  summary?: string;
  severity?: string;
  tag?: string;
  footer?: ReactNode;
  className?: string;
}

export function InsightCard({
  title,
  summary,
  severity,
  tag,
  footer,
  className,
}: InsightCardProps) {
  return (
    <article
      className={
        "flex flex-col gap-2 rounded-md border border-border/60 bg-card p-3 " +
        (className ?? "")
      }
    >
      <header className="flex items-start justify-between gap-3">
        <p className="truncate text-sm font-medium">{title}</p>
        {severity ? (
          <Badge variant="secondary" className="shrink-0">
            {severity}
          </Badge>
        ) : null}
      </header>
      {summary ? (
        <p className="text-xs text-muted-foreground">{summary}</p>
      ) : null}
      {tag ? (
        <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
          {tag}
        </p>
      ) : null}
      {footer ? <div className="pt-1">{footer}</div> : null}
    </article>
  );
}
