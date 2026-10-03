import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Loader2, Plus, ShieldCheck, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  createRole,
  deleteRole,
  getRolePermissions,
  listPermissions,
  listRoles,
  setRoleModuleAccess,
  toggleRolePermission,
  updateRole,
} from "@/lib/roles.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/roles")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "roles.manage" }),
  component: RolesPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

type Permission = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  module: string;
};

type Feature = {
  prefix: string; // e.g. "wellness", "players", "availability"
  label: string;
  view?: Permission;
  manage?: Permission;
  extras: Permission[];
};

const MODULE_LABELS: Record<string, string> = {
  admin: "Administration",
  attendance: "Attendance",
  audit: "Audit Logs",
  corrective: "Corrective Programs",
  injuries: "Injuries",
  notifications: "Notifications",
  players: "Players",
  seasons: "Seasons",
  srpe: "sRPE (Training Load)",
  stats: "Statistics",
  sync: "Sync Queue",
  training_load: "Training Load",
  wellness: "Wellness",
};

const FEATURE_LABELS: Record<string, string> = {
  players: "Players",
  availability: "Player Availability",
  wellness: "Wellness",
  srpe: "sRPE",
  attendance: "Attendance",
  corrective: "Corrective Programs",
  injuries: "Injuries",
  seasons: "Seasons",
  notifications: "Notifications",
  sync: "Sync Queue",
  audit: "Audit Logs",
  settings: "Settings",
  users: "Users",
  roles: "Roles",
  load: "Training Load",
};

const EXTRA_LABELS: Record<string, string> = {
  export: "Export data",
  submit: "Submit entries",
  complete: "Mark complete",
};

