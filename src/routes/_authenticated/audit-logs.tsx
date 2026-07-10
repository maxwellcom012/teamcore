import { createFileRoute } from "@tanstack/react-router";
import { ScrollText } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/audit-logs")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "audit.view" }),
  component: () => (
    <PagePlaceholder
      eyebrow="Administration"
      title="Audit Logs"
      description="Trace every meaningful action performed across the platform for compliance."
      icon={ScrollText}
    />
  ),
});
