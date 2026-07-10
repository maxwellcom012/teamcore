import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Loader2, Plus, ShieldCheck, Trash2 } from "lucide-react";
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
  toggleRolePermission,
  updateRole,
} from "@/lib/roles.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/roles")({
  beforeLoad: ({ context }) => guardRoute({ queryClient: context.queryClient, permission: "roles.view" }),
  component: RolesPage,
  errorComponent: ({ error, reset }) => <ErrorState message={error.message} reset={reset} />,
});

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

  const { data: rolePerms } = useQuery({
    queryKey: qk.roles.permissions(currentRoleId ?? ""),
    queryFn: () => getRolePermissions({ data: { roleId: currentRoleId! } }),
    enabled: !!currentRoleId,
  });

  const grouped = useMemo(() => {
    const map = new Map<string, typeof permissions>();
    (permissions ?? []).forEach((p) => {
      const list = map.get(p.module) ?? [];
      list.push(p);
      map.set(p.module, list);
    });
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [permissions]);

  const toggle = useMutation({
    mutationFn: (v: { permissionId: string; enabled: boolean }) =>
      toggleRolePermission({ data: { roleId: currentRoleId!, ...v } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.roles.permissions(currentRoleId!) }),
    onError: (e: Error) => toast.error(e.message),
  });

  const create = useMutation({
    mutationFn: () => createRole({ data: { key: form.key, name: form.name, description: form.description } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.roles.list() });
      toast.success("Role created");
      setDialog(null);
      setForm({ key: "", name: "", description: "" });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const update = useMutation({
    mutationFn: () => updateRole({ data: { id: dialog!.id!, name: form.name, description: form.description } }),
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Roles & Permissions"
        description="Define role capabilities. System roles are protected and cannot be modified."
        actions={
          canManage && (
            <Button onClick={() => { setForm({ key: "", name: "", description: "" }); setDialog({ mode: "create" }); }}>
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
            <CardHeader><CardTitle className="text-sm">Roles</CardTitle></CardHeader>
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
                      {r.is_system && <Badge variant="outline" className="text-[10px]">system</Badge>}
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
                      setForm({ key: currentRole.key, name: currentRole.name, description: currentRole.description ?? "" });
                      setDialog({ mode: "edit", id: currentRole.id });
                    }}
                  >
                    Edit
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => setPendingDelete(currentRole.id)}>
                    <Trash2 className="mr-1 h-4 w-4" /> Delete
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent>
              {!permissions ? (
                <LoadingRows rows={4} />
              ) : (
                <div className="flex flex-col gap-6">
                  {grouped.map(([module, perms]) => (
                    <div key={module}>
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {module}
                      </h4>
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {(perms ?? []).map((p) => {
                          const enabled = rolePerms?.includes(p.id) ?? false;
                          const disabled = !canManage || (currentRole?.is_system ?? false);
                          return (
                            <label
                              key={p.id}
                              className="flex items-start gap-3 rounded-lg border border-border p-3"
                            >
                              <Checkbox
                                checked={enabled}
                                disabled={disabled}
                                onCheckedChange={(v) =>
                                  toggle.mutate({ permissionId: p.id, enabled: !!v })
                                }
                              />
                              <div className="flex flex-col">
                                <span className="text-sm font-medium">{p.name}</span>
                                <span className="text-xs text-muted-foreground">{p.key}</span>
                                {p.description && (
                                  <span className="mt-1 text-xs text-muted-foreground">{p.description}</span>
                                )}
                              </div>
                            </label>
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
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
            <Button
              onClick={() => (dialog?.mode === "create" ? create.mutate() : update.mutate())}
              disabled={create.isPending || update.isPending}
            >
              {(create.isPending || update.isPending) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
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
