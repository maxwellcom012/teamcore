// DashboardSectionHeader — presentational title/description block used
// inside a DashboardSection. Delegates to SectionCard's own header slot;
// exposed as a standalone helper for pages that want to render section
// headings outside a SectionCard.
//
// Composition only.
import type { ReactNode } from "react";

export interface DashboardSectionHeaderProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}

export function DashboardSectionHeader({
  title,
  description,
  actions,
  className,
}: DashboardSectionHeaderProps) {
  if (!title && !description && !actions) return null;
  return (
    <header
      className={
        "flex items-start justify-between gap-3 " + (className ?? "")
      }
    >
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
  );
}