function humanizeFeature(prefix: string) {
  return (
    FEATURE_LABELS[prefix] ?? prefix.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function groupPermissions(perms: Permission[]) {
  const byModule = new Map<string, Map<string, Feature>>();
  for (const p of perms) {
    const [prefix, action] = p.key.split(".");
    const modMap = byModule.get(p.module) ?? new Map<string, Feature>();
    const feat = modMap.get(prefix) ?? {
      prefix,
      label: humanizeFeature(prefix),
      extras: [] as Permission[],
    };
    if (action === "view") feat.view = p;
    else if (action === "manage") feat.manage = p;
    else feat.extras.push(p);
    modMap.set(prefix, feat);
    byModule.set(p.module, modMap);
  }
  return Array.from(byModule.entries())
    .sort(([a], [b]) => (MODULE_LABELS[a] ?? a).localeCompare(MODULE_LABELS[b] ?? b))
    .map(
      ([module, feats]) =>
        [
          module,
          Array.from(feats.values()).sort((a, b) => a.label.localeCompare(b.label)),
        ] as const,
    );
}

type Access = "off" | "view" | "manage";

function RolesPage() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("roles.manage");

  const { data: roles, isLoading } = useQuery({
    queryKey: qk.roles.list(),
    queryFn: () => listRoles(),
  });
  const { data: permissions } = useQuery({
    queryKey: qk.roles.catalog,
    queryFn: () => listPermissions(),
  });

  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ mode: "create" | "edit"; id?: string } | null>(null);
  const [form, setForm] = useState({ key: "", name: "", description: "" });
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const currentRole = roles?.find((r) => r.id === selected) ?? roles?.[0];
  const currentRoleId = currentRole?.id;
  const isAdmin = currentRole?.key === "admin";
  const locked = !canManage || isAdmin;

  const { data: rolePerms } = useQuery({
    queryKey: qk.roles.permissions(currentRoleId ?? ""),
    queryFn: () => getRolePermissions({ data: { roleId: currentRoleId! } }),
    enabled: !!currentRoleId,
  });

  // Player role is a personal-account role and can never be elevated to
  // administrative scopes. Hide the Administration module (users, roles,
  // audit, sync, settings) entirely when configuring the `player` role.
  const PLAYER_HIDDEN_MODULES = new Set(["admin", "audit", "sync"]);
  const PLAYER_HIDDEN_FEATURES = new Set(["users", "roles", "settings"]);
  const grouped = useMemo(() => {
    const base = groupPermissions((permissions ?? []) as Permission[]);
    if (currentRole?.key !== "player") return base;
    return base
      .filter(([module]) => !PLAYER_HIDDEN_MODULES.has(module))
      .map(
        ([module, feats]) =>
          [module, feats.filter((f) => !PLAYER_HIDDEN_FEATURES.has(f.prefix))] as const,
      )
      .filter(([, feats]) => feats.length > 0);
  }, [permissions, currentRole?.key]);


  const setAccess = useMutation({
    mutationFn: (v: { permissionIds: string[]; enabledIds: string[] }) =>
      setRoleModuleAccess({ data: { roleId: currentRoleId!, ...v } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.roles.permissions(currentRoleId!) }),
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleExtra = useMutation({
    mutationFn: (v: { permissionId: string; enabled: boolean }) =>
      toggleRolePermission({ data: { roleId: currentRoleId!, ...v } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.roles.permissions(currentRoleId!) }),
    onError: (e: Error) => toast.error(e.message),
  });

  const create = useMutation({
    mutationFn: () =>
      createRole({ data: { key: form.key, name: form.name, description: form.description } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.roles.list() });
      toast.success("Role created");
      setDialog(null);
      setForm({ key: "", name: "", description: "" });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const update = useMutation({
    mutationFn: () =>
      updateRole({
        data: { id: dialog!.id!, name: form.name, description: form.description },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.roles.list() });
      toast.success("Role updated");
      setDialog(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteRole({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.roles.list() });
      toast.success("Role deleted");
      setPendingDelete(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function accessOf(feat: Feature): Access {
    const has = (p?: Permission) => (p ? (rolePerms?.includes(p.id) ?? false) : false);
    if (feat.manage && has(feat.manage)) return "manage";
    if (feat.view && has(feat.view)) return "view";
    return "off";
  }

  function applyAccess(feat: Feature, next: Access) {
    const ids = [feat.view?.id, feat.manage?.id].filter(Boolean) as string[];
    const enabled: string[] = [];
    if (next === "view" && feat.view) enabled.push(feat.view.id);
    if (next === "manage") {
      if (feat.view) enabled.push(feat.view.id);
      if (feat.manage) enabled.push(feat.manage.id);
    }
    setAccess.mutate({ permissionIds: ids, enabledIds: enabled });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Roles & Permissions"
        description="Configure what each role can see and do. The Administrator role always has full access and cannot be modified."
        actions={
          canManage && (
            <Button
              onClick={() => {
                setForm({ key: "", name: "", description: "" });
                setDialog({ mode: "create" });
              }}
            >
              <Plus className="mr-2 h-4 w-4" /> New role
            </Button>
          )
        }
      />

      {isLoading ? (
        <LoadingRows />
      ) : !roles?.length ? (
        <EmptyState icon={ShieldCheck} title="No roles yet" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-sm">Roles</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ul>
                {roles.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => setSelected(r.id)}
                      className={`flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-accent ${
                        (currentRoleId ?? "") === r.id ? "bg-accent" : ""
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">{r.name}</span>
                        <span className="text-xs text-muted-foreground">{r.key}</span>
                      </div>
                      {r.key === "admin" ? (
                        <Badge variant="default" className="text-[10px]">
                          admin
                        </Badge>
                      ) : r.is_system ? (
                        <Badge variant="outline" className="text-[10px]">
                          system
                        </Badge>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="font-display">{currentRole?.name}</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">{currentRole?.description}</p>
              </div>
              {currentRole && !currentRole.is_system && canManage && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setForm({
                        key: currentRole.key,
                        name: currentRole.name,
                        description: currentRole.description ?? "",
                      });
                      setDialog({ mode: "edit", id: currentRole.id });
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setPendingDelete(currentRole.id)}
                  >
                    <Trash2 className="mr-1 h-4 w-4" /> Delete
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent>
              {isAdmin && (
                <div className="mb-4 flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
                  <ShieldAlert className="mt-0.5 h-4 w-4 text-primary" />
                  <div>
                    <div className="font-medium">Administrator has full access</div>
                    <div className="text-xs text-muted-foreground">
                      This role's permissions are permanent and cannot be modified.
                    </div>
                  </div>
                </div>
              )}

              {!permissions ? (
                <LoadingRows rows={4} />
              ) : (
                <div className="flex flex-col gap-6">
                  {grouped.map(([module, features]) => (
                    <div key={module}>
                      <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {MODULE_LABELS[module] ?? module}
                      </h4>
                      <div className="flex flex-col gap-3">
                        {features.map((feat) => {
                          const access = accessOf(feat);
                          const hasView = !!feat.view;
                          const hasManage = !!feat.manage;
                          return (
                            <div key={feat.prefix} className="rounded-lg border border-border p-3">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="text-sm font-medium">{feat.label}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {[feat.view?.key, feat.manage?.key]
                                      .filter(Boolean)
                                      .join(" · ") || feat.extras.map((e) => e.key).join(" · ")}
                                  </div>
                                </div>
                                {(hasView || hasManage) && (
                                  <Select
                                    value={access}
                                    disabled={locked || setAccess.isPending}
                                    onValueChange={(v) => applyAccess(feat, v as Access)}
                                  >
                                    <SelectTrigger className="w-[170px]">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="off">Off</SelectItem>
                                      {hasView && <SelectItem value="view">View only</SelectItem>}
                                      {hasManage && (
                                        <SelectItem value="manage">View & Manage</SelectItem>
                                      )}
                                    </SelectContent>
                                  </Select>
                                )}
                              </div>
                              {feat.extras.length > 0 && access !== "off" && (
                                <div className="mt-3 flex flex-wrap gap-3 border-t border-border pt-3">
                                  {feat.extras.map((extra) => {
                                    const action = extra.key.split(".")[1] ?? extra.key;
                                    const enabled = rolePerms?.includes(extra.id) ?? false;
                                    return (
                                      <label
                                        key={extra.id}
                                        className="flex items-center gap-2 text-sm"
                                      >
                                        <Checkbox
                                          checked={enabled}
                                          disabled={locked || toggleExtra.isPending}
                                          onCheckedChange={(v) =>
                                            toggleExtra.mutate({
                                              permissionId: extra.id,
                                              enabled: !!v,
                                            })
                                          }
                                        />
                                        <span>{EXTRA_LABELS[action] ?? extra.name}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "create" ? "Create role" : "Edit role"}</DialogTitle>
            <DialogDescription>
              Role keys are permanent identifiers and cannot be changed later.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div>
              <Label>Key</Label>
              <Input
                value={form.key}
                onChange={(e) => setForm({ ...form, key: e.target.value })}
                disabled={dialog?.mode === "edit"}
                placeholder="e.g. team_lead"
              />
            </div>
            <div>
              <Label>Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => (dialog?.mode === "create" ? create.mutate() : update.mutate())}
              disabled={create.isPending || update.isPending}
            >
              {(create.isPending || update.isPending) && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {dialog?.mode === "create" ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete role?</AlertDialogTitle>
            <AlertDialogDescription>
              Users currently assigned this role will lose it. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => pendingDelete && remove.mutate(pendingDelete)}>
              {remove.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
