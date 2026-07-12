import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Bell,
  CheckCircle2,
  FileText,
  Smartphone,
  XCircle,
} from "lucide-react";

import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { EnablePushCard } from "@/components/mobile-app/enable-push-card";
import { readPwaStatus } from "@/lib/pwa";
import { qk } from "@/lib/query-keys";

export const Route = createFileRoute("/_authenticated/mobile-app/")({
  component: MobileAppStatusPage,
  errorComponent: ({ error, reset }) => <ErrorState message={error.message} reset={reset} />,
});

function MobileAppStatusPage() {
  const { data: status } = useQuery({
    queryKey: qk.pwa.status(),
    queryFn: () => readPwaStatus(),
    staleTime: 10_000,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <AppStatusCard status={status} />
        <ManifestStatusCard />
        <ServiceWorkerStatusCard status={status} />
        <PushPermissionCard status={status} />
      </div>

      <InstallAppCard />
      <EnablePushCard />
    </div>
  );
}


type PwaStatus = Awaited<ReturnType<typeof readPwaStatus>> | undefined;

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

function AppStatusCard({ status }: { status: PwaStatus }) {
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

function ServiceWorkerStatusCard({ status }: { status: PwaStatus }) {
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

function PushPermissionCard({ status }: { status: PwaStatus }) {
  const perm = status?.notificationPermission ?? "unsupported";
  const ok = perm === "granted";
  const label =
    perm === "granted"
      ? "Granted"
      : perm === "denied"
        ? "Blocked"
        : perm === "default"
          ? "Not asked"
          : "Not supported";
  return (
    <Card className="shadow-card">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
          <Bell className="h-4 w-4" />
          Push permission
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <p className="font-display text-lg">{label}</p>
        <StatusPill ok={ok} okText="Ready to receive" badText="Not receiving" />
      </CardContent>
    </Card>
  );
}

