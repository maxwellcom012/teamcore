// Layout shell for the Dashboard UI: header slot + content slot.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface DashboardLayoutProps {
  header?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function DashboardLayout({
  header,
  children,
  className,
}: DashboardLayoutProps) {
  return (
    <div className={cn("flex flex-col gap-6", className)}>
      {header}
      <div className="flex flex-col gap-4">{children}</div>
    </div>
  );
}
