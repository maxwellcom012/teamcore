import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Pencil,
  CalendarClock,
  Bandage,
  Archive,
  ArchiveRestore,
  Upload,
  Trash2,
  ExternalLink,
  CalendarCheck,
} from "lucide-react";
import { useRef, useState } from "react";

import { PlayerProfileStatisticsView } from "@/components/player-profile";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import {
  archivePlayer,
  clearPlayerPhoto,
  getPlayer,
  restorePlayer,
  setPlayerPhoto,
} from "@/lib/players.functions";
import { listInjuriesForPlayer } from "@/lib/injuries.functions";
import { listPlayerAvailability } from "@/lib/availability.functions";
import { getPlayerAttendanceHistory } from "@/lib/attendance.functions";
import { getPlayerWellnessHistory } from "@/lib/wellness.functions";
import { AttendanceStatusBadge, SessionTypeBadge } from "@/components/attendance/attendance-badges";
import { ScoreBadge } from "@/components/wellness/score-badge";
import { qk } from "@/lib/query-keys";
import { PlayerPhoto } from "@/components/players/player-photo";
import { AvailabilityBadge, SourceBadge } from "@/components/players/availability-badge";
import { InjurySeverityBadge, InjuryStatusBadge } from "@/components/injuries/injury-badges";
import { WellnessAnalyticsCard } from "@/components/analytics/wellness-analytics-card";
import { AttendanceAnalyticsCard } from "@/components/analytics/attendance-analytics-card";
import { InjuryAnalyticsCard } from "@/components/analytics/injury-analytics-card";
import { AvailabilityTimelineCard } from "@/components/analytics/availability-timeline-card";
import { WellnessInjuryCorrelationCard } from "@/components/analytics/wellness-injury-correlation-card";
import { LoadAnalyticsCard } from "@/components/analytics/load-analytics-card";

import { usePermissions } from "@/hooks/use-permissions";
import { format } from "date-fns";
import { compressImage } from "@/lib/image-compress";

export const Route = createFileRoute("/_authenticated/players/$id/")({
  component: PlayerProfilePage,
});

const MAX_BYTES = 4 * 1024 * 1024;

