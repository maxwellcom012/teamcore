// Shown only if the Dashboard UI itself fails. Never catches engine errors.
import { ErrorState } from "@/components/common/error-state";

export interface DashboardErrorProps {
  message?: string;
}

export function DashboardError({ message }: DashboardErrorProps) {
  return (
    <ErrorState
      message={message ?? "The dashboard failed to render."}
    />
  );
}
