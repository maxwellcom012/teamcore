import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Blocks, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingGrid } from "@/components/common/loading-state";
import { EmptyState } from "@/components/common/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { listModuleSettings, toggleModule, type ModuleSetting } from "@/lib/settings.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/module-settings")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "settings.manage" }),
  component: ModuleSettingsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

function ModuleSettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: qk.settings.modules,
    queryFn: () => listModuleSettings(),
  });

  const [pending, setPending] = useState<ModuleSetting | null>(null);

  const toggle = useMutation({
    mutationFn: (v: { module_key: ModuleSetting["module_key"]; is_active: boolean }) =>
      toggleModule({
        data: v as {
          module_key:
            | "attendance"
            | "corrective"
            | "gps"
            | "srpe"
            | "training_load"
            | "wellness"
            | "injuries";
          is_active: boolean;
        },
      }),
    onSuccess: (_r, v) => {
      qc.invalidateQueries({ queryKey: qk.settings.modules });
      qc.invalidateQueries({ queryKey: qk.me });
      toast.success(`${v.is_active ? "Enabled" : "Disabled"} ${v.module_key}`);
      setPending(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Modules"
        description="Turn features on or off across the club. Disabled modules disappear from navigation and route redirects to Dashboard."
      />

      {isLoading ? (
        <LoadingGrid />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data?.length ? (
        <EmptyState icon={Blocks} title="No modules configured" />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((m) => (
            <Card key={m.module_key} className="shadow-card">
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div>
                  <CardTitle className="font-display capitalize">{m.display_name}</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {m.description ?? m.module_key}
                  </p>
                </div>
                <Badge variant={m.is_active ? "default" : "outline"}>
                  {m.is_active ? "Active" : "Disabled"}
                </Badge>
              </CardHeader>
              <CardContent className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  Last change {new Date(m.updated_at).toLocaleDateString()}
                </span>
                <Switch
                  checked={m.is_active}
                  onCheckedChange={(v) => {
                    if (m.is_active && !v) setPending(m);
                    else toggle.mutate({ module_key: m.module_key, is_active: v });
                  }}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disable {pending?.display_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Users will lose access to this module. Data is preserved and can be restored by
              re-enabling it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                pending && toggle.mutate({ module_key: pending.module_key, is_active: false })
              }
            >
              {toggle.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Disable
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
