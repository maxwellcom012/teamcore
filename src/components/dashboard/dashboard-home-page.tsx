// DashboardHomePage — overview entry page for the Dashboard UI.
//
// Composition only. Reuses DashboardPage entirely; provides sensible defaults
// for use as a landing/home view.
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import { DashboardPage } from "./dashboard-page";

export type DashboardHomePageProps = {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
} & (
  | { workspace: AnalysisWorkspace; result?: never }
  | { result: DashboardResult; workspace?: never }
);

export function DashboardHomePage(props: DashboardHomePageProps) {
  const {
    title = "Dashboard",
    subtitle,
    eyebrow = "Overview",
  } = props;
  if ("result" in props && props.result) {
    return (
      <DashboardPage
        result={props.result}
        title={title}
        subtitle={subtitle}
        eyebrow={eyebrow}
      />
    );
  }
  return (
    <DashboardPage
      workspace={props.workspace!}
      title={title}
      subtitle={subtitle}
      eyebrow={eyebrow}
    />
  );
}
