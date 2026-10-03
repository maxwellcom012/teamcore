import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, Search, ShieldCheck, ShieldOff, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import {
  deactivateUser,
  listUsers,
  reactivateUser,
  updateUser,
  assignRole,
  revokeRole,
  getUser,
  setUserPassword,
  type UserListItem,
} from "@/lib/users.functions";
import { listRoles } from "@/lib/roles.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import { usePermissions } from "@/hooks/use-permissions";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublicAuthSettings, updateAuthSettings } from "@/lib/public-branding.functions";

export const Route = createFileRoute("/_authenticated/users")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "users.view" }),
  component: UsersPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

function initials(u: {
  display_name: string | null;
  full_name: string | null;
  email: string | null;
}) {
  const s = u.display_name || u.full_name || u.email || "?";
  return s
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function UsersPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; action: "deactivate" | "activate" } | null>(
    null,
  );
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("users.manage");
  const canManageRoles = hasPermission("roles.manage");
  const qc = useQueryClient();

  const filters = { q: q || undefined, status };
  const { data, isLoading, error } = useQuery({
    queryKey: qk.users.list(filters),
    queryFn: () => listUsers({ data: filters }),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => deactivateUser({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.users.all });
      toast.success("User deactivated");
      setConfirm(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reactivate = useMutation({
    mutationFn: (id: string) => reactivateUser({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.users.all });
      toast.success("User activated");
      setConfirm(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Auth settings (admin-approval toggle)
  const authSettings = useQuery({
    queryKey: qk.settings.auth,
    queryFn: () => getPublicAuthSettings(),
    staleTime: 30_000,
  });
  const updateSettings = useMutation({
    mutationFn: (patch: { require_admin_approval: boolean }) => updateAuthSettings({ data: patch }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.settings.auth });
      toast.success("Settings updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Users & Permissions"
        description="Manage staff accounts, roles, and access. Deactivated accounts can be reactivated at any time — nothing is deleted."
        actions={
          <Button disabled title="Invite flow available with service-role wiring">
            <UserPlus className="mr-2 h-4 w-4" /> Invite user
          </Button>
        }
      />

      {canManage && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Account activation</CardTitle>
            <CardDescription>Choose how new accounts become active.</CardDescription>
          </CardHeader>
          <CardContent>
            <label className="flex items-start justify-between gap-4">
              <div className="flex flex-col">
                <span className="text-sm font-medium">Require admin approval for new accounts</span>
                <span className="text-xs text-muted-foreground">
                  When enabled, new sign-ups appear here as <strong>Invited</strong> and cannot sign
                  in until you approve them. Email confirmation is skipped.
                </span>
              </div>
              <Switch
                checked={!!authSettings.data?.require_admin_approval}
                disabled={authSettings.isLoading || updateSettings.isPending}
                onCheckedChange={(v) => updateSettings.mutate({ require_admin_approval: v })}
              />
            </label>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search name or email"
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Tabs value={status} onValueChange={setStatus}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="suspended">Deactivated</TabsTrigger>
            <TabsTrigger value="invited">Invited</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {isLoading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data?.length ? (
        <EmptyState
          icon={ShieldCheck}
          title="No users match"
          description="Try changing the filters."
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Roles</TableHead>
                <TableHead>Player record</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last login</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {data.map((u) => (
                <TableRow key={u.id} className={u.status === "suspended" ? "opacity-70" : ""}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback>{initials(u)}</AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="font-medium">{u.display_name || u.full_name || "—"}</div>
                        <div className="text-xs text-muted-foreground">{u.email}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {u.roles.length ? (
                        u.roles.map((r) => (
                          <Badge key={r.id} variant="secondary" className="text-[10px]">
                            {r.name}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {u.player_link === "active" ? (
                      <Badge variant="secondary" className="text-[10px]">
                        Linked
                      </Badge>
                    ) : u.player_link === "archived" ? (
                      <Badge variant="outline" className="text-[10px]">
                        Archived record
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">Not a player</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={u.status} />

                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : "Never"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setSelected(u.id)}>
                        Manage
                      </Button>
                      {canManage &&
                        (u.status === "invited" ? (
                          <Button
                            size="sm"
                            onClick={() => setConfirm({ id: u.id, action: "activate" })}
                          >
                            <ShieldCheck className="mr-1 h-4 w-4" /> Approve
                          </Button>
                        ) : u.status === "suspended" ? (
                          <Button
                            size="sm"
                            onClick={() => setConfirm({ id: u.id, action: "activate" })}
                          >
                            <ShieldCheck className="mr-1 h-4 w-4" /> Activate
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setConfirm({ id: u.id, action: "deactivate" })}
                          >
                            <ShieldOff className="mr-1 h-4 w-4" /> Deactivate
                          </Button>
                        ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.action === "deactivate" ? "Deactivate user?" : "Activate user?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.action === "deactivate"
                ? "The user will lose access on next sign-in. No data will be deleted — you can reactivate them at any time."
                : "The user will regain access on next sign-in."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!confirm) return;
                if (confirm.action === "deactivate") deactivate.mutate(confirm.id);
                else reactivate.mutate(confirm.id);
              }}
              disabled={deactivate.isPending || reactivate.isPending}
            >
              {(deactivate.isPending || reactivate.isPending) && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {confirm?.action === "deactivate" ? "Deactivate" : "Activate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <UserDrawer
        userId={selected}
        onClose={() => setSelected(null)}
        canManage={canManage}
        canManageRoles={canManageRoles}
      />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<
    string,
    { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
  > = {
    active: { label: "Active", variant: "default" },
    suspended: { label: "Deactivated", variant: "destructive" },
    invited: { label: "Invited", variant: "secondary" },
    archived: { label: "Archived", variant: "outline" },
  };
  const s = map[status] ?? { label: status, variant: "outline" as const };
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

function UserDrawer({
  userId,
  onClose,
  canManage,
  canManageRoles,
}: {
  userId: string | null;
  onClose: () => void;
  canManage: boolean;
  canManageRoles: boolean;
}) {
  const qc = useQueryClient();
  const { data: user, isLoading } = useQuery({
    queryKey: qk.users.detail(userId ?? ""),
    queryFn: () => getUser({ data: { id: userId! } }),
    enabled: !!userId,
  });
  const { data: roles } = useQuery({
    queryKey: qk.roles.list(),
    queryFn: () => listRoles(),
    enabled: !!userId,
  });

  const save = useMutation({
    mutationFn: (payload: { full_name: string; display_name: string; phone: string }) =>
      updateUser({ data: { id: userId!, ...payload } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.users.all });
      toast.success("Saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const assign = useMutation({
    mutationFn: (roleId: string) => assignRole({ data: { userId: userId!, roleId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users.all }),
    onError: (e: Error) => toast.error(e.message),
  });
  const revoke = useMutation({
    mutationFn: (roleId: string) => revokeRole({ data: { userId: userId!, roleId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users.all }),
    onError: (e: Error) => toast.error(e.message),
  });

  const [form, setForm] = useState({ full_name: "", display_name: "", phone: "" });
  const [pw, setPw] = useState({ password: "", confirm: "" });
  const setPassword = useMutation({
    mutationFn: (password: string) => setUserPassword({ data: { id: userId!, password } }),
    onSuccess: () => {
      toast.success("Password updated");
      setPw({ password: "", confirm: "" });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const [initId, setInitId] = useState<string | null>(null);
  if (user && user.id !== initId) {
    setForm({
      full_name: user.full_name ?? "",
      display_name: user.display_name ?? "",
      phone: user.phone ?? "",
    });
    setInitId(user.id);
  }

  const assignedIds = new Set(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (user as any)?.user_roles?.map((ur: any) => ur.role?.id).filter(Boolean) ?? [],
  );
  const deactivated = user?.status === "suspended";

  return (
    <Sheet open={!!userId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Manage user</SheetTitle>
          <SheetDescription>
            {deactivated
              ? "This account is deactivated. Changes will apply after reactivation."
              : "Update profile fields and role assignments."}
          </SheetDescription>
        </SheetHeader>

        {isLoading || !user ? (
          <div className="mt-6">
            <LoadingRows rows={4} />
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-6">
            <div className="grid grid-cols-1 gap-3">
              <label className="text-xs font-medium">
                Full name
                <Input
                  className="mt-1"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  disabled={!canManage}
                />
              </label>
              <label className="text-xs font-medium">
                Display name
                <Input
                  className="mt-1"
                  value={form.display_name}
                  onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                  disabled={!canManage}
                />
              </label>
              <label className="text-xs font-medium">
                Phone
                <Input
                  className="mt-1"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  disabled={!canManage}
                />
              </label>
              <label className="text-xs font-medium">
                Email
                <Input className="mt-1" value={user.email ?? ""} disabled />
              </label>
              {canManage && (
                <div>
                  <Button onClick={() => save.mutate(form)} disabled={save.isPending}>
                    {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Save
                  </Button>
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-sm font-semibold">Roles</h4>
              <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
                {roles?.map((r) => {
                  const has = assignedIds.has(r.id);
                  return (
                    <label key={r.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>
                        {r.name}
                        {r.is_system && (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            system
                          </Badge>
                        )}
                      </span>
                      <Checkbox
                        checked={has}
                        disabled={!canManageRoles}
                        onCheckedChange={(v) => {
                          if (v) assign.mutate(r.id);
                          else revoke.mutate(r.id);
                        }}
                      />
                    </label>
                  );
                })}
              </div>
              {!canManageRoles && (
                <p className="mt-2 text-xs text-muted-foreground">
                  You need <code>roles.manage</code> to change role assignments.
                </p>
              )}
            </div>

            {canManage && (
              <div>
                <h4 className="mb-2 text-sm font-semibold">Reset password</h4>
                <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
                  <label className="text-xs font-medium">
                    New password
                    <Input
                      type="password"
                      className="mt-1"
                      placeholder="At least 8 characters"
                      value={pw.password}
                      onChange={(e) => setPw({ ...pw, password: e.target.value })}
                      autoComplete="new-password"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Confirm password
                    <Input
                      type="password"
                      className="mt-1"
                      value={pw.confirm}
                      onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                      autoComplete="new-password"
                    />
                  </label>
                  <div>
                    <Button
                      variant="secondary"
                      disabled={
                        setPassword.isPending ||
                        pw.password.length < 8 ||
                        pw.password !== pw.confirm
                      }
                      onClick={() => {
                        if (pw.password !== pw.confirm) {
                          toast.error("Passwords do not match");
                          return;
                        }
                        setPassword.mutate(pw.password);
                      }}
                    >
                      {setPassword.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Update password
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    The user's active sessions may remain until they sign out. Share the new
                    password securely.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
