import { createFileRoute } from "@tanstack/react-router";
import { AlertCircle, Bell, CheckCircle2, Download, Smartphone, WifiOff, XCircle } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/mobile-app")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "settings.manage" }),
  component: MobileAppPage,
  errorComponent: ({ error, reset }) => <ErrorState message={error.message} reset={reset} />,
});

type CheckState = "done" | "todo";
const CHECKLIST: { label: string; state: CheckState; note?: string }[] = [
  { label: "Web app manifest", state: "todo", note: "public/manifest.webmanifest scaffold present but not wired." },
  { label: "App icons (192 & 512)", state: "todo", note: "Icon files not yet generated." },
  { label: "Service worker", state: "todo", note: "No service worker registered." },
  { label: "Offline support", state: "todo", note: "No cached shell or offline fallback." },
];

function MobileAppPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Mobile app"
        description="Preparation area for turning TeamCore into an installable mobile experience."
      />

      <Card className="shadow-card">
        <CardHeader className="flex flex-row items-start gap-3">
          <div className="rounded-md bg-muted p-2">
            <Smartphone className="h-5 w-5 text-muted-foreground" />
          </div>
          <div>
            <CardTitle className="font-display">Installation</CardTitle>
            <CardDescription>
              PWA not yet configured. The checklist below tracks what&rsquo;s needed before
              coaches can install TeamCore on their phones.
            </CardDescription>
          </div>
          <Badge variant="outline" className="ml-auto">Not available</Badge>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2">
            {CHECKLIST.map((c) => (
              <li
                key={c.label}
                className="flex items-start gap-3 rounded-md border border-border p-3 text-sm"
              >
                {c.state === "done" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-500" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 text-muted-foreground" />
                )}
                <div className="flex-1">
                  <p className="font-medium">{c.label}</p>
                  {c.note && <p className="text-xs text-muted-foreground">{c.note}</p>}
                </div>
                <Badge variant="outline" className="text-[10px] uppercase">
                  {c.state === "done" ? "Ready" : "Pending"}
                </Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader className="flex flex-row items-start gap-3">
          <div className="rounded-md bg-muted p-2">
            <Bell className="h-5 w-5 text-muted-foreground" />
          </div>
          <div>
            <CardTitle className="font-display">Push notifications</CardTitle>
            <CardDescription>
              Push notifications are not configured. Once a delivery service is connected,
              per-user push toggles will appear in each user&rsquo;s preferences.
            </CardDescription>
          </div>
          <Badge variant="outline" className="ml-auto">Not available</Badge>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3 rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
            <AlertCircle className="mt-0.5 h-4 w-4" />
            <p>
              A push service (VAPID / FCM keys, service worker) is required before this can be
              enabled. Nothing is being sent today.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <DiagnosticCard icon={<Download className="h-4 w-4" />} label="Manifest status" />
        <DiagnosticCard icon={<Smartphone className="h-4 w-4" />} label="Service worker status" />
        <DiagnosticCard icon={<WifiOff className="h-4 w-4" />} label="Last sync" />
      </div>
    </div>
  );
}

function DiagnosticCard({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <Card className="shadow-card">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
          {icon}
          {label}
        </div>
      </CardHeader>
      <CardContent>
        <p className="font-display text-lg text-muted-foreground">Not available</p>
      </CardContent>
    </Card>
  );
}
