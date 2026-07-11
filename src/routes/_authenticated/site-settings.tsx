import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, Settings } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSiteSettings, updateSiteSetting, type SiteSetting } from "@/lib/settings.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/site-settings")({
  beforeLoad: ({ context }) => guardRoute({ queryClient: context.queryClient, permission: "settings.manage" }),
  component: SiteSettingsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={error.message} reset={reset} />,
});

function SiteSettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: qk.settings.site,
    queryFn: () => getSiteSettings(),
  });

  const grouped = new Map<string, SiteSetting[]>();
  (data ?? []).forEach((s) => {
    const list = grouped.get(s.category) ?? [];
    list.push(s);
    grouped.set(s.category, list);
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Site Settings"
        description="Configure branding, locale, contact and feature flags."
      />

      {isLoading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data?.length ? (
        <EmptyState icon={Settings} title="No settings configured" description="Seed defaults will appear here once your platform is initialized." />
      ) : (
        Array.from(grouped.entries()).map(([category, items]) => (
          <Card key={category} className="shadow-card">
            <CardHeader>
              <CardTitle className="font-display capitalize">{category.replace(/_/g, " ")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {items.map((s) => (
                <SettingRow
                  key={s.id}
                  setting={s}
                  onSave={(v) => {
                    updateSiteSetting({ data: { id: s.id, value: v } })
                      .then(() => {
                        qc.invalidateQueries({ queryKey: qk.settings.site });
                        qc.invalidateQueries({ queryKey: qk.settings.trainingLoad });
                        qc.invalidateQueries({ queryKey: qk.srpe.all });
                        toast.success(`Updated ${s.key}`);
                      })
                      .catch((e: Error) => toast.error(e.message));
                  }}
                />
              ))}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function SettingRow({ setting, onSave }: { setting: SiteSetting; onSave: (v: any) => void }) {
  const [saving, setSaving] = useState(false);
  const value = setting.value;
  const isBool = typeof value === "boolean";
  const isString = typeof value === "string";
  const isNumber = typeof value === "number";
  const isObject = value !== null && typeof value === "object";

  return (
    <div className="grid grid-cols-1 items-start gap-3 rounded-lg border border-border p-3 md:grid-cols-[220px_1fr_auto]">
      <div>
        <Label className="text-sm font-medium">{setting.key}</Label>
        {setting.description && (
          <p className="mt-1 text-xs text-muted-foreground">{setting.description}</p>
        )}
      </div>
      <div className="w-full">
        {isBool ? (
          <Switch
            checked={value as boolean}
            onCheckedChange={(v) => {
              setSaving(true);
              onSave(v);
              setSaving(false);
            }}
          />
        ) : isNumber ? (
          <Input
            type="number"
            defaultValue={value as number}
            onBlur={(e) => onSave(Number(e.target.value))}
          />
        ) : isObject ? (
          <Textarea
            className="font-mono text-xs"
            rows={4}
            defaultValue={JSON.stringify(value, null, 2)}
            onBlur={(e) => {
              try {
                onSave(JSON.parse(e.target.value));
              } catch {
                toast.error(`Invalid JSON for ${setting.key}`);
              }
            }}
          />
        ) : (
          <Input
            defaultValue={isString ? (value as string) : ""}
            onBlur={(e) => onSave(e.target.value)}
          />
        )}
      </div>
      <div className="text-right">
        {saving && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>
    </div>
  );
}
