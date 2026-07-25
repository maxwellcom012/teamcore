import * as React from "react";
import { cn } from "@/lib/utils";

export interface ReportShellProps {
  header?: React.ReactNode;
  sidebar?: React.ReactNode;
  navigation?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function ReportShell({
  header,
  sidebar,
  navigation,
  children,
  className,
}: ReportShellProps) {
  return (
    <div className={cn("flex flex-col w-full min-h-full", className)}>
      {header ? <div className="w-full border-b">{header}</div> : null}
      <div className="flex flex-col lg:flex-row w-full flex-1 gap-4 p-4">
        {sidebar ? (
          <aside className="lg:w-64 shrink-0 lg:sticky lg:top-4 lg:self-start">
            {sidebar}
          </aside>
        ) : null}
        <main className="flex-1 min-w-0 flex flex-col gap-4">
          {children}
          {navigation ? <div className="mt-4">{navigation}</div> : null}
        </main>
      </div>
    </div>
  );
}
