// Presentational section container used to group visualization content.
import type { ReactNode } from "react";

export interface SectionCardProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  className,
}: SectionCardProps) {
  return (
    <section
      className={
        "flex flex-col gap-3 rounded-lg border border-border/60 bg-card p-4 shadow-sm " +
        (className ?? "")
      }
    >
      {(title || description || actions) && (
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? (
              <h3 className="truncate text-sm font-semibold">{title}</h3>
            ) : null}
            {description ? (
              <p className="text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="shrink-0">{actions}</div> : null}
        </header>
      )}
      <div className="min-w-0">{children}</div>
    </section>
  );
}
