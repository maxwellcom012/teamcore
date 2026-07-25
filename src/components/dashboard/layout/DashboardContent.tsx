// DashboardContent — shared vertical stack wrapper used by every page
// as the top-level content container beneath the page header.
//
// Composition only. No logic.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface DashboardContentProps {
  children: ReactNode;
  className?: string;
}

export function DashboardContent({ children, className }: DashboardContentProps) {
  return <div className={cn("flex flex-col gap-6", className)}>{children}</div>;
}
