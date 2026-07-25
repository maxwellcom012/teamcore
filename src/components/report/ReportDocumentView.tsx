import * as React from "react";
import type { ReportDocument } from "@/lib/report-template/core/template-result";
import { ReportShell } from "./ReportShell";
import { ReportHeader } from "./ReportHeader";
import { ReportSidebar } from "./ReportSidebar";
import { ReportSectionRenderer } from "./ReportSectionRenderer";
import { ReportContent } from "./layout";

export interface ReportDocumentViewProps {
  document: ReportDocument;
  sidebar?: boolean;
  header?: boolean;
  navigation?: React.ReactNode;
  className?: string;
}

/**
 * Renders exactly one ReportDocument. Renders only what already exists
 * inside the document — never computes, summarizes, or rewrites text.
 */
export function ReportDocumentView({
  document,
  sidebar = true,
  header = true,
  navigation,
  className,
}: ReportDocumentViewProps) {
  return (
    <ReportShell
      className={className}
      header={header ? <ReportHeader document={document} /> : null}
      sidebar={
        sidebar ? <ReportSidebar entries={document.tableOfContents} /> : null
      }
      navigation={navigation}
    >
      <ReportContent>
        {document.sections.map((section) => (
          <ReportSectionRenderer key={section.id} section={section} />
        ))}
      </ReportContent>
    </ReportShell>
  );
}
