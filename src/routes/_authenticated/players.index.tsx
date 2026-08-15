import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Users, ChevronLeft, ChevronRight, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlayerPhoto } from "@/components/players/player-photo";
import { AvailabilityBadge } from "@/components/players/availability-badge";
import { listDeletedPlayers, listPlayers, restorePlayer } from "@/lib/players.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { SortableHead, useTableSort } from "@/components/common/sortable-table";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";


const POSITIONS = [
  "GK",
  "CB",
  "LB",
  "RB",
  "LWB",
  "RWB",
  "CDM",
  "CM",
  "CAM",
  "LM",
  "RM",
  "LW",
  "RW",
  "CF",
  "ST",
  "SS",
];
const STATUSES = ["active", "injured", "suspended", "unavailable"];

export const Route = createFileRoute("/_authenticated/players/")({
  component: PlayersIndex,
});

function PlayersIndex() {
  const { hasPermission, me } = usePermissions();
  const canManage = hasPermission("players.manage");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [position, setPosition] = useState("all");
  const [seasonId, setSeasonId] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const filters = useMemo(
    () => ({ q, status, position, seasonId, page, pageSize }),
    [q, status, position, seasonId, page],
  );

  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
    enabled: !!me,
  });

  const [view, setView] = useState<"active" | "archived">("active");
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...qk.players.list({ q, status, position, seasonId }), page, pageSize],
    queryFn: () => listPlayers({ data: filters }),
    enabled: !!me,
  });

  const archivedQuery = useQuery({
    queryKey: [...qk.players.all, "deleted"],
    queryFn: () => listDeletedPlayers(),
    enabled: !!me && canManage && view === "archived",
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => restorePlayer({ data: { id } }),
    onSuccess: () => {
      toast.success("Player restored");
      queryClient.invalidateQueries({ queryKey: qk.players.all });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sort = useTableSort<
    | "full_name"
    | "jersey_number"
    | "primary_position"
    | "season_name"
    | "current_availability"
    | "status"
  >("full_name", "asc");
  const sortedRows = sort.apply(data?.rows ?? [], {
    full_name: (p) => p.full_name,
    jersey_number: (p) => p.jersey_number,
    primary_position: (p) => p.primary_position,
    season_name: (p) => p.season_name,
    current_availability: (p) => p.current_availability,
    status: (p) => p.status,
  });

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Players"
        description="Manage the squad roster, roles, positions and availability."
        actions={
          canManage ? (
            <Button asChild size="sm">
              <Link to="/players/new">
                <Plus className="mr-1.5 h-4 w-4" />
                New player
              </Link>
            </Button>
          ) : null
        }
      />

      {canManage && (
        <Tabs value={view} onValueChange={(v) => setView(v as "active" | "archived")}>
          <TabsList>
            <TabsTrigger value="active">Roster</TabsTrigger>
            <TabsTrigger value="archived">
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Archived
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {view === "archived" ? (
        archivedQuery.isLoading ? (
          <LoadingRows rows={5} />
        ) : archivedQuery.error ? (
          <ErrorState
            message={(archivedQuery.error as Error).message}
            reset={() => archivedQuery.refetch()}
          />
        ) : (archivedQuery.data ?? []).length === 0 ? (
          <EmptyState
            icon={Trash2}
            title="No archived players"
            description="Deleted player records will appear here and can be restored."
          />
        ) : (
          <div className="rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Player</TableHead>
                  <TableHead>Linked account</TableHead>
                  <TableHead>#</TableHead>
                  <TableHead>Deleted</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(archivedQuery.data ?? []).map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.full_name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {p.profile?.email ?? "—"}
                    </TableCell>
                    <TableCell>{p.jersey_number ?? "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {p.deleted_at ? new Date(p.deleted_at).toLocaleDateString() : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={restoreMutation.isPending}
                        onClick={() => restoreMutation.mutate(p.id)}
                      >
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        Restore
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )
      ) : (
        <>
      <div className="flex flex-wrap items-center gap-2">

        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name…"
            className="pl-8"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={position}
          onValueChange={(v) => {
            setPosition(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Position" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All positions</SelectItem>
            {POSITIONS.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={seasonId}
          onValueChange={(v) => {
            setSeasonId(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Season" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All seasons</SelectItem>
            {(seasonsQuery.data ?? []).map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingRows rows={8} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : (data?.rows ?? []).length === 0 ? (
        <EmptyState
          icon={Users}
          title="No players yet"
          description="Add your first player to build the roster."
          action={
            canManage ? (
              <Button asChild size="sm">
                <Link to="/players/new">Add player</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableHead sort={sort} field="full_name">Player</SortableHead>
                  <SortableHead sort={sort} field="jersey_number">#</SortableHead>
                  <SortableHead sort={sort} field="primary_position">Position</SortableHead>
                  <SortableHead sort={sort} field="season_name">Season</SortableHead>
                  <SortableHead sort={sort} field="current_availability">Availability</SortableHead>
                  <SortableHead sort={sort} field="status">Status</SortableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedRows.map((p) => (
                  <TableRow key={p.id} className="cursor-pointer">
                    <TableCell>
                      <Link
                        to="/players/$id"
                        params={{ id: p.id }}
                        className="flex items-center gap-3"
                      >
                        <PlayerPhoto path={p.photo_path} fallbackText={p.full_name} />
                        <div className="flex flex-col leading-tight">
                          <span className="font-medium">{p.full_name}</span>
                          {p.profile?.email && (
                            <span className="text-xs text-muted-foreground">{p.profile.email}</span>
                          )}
                        </div>
                      </Link>
                    </TableCell>
                    <TableCell>{p.jersey_number ?? "—"}</TableCell>
                    <TableCell>{p.primary_position ?? "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {p.season_name ?? "—"}
                    </TableCell>
                    <TableCell>
                      <AvailabilityBadge state={p.current_availability} />
                      {p.open_injuries > 0 && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          {p.open_injuries} open injury{p.open_injuries === 1 ? "" : "ies"}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {p.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
            </span>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-2">
                Page {page} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
      )}
        </>
      )}
    </div>

  );
}
