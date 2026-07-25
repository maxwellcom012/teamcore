import * as React from "react";
import type { ReportDocument } from "@/lib/report-template/core/template-result";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import { ReportDocumentView } from "./ReportDocumentView";
import { ReportContainer, ReportEmptyState } from "./layout";

export interface ReportPageProps {
  document?: ReportDocument;
  workspace?: AnalysisWorkspace;
  documentId?: string;
  navigation?: React.ReactNode;
  sidebar?: boolean;
  header?: boolean;
  className?: string;
  emptyState?: React.ReactNode;
}

/**
 * Accepts either a ReportDocument or an AnalysisWorkspace. If a workspace
 * is provided, ReportPage reads ONLY workspace.artifacts.documents. It
 * never re-runs engines, never calls runReport() or runTemplate().
 */
export function ReportPage({
  document,
  workspace,
  documentId,
  navigation,
  sidebar,
  header,
  className,
  emptyState,
}: ReportPageProps) {
  const resolved = React.useMemo<ReportDocument | undefined>(() => {
    if (document) return document;
    if (!workspace) return undefined;
    const docs = workspace.artifacts?.documents;
    if (!docs || docs.length === 0) return undefined;
    if (documentId) return docs.find((d) => d.id === documentId) ?? docs[0];
    return docs[0];
  }, [document, workspace, documentId]);

  if (!resolved) {
    return (
      <ReportContainer className={className}>
        <div className="p-6">
          {emptyState ?? (
            <ReportEmptyState
              title="No report available"
              message="This workspace has not produced any report documents yet."
            />
          )}
        </div>
      </ReportContainer>
    );
  }

  return (
    <ReportContainer className={className}>
      <ReportDocumentView
        document={resolved}
        sidebar={sidebar}
        header={header}
        navigation={navigation}
      />
    </ReportContainer>
  );
}
