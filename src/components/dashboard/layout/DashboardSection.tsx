// DashboardSection — shared section wrapper that composes SectionCard
// with the standard "widgets or empty state" body used by every page.
//
// Composition only. No logic beyond the empty check.
import type { ReactNode } from "react";
import type { DashboardWidget } from "@/lib/dashboard/core/dashboard-types";
import { SectionCard, EmptyState } from "../visualizations";
import { DashboardGrid } from "../dashboard-grid";

export interface DashboardSectionProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  /** Widgets to render inside the section grid. */
  widgets?: readonly DashboardWidget[];
  /** Message when `widgets` is empty. Ignored when `children` is supplied. */
  emptyMessage?: string;
  /** Arbitrary custom body. Takes precedence over `widgets`. */
  children?: ReactNode;
}

export function DashboardSection({
  title,
  description,
  actions,
  className,
  widgets,
  emptyMessage,
  children,
}: DashboardSectionProps) {
  const body =
    children !== undefined
      ? children
      : widgets && widgets.length > 0
        ? <DashboardGrid widgets={widgets} />
        : <EmptyState message={emptyMessage ?? "No content available."} />;

  return (
    <SectionCard
      title={title}
      description={description}
      actions={actions}
      className={className}
    >
      {body}
    </SectionCard>
  );
}