function PlayerProfilePage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { hasPermission, isModuleActive } = usePermissions();
  const canManage = hasPermission("players.manage");
  const canViewInjuries =
    isModuleActive("injuries") &&
    (hasPermission("injuries.view") || hasPermission("injuries.manage"));
  const canViewAvailability =
    hasPermission("availability.view") || hasPermission("availability.manage");
  const canViewAttendance = hasPermission("attendance.view") || hasPermission("attendance.manage");
  const canViewWellness = hasPermission("wellness.view") || hasPermission("wellness.manage");
  const canViewLoad =
    hasPermission("srpe.view") || hasPermission("srpe.manage") || hasPermission("load.view");

  const fileRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<"profile" | "statistics">("statistics");

  const playerQuery = useQuery({
    queryKey: qk.players.detail(id),
    queryFn: () => getPlayer({ data: { id } }),
  });

  const injuriesQuery = useQuery({
    queryKey: qk.injuries.forPlayer(id),
    queryFn: () => listInjuriesForPlayer({ data: { playerId: id } }),
    enabled: canViewInjuries,
  });

  const availabilityQuery = useQuery({
    queryKey: qk.availability.list(id),
    queryFn: () => listPlayerAvailability({ data: { playerId: id } }),
    enabled: canViewAvailability,
  });

  const attendanceQuery = useQuery({
    queryKey: qk.attendance.forPlayer(id),
    queryFn: () => getPlayerAttendanceHistory({ data: { playerId: id, limit: 20 } }),
    enabled: canViewAttendance,
  });

  const wellnessQuery = useQuery({
    queryKey: qk.wellness.forPlayer(id),
    queryFn: () => getPlayerWellnessHistory({ data: { playerId: id, limit: 20 } }),
    enabled: canViewWellness,
  });

  const archive = useMutation({
    mutationFn: () => archivePlayer({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.players.all });
      qc.invalidateQueries({ queryKey: qk.players.detail(id) });
      toast.success("Player archived");
      navigate({ to: "/players" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const restore = useMutation({
    mutationFn: () => restorePlayer({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.players.detail(id) });
      qc.invalidateQueries({ queryKey: qk.players.all });
      toast.success("Player restored");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setPhoto = useMutation({
    mutationFn: (path: string) => setPlayerPhoto({ data: { playerId: id, path } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.players.detail(id) });
      toast.success("Photo updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removePhoto = useMutation({
    mutationFn: () => clearPlayerPhoto({ data: { playerId: id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.players.detail(id) });
      toast.success("Photo removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) return toast.error("Choose an image file");
    if (file.size > MAX_BYTES) return toast.error("Image is larger than 4 MB");
    const upload =
      file.type === "image/svg+xml"
        ? file
        : await compressImage(file, { maxDim: 1024, quality: 0.82 });
    const ext = upload.name.split(".").pop() ?? "jpg";
    const path = `${id}/photo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("player-photos")
      .upload(path, upload, { upsert: false, contentType: upload.type, cacheControl: "31536000" });
    if (error) return toast.error(error.message);
    await setPhoto.mutateAsync(path);
    if (fileRef.current) fileRef.current.value = "";
  }

  if (playerQuery.isLoading) return <LoadingRows rows={8} />;
  if (playerQuery.error)
    return (
      <ErrorState
        message={(playerQuery.error as Error).message}
        reset={() => playerQuery.refetch()}
      />
    );
  const p = playerQuery.data!;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title={p.full_name ?? `${p.first_name} ${p.last_name}`}
        description={p.display_name && p.display_name !== p.full_name ? p.display_name : undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/players/compare" search={{ players: id }}>
                <ExternalLink className="mr-1.5 h-4 w-4" /> Compare
              </Link>
            </Button>
            {canViewAvailability && (
              <Button asChild variant="outline" size="sm">
                <Link to="/players/$id/availability" params={{ id }}>
                  <CalendarClock className="mr-1.5 h-4 w-4" />
                  Availability
                </Link>
              </Button>
            )}
            {canManage && (
              <Button asChild size="sm">
                <Link to="/players/$id/edit" params={{ id }}>
                  <Pencil className="mr-1.5 h-4 w-4" /> Edit
                </Link>
              </Button>
            )}
            {canManage &&
              (p.deleted_at ? (
                <Button variant="outline" size="sm" onClick={() => restore.mutate()}>
                  <ArchiveRestore className="mr-1.5 h-4 w-4" /> Restore
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (confirm("Archive this player?")) archive.mutate();
                  }}
                >
                  <Archive className="mr-1.5 h-4 w-4" /> Archive
                </Button>
              ))}
          </div>
        }
      />

      <div className="flex gap-1 rounded-lg bg-muted/50 p-1 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("statistics")}
          className={`rounded-md px-3 py-1.5 text-sm ${
            activeTab === "statistics"
              ? "bg-background shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Statistics
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          className={`rounded-md px-3 py-1.5 text-sm ${
            activeTab === "profile"
              ? "bg-background shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Profile
        </button>
        <Link
          to="/players/$id/intelligence"
          params={{ id }}
          className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          Intelligence
        </Link>
      </div>

      {p.deleted_at && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800">
          This player is archived.
        </div>
      )}

      {activeTab === "statistics" ? (
        <PlayerProfileStatisticsView playerId={id} />
      ) : (


      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-sm">Identity</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            <PlayerPhoto
              path={p.photo_path}
              fallbackText={p.full_name ?? undefined}
              className="h-32 w-32"
            />
            {canManage && (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                  <Upload className="mr-1.5 h-4 w-4" /> {p.photo_path ? "Replace" : "Upload"}
                </Button>
                {p.photo_path && (
                  <Button size="sm" variant="ghost" onClick={() => removePhoto.mutate()}>
                    <Trash2 className="mr-1.5 h-4 w-4" /> Remove
                  </Button>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFile(f);
                  }}
                />
              </div>
            )}
            <div className="w-full space-y-1 text-sm">
              <InfoRow
                label="Jersey"
                value={p.jersey_number != null ? `#${p.jersey_number}` : "—"}
              />
              <InfoRow label="Position" value={p.primary_position ?? "—"} />
              {p.secondary_position && <InfoRow label="Secondary" value={p.secondary_position} />}
              <InfoRow label="Preferred foot" value={p.preferred_foot ?? "—"} />
              <InfoRow
                label="Availability"
                value={<AvailabilityBadge state={p.current_availability} />}
              />
              <InfoRow
                label="Status"
                value={
                  <Badge variant="outline" className="capitalize">
                    {p.status}
                  </Badge>
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Personal information</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <InfoRow label="First name" value={p.first_name} />
            <InfoRow label="Last name" value={p.last_name} />
            <InfoRow label="Display name" value={p.display_name ?? "—"} />
            <InfoRow label="Date of birth" value={p.date_of_birth ?? "—"} />
            <InfoRow label="Nationality" value={p.nationality ?? "—"} />
            <InfoRow label="Joined" value={p.joined_at ?? "—"} />
            <InfoRow label="Height" value={p.height_cm != null ? `${p.height_cm} cm` : "—"} />
            <InfoRow label="Weight" value={p.weight_kg != null ? `${p.weight_kg} kg` : "—"} />
            <div className="col-span-2">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Notes</div>
              <div className="mt-1 whitespace-pre-wrap text-sm">{p.notes || "—"}</div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-sm">Football & season</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <InfoRow label="Primary position" value={p.primary_position ?? "—"} />
            <InfoRow label="Secondary position" value={p.secondary_position ?? "—"} />
            <InfoRow label="Season" value={p.season?.name ?? "—"} />
            <InfoRow
              label="Season dates"
              value={p.season?.start_date ? `${p.season.start_date} → ${p.season.end_date}` : "—"}
            />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-sm">Availability</CardTitle>
            {canViewAvailability && (
              <Button asChild size="sm" variant="ghost">
                <Link to="/players/$id/availability" params={{ id }}>
                  Manage <ExternalLink className="ml-1 h-3 w-3" />
                </Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {!canViewAvailability ? (
              <p className="text-sm text-muted-foreground">
                You lack permission to view availability.
              </p>
            ) : availabilityQuery.isLoading ? (
              <LoadingRows rows={3} />
            ) : (availabilityQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No availability records yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(availabilityQuery.data ?? []).slice(0, 5).map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <AvailabilityBadge state={row.state} />
                      <SourceBadge source={row.source} />
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(row.effective_from), "PPP")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-sm">Linked account</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {p.profile ? (
              <div className="flex flex-col gap-1">
                <span className="font-medium">
                  {p.profile.full_name || p.profile.display_name || "—"}
                </span>
                <span className="text-xs text-muted-foreground">{p.profile.email}</span>
                {p.profile.phone && (
                  <span className="text-xs text-muted-foreground">{p.profile.phone}</span>
                )}
                <Badge variant="outline" className="mt-1 w-fit capitalize">
                  {p.profile.status}
                </Badge>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No linked account.</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Bandage className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-sm">Injury history</CardTitle>
              {p.open_injury_count > 0 && (
                <Badge variant="outline" className="bg-red-500/10 text-red-600">
                  {p.open_injury_count} open
                </Badge>
              )}
            </div>
            {canViewInjuries && (
              <Button asChild size="sm" variant="ghost">
                <Link to="/injuries" search={{ playerId: id }}>
                  View all
                </Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {!canViewInjuries ? (
              <p className="text-sm text-muted-foreground">You lack permission to view injuries.</p>
            ) : injuriesQuery.isLoading ? (
              <LoadingRows rows={3} />
            ) : (injuriesQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No injury history.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(injuriesQuery.data ?? []).slice(0, 5).map((inj) => (
                  <li
                    key={inj.id}
                    className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                  >
                    <Link
                      to="/injuries/$id"
                      params={{ id: inj.id }}
                      className="flex flex-col leading-tight"
                    >
                      <span className="font-medium">{inj.injury_type}</span>
                      <span className="text-xs text-muted-foreground">
                        {inj.body_area ?? "—"} · {inj.injured_on}
                      </span>
                    </Link>
                    <div className="flex items-center gap-1">
                      <InjurySeverityBadge severity={inj.severity} />
                      <InjuryStatusBadge status={inj.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-sm">Attendance history</CardTitle>
            </div>
            {canViewAttendance && (
              <Button asChild size="sm" variant="ghost">
                <Link to="/attendance">View full attendance history</Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {!canViewAttendance ? (
              <p className="text-sm text-muted-foreground">
                You lack permission to view attendance.
              </p>
            ) : attendanceQuery.isLoading ? (
              <LoadingRows rows={3} />
            ) : (attendanceQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No attendance records yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(attendanceQuery.data ?? []).map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                  >
                    <Link
                      to="/attendance/$id"
                      params={{ id: row.session_id }}
                      className="flex flex-col leading-tight"
                    >
                      <span className="font-medium">{row.session_title}</span>
                      <span className="text-xs text-muted-foreground">{row.session_date}</span>
                    </Link>
                    <div className="flex items-center gap-1">
                      <SessionTypeBadge type={row.session_type} />
                      <AttendanceStatusBadge status={row.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-sm">Wellness history</CardTitle>
            {canViewWellness && (
              <Button asChild size="sm" variant="ghost">
                <Link to="/wellness/dashboard">View team wellness</Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {!canViewWellness ? (
              <p className="text-sm text-muted-foreground">You lack permission to view wellness.</p>
            ) : wellnessQuery.isLoading ? (
              <LoadingRows rows={3} />
            ) : (wellnessQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No wellness submissions yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(wellnessQuery.data ?? []).map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                  >
                    <div className="flex flex-col leading-tight">
                      <span className="font-medium">{row.submission_date}</span>
                      {row.notes && (
                        <span className="text-xs text-muted-foreground">{row.notes}</span>
                      )}
                    </div>
                    <ScoreBadge score={row.score} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {canViewAvailability && <AvailabilityTimelineCard playerId={id} />}
        {canViewWellness && <WellnessAnalyticsCard playerId={id} />}
        {canViewAttendance && <AttendanceAnalyticsCard playerId={id} />}
        {canViewInjuries && <InjuryAnalyticsCard playerId={id} />}
        {canViewLoad && <LoadAnalyticsCard playerId={id} />}

        {canViewWellness && canViewInjuries && <WellnessInjuryCorrelationCard playerId={id} />}

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-sm">Audit summary</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <InfoRow label="Created" value={format(new Date(p.created_at), "PPP p")} />
            <InfoRow label="Updated" value={format(new Date(p.updated_at), "PPP p")} />
            <InfoRow label="Total injuries" value={String(p.total_injury_count)} />
            <InfoRow label="Open injuries" value={String(p.open_injury_count)} />
          </CardContent>
        </Card>
      </div>
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border/40 py-1.5 last:border-0">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="text-sm">{value}</span>
    </div>
  );
}
