// DashboardShell — owns page layout only.
//
// Presentation only: header slot + content slot. No business logic, no
// football logic, no calculations, no engine calls.

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface DashboardShellProps {
  header?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function DashboardShell({
  header,
  children,
  className,
}: DashboardShellProps) {
  return (
    <div className={cn("flex flex-col gap-6", className)}>
      {header}
      <div className="flex flex-col gap-4">{children}</div>
    </div>
  );
}
