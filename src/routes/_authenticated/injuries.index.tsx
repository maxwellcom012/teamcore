import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bandage, Plus, Search } from "lucide-react";
import { z } from "zod";
import { fallback, zodValidator } from "@tanstack/zod-adapter";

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
import { listInjuries } from "@/lib/injuries.functions";
import { qk } from "@/lib/query-keys";
import { InjurySeverityBadge, InjuryStatusBadge } from "@/components/injuries/injury-badges";
import { usePermissions } from "@/hooks/use-permissions";

const searchSchema = z.object({
  playerId: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/_authenticated/injuries/")({
  validateSearch: zodValidator(searchSchema),
  component: InjuriesIndex,
});

function InjuriesIndex() {
  const { playerId } = Route.useSearch();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("injuries.manage");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [severity, setSeverity] = useState("all");

  const filters = useMemo(
    () => ({ q, status, severity, playerId: playerId || undefined }),
    [q, status, severity, playerId],
  );

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.injuries.list(filters),
    queryFn: () => listInjuries({ data: filters }),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title="Injuries"
        description="Manage injury records, return-to-play plans and history."
        actions={
          canManage ? (
            <Button asChild size="sm">
              <Link to="/injuries/new">
                <Plus className="mr-1.5 h-4 w-4" /> New injury
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search type or body area…"
            className="pl-8"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {["active", "recovering", "resolved", "chronic"].map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={severity} onValueChange={setSeverity}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Severity" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All severities</SelectItem>
            {["minor", "moderate", "severe", "season_ending"].map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s.replace("_", " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {playerId && (
          <Button variant="ghost" size="sm" asChild>
            <Link to="/injuries" search={{ playerId: "" }}>
              Clear player filter
            </Link>
          </Button>
        )}
      </div>

      {isLoading ? (
        <LoadingRows rows={6} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          icon={Bandage}
          title="No injuries recorded"
          description="When you record an injury it'll appear here."
          action={
            canManage ? (
              <Button asChild size="sm">
                <Link to="/injuries/new">Record injury</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Player</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Body</TableHead>
                <TableHead>Injured</TableHead>
                <TableHead>Expected return</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data ?? []).map((i) => (
                <TableRow key={i.id}>
                  <TableCell>
                    <Link
                      to="/players/$id"
                      params={{ id: i.player_id }}
                      className="hover:underline"
                    >
                      {i.player_name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link
                      to="/injuries/$id"
                      params={{ id: i.id }}
                      className="font-medium hover:underline"
                    >
                      {i.injury_type}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {i.body_area ?? "—"} {i.body_side !== "unspecified" ? `(${i.body_side})` : ""}
                  </TableCell>
                  <TableCell className="text-sm">{i.injured_on}</TableCell>
                  <TableCell className="text-sm">{i.expected_return_date ?? "—"}</TableCell>
                  <TableCell>
                    <InjurySeverityBadge severity={i.severity} />
                  </TableCell>
                  <TableCell>
                    <InjuryStatusBadge status={i.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
