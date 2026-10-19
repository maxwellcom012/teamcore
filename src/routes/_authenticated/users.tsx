import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Search, ShieldCheck, MoreHorizontal, ChevronLeft, ChevronRight, Archive, Trash2, Unlink } from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import {
  archiveUser, deleteUser, getUserDependencies,
  deactivateUser,
  listUsers,
  reactivateUser,
  updateUser,
  assignRole,
  revokeRole,
  getUser,
  setUserPassword,
} from "@/lib/users.functions";
import { listRoles } from "@/lib/roles.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import { usePermissions } from "@/hooks/use-permissions";
import { Switch } from "@/components/ui/switch";
import { getPublicAuthSettings, updateAuthSettings } from "@/lib/public-branding.functions";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({ meta: [
    { title: "Users & Permissions | Team Core" },
    { name: "description", content: "Manage Team Core player and staff accounts, roles and access." },
    { property: "og:title", content: "Users & Permissions | Team Core" },
    { property: "og:description", content: "Team Core account directory and access management." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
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
  const [accountType, setAccountType] = useState("all");
  const [role, setRole] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sort, setSort] = useState("newest");
  const [search, setSearch] = useState("");
  useEffect(() => { const timer = setTimeout(() => { setSearch(q); setPage(1); }, 250); return () => clearTimeout(timer); }, [q]);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; action: "deactivate" | "activate" | "archive" | "delete" | "unlink" } | null>(
    null,
  );
  const { hasPermission, me } = usePermissions();
  const canManage = hasPermission("users.manage");
  const canManageRoles = hasPermission("roles.manage");
  const qc = useQueryClient();

  const filters = { q: search || undefined, status, role, accountType, page, pageSize, sort };
  const fetchUsers = useServerFn(listUsers);
  const archiveAccount = useServerFn(archiveUser);
  const deleteAccount = useServerFn(deleteUser);
  const fetchDependencies = useServerFn(getUserDependencies);
  const { data: filterRoles } = useQuery({ queryKey: qk.roles.list(), queryFn: () => listRoles() });
  const dependencies = useQuery({
    queryKey: ["user-dependencies", confirm?.id],
    queryFn: () => { if (!confirm) throw new Error("Select an account"); return fetchDependencies({ data: { id: confirm.id } }); },
    enabled: confirm?.action === "delete",
  });
  const lifecycle = useMutation({
    mutationFn: (target: { id: string; action: "archive" | "delete" | "unlink" }) => target.action === "delete"
      ? deleteAccount({ data: { id: target.id } }) : archiveAccount({ data: { id: target.id, removeLogin: target.action === "unlink" } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: qk.users.all }); toast.success("Account updated"); setConfirm(null); },
    onError: (e: Error) => toast.error(e.message),
  });
  const { data, isLoading, error } = useQuery({
    queryKey: qk.users.list(filters),
    queryFn: () => fetchUsers({ data: filters }),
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

      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {([["total", "Total accounts"], ["staff", "Staff & admins"], ["players", "Players"], ["pending", "Pending"], ["archived", "Inactive / archived"]] as const).map(([key, label]) => (
          <div key={key} className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{data?.summary[key] ?? "—"}</p>
          </div>
        ))}
      </div>
      <Tabs value={accountType} onValueChange={(v) => { setAccountType(v); setPage(1); }}>
        <TabsList className="h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="all">All users</TabsTrigger>
          <TabsTrigger value="staff">Staff & admins</TabsTrigger>
          <TabsTrigger value="players">Players</TabsTrigger>
          <TabsTrigger value="pending">Pending approval</TabsTrigger>
          <TabsTrigger value="archived">Inactive / archived</TabsTrigger>
        </TabsList>
      </Tabs>
      {canManage && (
        <div className="border-y border-border py-4">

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
        </div>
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
        <Select value={role} onValueChange={(v) => { setRole(v); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Filter by role"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All roles</SelectItem>{filterRoles?.map((r) => <SelectItem key={r.id} value={r.key}>{r.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>{[["all", "All statuses"], ["active", "Active"], ["invited", "Invited"], ["suspended", "Deactivated"], ["archived", "Archived"]].map(([v, label]) => <SelectItem key={v} value={v}>{label}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => { setSort(v); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Sort users"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="newest">Newest first</SelectItem><SelectItem value="name">Name A–Z</SelectItem><SelectItem value="last_login">Last login</SelectItem></SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data?.rows.length ? (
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
                <TableHead>Type / roles</TableHead>
                <TableHead>Player record</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last login</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {data.rows.map((u) => (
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
                      <Badge variant="outline">{u.player_link !== "none" || u.roles.some((r) => r.key === "player") ? "Player" : "Staff"}</Badge>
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
                    {u.player && <div className="mb-1 text-xs font-medium">{u.player.jersey_number != null ? `#${u.player.jersey_number} · ` : ""}{u.player.position ?? "—"}</div>}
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
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${u.display_name || u.full_name || u.email}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setSelected(u.id)}>Manage & roles</DropdownMenuItem>
                        {canManage && <>
                          <DropdownMenuItem onSelect={() => setSelected(u.id)}>Reset password</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem disabled={u.id === me?.user.id} onSelect={() => setConfirm({ id: u.id, action: u.status === "active" ? "deactivate" : "activate" })}>{u.status === "invited" ? "Approve" : u.status === "active" ? "Deactivate" : "Activate"}</DropdownMenuItem>
                          <DropdownMenuItem disabled={u.id === me?.user.id || u.status === "archived"} onSelect={() => setConfirm({ id: u.id, action: "archive" })}><Archive className="mr-2 h-4 w-4" />Archive</DropdownMenuItem>
                          <DropdownMenuItem disabled={u.id === me?.user.id} onSelect={() => setConfirm({ id: u.id, action: "delete" })} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" />Delete permanently</DropdownMenuItem>
                        </>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {data && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <span className="text-xs text-muted-foreground">Showing {data.totalCount ? (data.page - 1) * data.pageSize + 1 : 0}–{Math.min(data.page * data.pageSize, data.totalCount)} of {data.totalCount} users</span>
        <div className="flex items-center gap-2">
          <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
            <SelectTrigger className="w-28" aria-label="Users per page"><SelectValue /></SelectTrigger>
            <SelectContent>{[10,25,50].map((n) => <SelectItem key={n} value={String(n)}>{n} / page</SelectItem>)}</SelectContent>
          </Select>
          <Button size="icon" variant="outline" aria-label="Previous page" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="text-xs tabular-nums">{data.page} / {data.totalPages}</span>
          <Button size="icon" variant="outline" aria-label="Next page" disabled={data.page >= data.totalPages} onClick={() => setPage(data.page + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>}

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.action === "delete" ? "Delete account permanently?" : confirm?.action === "unlink" ? "Remove login only?" : confirm?.action === "archive" ? "Archive account?" : confirm?.action === "deactivate" ? "Deactivate account?" : "Activate account?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.action === "delete" ? "Permanent deletion cannot be undone. Accounts with player or historical records must be archived instead." : confirm?.action === "unlink" ? "The login will be permanently removed. The archived profile and all player and match records remain; this does not detach or delete the player." : confirm?.action === "archive" ? "Access will be blocked. Player records, roles and team history are preserved." : confirm?.action === "deactivate" ? "Access will be blocked until reactivation. No records will be deleted." : "The account will regain access. A removed login cannot be restored."}
            </AlertDialogDescription>
            {confirm?.action === "delete" && <div className="mt-3 text-sm">
              {dependencies.isLoading ? "Checking linked records…" : dependencies.error ? <p className="text-destructive">Unable to verify linked records. Deletion is blocked.</p> : dependencies.data?.length ? <>
                <p className="font-medium">Historical records found — permanent deletion is blocked.</p>
                <ul className="mt-2 max-h-40 overflow-y-auto text-xs text-muted-foreground">{dependencies.data.map((d) => <li key={`${d.table}.${d.column}`}>{d.table.replaceAll("_", " ")}: {d.count}</li>)}</ul>
                <div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => setConfirm({ id: confirm.id, action: "archive" })}><Archive className="mr-2 h-4 w-4" />Archive instead</Button><Button variant="outline" onClick={() => setConfirm({ id: confirm.id, action: "unlink" })}><Unlink className="mr-2 h-4 w-4" />Remove login only</Button></div>
              </> : "No linked player or historical records found."}
            </div>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={confirm?.action === "delete" || confirm?.action === "unlink" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
              onClick={(e) => {
                e.preventDefault();
                if (!confirm) return;
                if (confirm.action === "deactivate") deactivate.mutate(confirm.id);
                else if (confirm.action === "activate") reactivate.mutate(confirm.id);
                else lifecycle.mutate({ id: confirm.id, action: confirm.action });
              }}
              disabled={deactivate.isPending || reactivate.isPending || lifecycle.isPending || (confirm?.action === "delete" && (dependencies.isLoading || !!dependencies.error || !dependencies.data || dependencies.data.length > 0))}
            >
              {(deactivate.isPending || reactivate.isPending) && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {lifecycle.isPending ? "Saving…" : confirm?.action === "delete" ? "Delete permanently" : confirm?.action === "unlink" ? "Remove login" : confirm?.action === "archive" ? "Archive" : confirm?.action === "deactivate" ? "Deactivate" : "Activate"}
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
  function requireUserId() { if (!userId) throw new Error("Select an account"); return userId; }
  const { data: user, isLoading } = useQuery({
    queryKey: qk.users.detail(userId ?? ""),
    queryFn: () => getUser({ data: { id: requireUserId() } }),
    enabled: !!userId,
  });
  const { data: roles } = useQuery({
    queryKey: qk.roles.list(),
    queryFn: () => listRoles(),
    enabled: !!userId,
  });

  const save = useMutation({
    mutationFn: (payload: { full_name: string; display_name: string; phone: string }) =>
      updateUser({ data: { id: requireUserId(), ...payload } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.users.all });
      toast.success("Saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const assign = useMutation({
    mutationFn: (roleId: string) => assignRole({ data: { userId: requireUserId(), roleId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users.all }),
    onError: (e: Error) => toast.error(e.message),
  });
  const revoke = useMutation({
    mutationFn: (roleId: string) => revokeRole({ data: { userId: requireUserId(), roleId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users.all }),
    onError: (e: Error) => toast.error(e.message),
  });

  const [form, setForm] = useState({ full_name: "", display_name: "", phone: "" });
  const [pw, setPw] = useState({ password: "", confirm: "" });
  const setPassword = useMutation({
    mutationFn: (password: string) => setUserPassword({ data: { id: requireUserId(), password } }),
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
