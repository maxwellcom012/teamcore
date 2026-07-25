// DashboardRouter — resolves a DashboardPageType to its page component and
// renders it with the provided workspace/result input. Single switch/factory
// location for page-type resolution.
//
// Composition only. No engine calls. No URL routing.

import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import {
  getDashboardPageDescriptor,
  type DashboardPageType,
} from "./dashboard-page-factory";

type SingleInput =
  | { workspace: AnalysisWorkspace; result?: never }
  | { result: DashboardResult; workspace?: never };

type ComparisonInput = {
  left: SingleInput;
  right: SingleInput;
  leftLabel?: string;
  rightLabel?: string;
};

export type DashboardRouterProps = {
  page: DashboardPageType;
  title?: string;
  subtitle?: string;
  eyebrow?: string;
} & (SingleInput | ComparisonInput);

function isComparisonInput(
  props: DashboardRouterProps,
): props is DashboardRouterProps & ComparisonInput {
  return "left" in props && "right" in props;
}

export function DashboardRouter(props: DashboardRouterProps) {
  const descriptor = getDashboardPageDescriptor(props.page);
  const PageComponent = descriptor.component;

  const { page: _page, title, subtitle, eyebrow, ...rest } = props;

  if (descriptor.kind === "comparison") {
    if (!isComparisonInput(props)) {
      return null;
    }
    return (
      <PageComponent
        title={title}
        subtitle={subtitle}
        eyebrow={eyebrow}
        left={props.left}
        right={props.right}
        leftLabel={props.leftLabel}
        rightLabel={props.rightLabel}
      />
    );
  }

  if (isComparisonInput(props)) {
    return null;
  }

  return (
    <PageComponent
      title={title}
      subtitle={subtitle}
      eyebrow={eyebrow}
      {...(rest as SingleInput)}
    />
  );
}
