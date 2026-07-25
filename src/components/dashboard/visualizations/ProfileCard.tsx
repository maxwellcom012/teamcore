// Presentational profile card. Caller supplies all display fields.
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";

export interface ProfileCardProps {
  title: string;
  category?: string;
  label?: string;
  description?: string;
  footer?: ReactNode;
  className?: string;
}

export function ProfileCard({
  title,
  category,
  label,
  description,
  footer,
  className,
}: ProfileCardProps) {
  return (
    <article
      className={
        "flex flex-col gap-2 rounded-md border border-border/60 bg-card p-3 " +
        (className ?? "")
      }
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{title}</p>
          {category ? (
            <p className="text-xs text-muted-foreground">{category}</p>
          ) : null}
        </div>
        {label ? (
          <Badge variant="outline" className="shrink-0">
            {label}
          </Badge>
        ) : null}
      </header>
      {description ? (
        <p className="text-xs text-muted-foreground">{description}</p>
      ) : null}
      {footer ? <div className="pt-1">{footer}</div> : null}
    </article>
  );
}
