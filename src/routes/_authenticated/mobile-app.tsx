import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  FileText,
  Smartphone,
  XCircle,
} from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { readPwaStatus } from "@/lib/pwa";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/mobile-app")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "settings.manage" }),
  component: MobileAppPage,
  errorComponent: ({ error, reset }) => <ErrorState message={error.message} reset={reset} />,
});

function MobileAppPage() {
  const { data: status } = useQuery({
    queryKey: qk.pwa.status(),
    queryFn: () => readPwaStatus(),
    staleTime: 10_000,
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Mobile app"
        description="Manage how TeamCore behaves when installed on players' and staff phones."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <AppStatusCard status={status} />
        <ManifestStatusCard />
        <ServiceWorkerStatusCard status={status} />
      </div>

      <InstallAppCard />

      <Card className="shadow-card">
        <CardHeader className="flex flex-row items-start gap-3">
          <div className="rounded-md bg-muted p-2">
            <Bell className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="flex-1">
            <CardTitle className="font-display">Push readiness</CardTitle>
            <CardDescription>
              Web Push isn&rsquo;t wired up yet. When it&rsquo;s enabled, per-user push toggles
              will appear in each user&rsquo;s preferences.
            </CardDescription>
          </div>
          <Badge variant="outline" className="ml-auto">
            {status?.pushSupported ? "Browser ready" : "Not supported"}
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3 rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
            <AlertCircle className="mt-0.5 h-4 w-4" />
            <p>
              Enabling push requires VAPID keys and a delivery worker. Nothing is being sent
              today; this card will light up once a push transport is added.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatusPill({ ok, okText, badText }: { ok: boolean; okText: string; badText: string }) {
  return ok ? (
    <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
      <CheckCircle2 className="mr-1 h-3 w-3" /> {okText}
    </Badge>
  ) : (
    <Badge variant="outline">
      <XCircle className="mr-1 h-3 w-3" /> {badText}
    </Badge>
  );
}

function AppStatusCard({ status }: { status: ReturnType<typeof usePwaStatusType> }) {
  return (
    <Card className="shadow-card">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
          <Smartphone className="h-4 w-4" />
          App status
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <p className="font-display text-lg">
          {status?.installed ? "Installed" : "Not installed"}
        </p>
        <StatusPill
          ok={!!status?.installed}
          okText="Running standalone"
          badText="Browser tab"
        />
      </CardContent>
    </Card>
  );
}

function ManifestStatusCard() {
  return (
    <Card className="shadow-card">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
          <FileText className="h-4 w-4" />
          Manifest status
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <p className="font-display text-lg">Ready</p>
        <StatusPill ok okText="/manifest.webmanifest" badText="Missing" />
      </CardContent>
    </Card>
  );
}

function ServiceWorkerStatusCard({
  status,
}: {
  status: ReturnType<typeof usePwaStatusType>;
}) {
  const supported = !!status?.serviceWorkerSupported;
  const active = !!status?.serviceWorkerActive;
  return (
    <Card className="shadow-card">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
          <Smartphone className="h-4 w-4" />
          Service worker
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <p className="font-display text-lg">
          {active ? "Active" : supported ? "Idle" : "Unavailable"}
        </p>
        <StatusPill
          ok={active}
          okText="Cached app shell"
          badText={supported ? "Not registered here" : "Not supported"}
        />
      </CardContent>
    </Card>
  );
}

// Type shim so the helper components can accept the query result.
type _T = Awaited<ReturnType<typeof readPwaStatus>> | undefined;
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function usePwaStatusType(): _T {
  return undefined;
}
