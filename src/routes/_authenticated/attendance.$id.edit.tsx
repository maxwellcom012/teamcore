import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { LoadingForm } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { AttendanceSessionForm } from "@/components/attendance/session-form";
import type {
  AttendanceSessionFormValues,
  AttendanceSessionSubmitValues,
} from "@/components/attendance/session-schema";
import { getAttendanceSession } from "@/lib/attendance.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import {
  enqueueUpdateSession,
  getLocalSession,
  isLocalId,
  resolveSessionAlias,
} from "@/lib/offline/attendance-outbox";
import { drainOnce } from "@/lib/offline/sync-engine";

export const Route = createFileRoute("/_authenticated/attendance/$id/edit")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "attendance.manage" }),
  component: EditAttendancePage,
});

function EditAttendancePage() {
  const { id: routeId } = Route.useParams();
  const id = resolveSessionAlias(routeId);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const isLocal = isLocalId(id);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.attendance.detail(id),
    queryFn: async () => {
      if (isLocal) {
        const local = await getLocalSession(id);
        if (!local) throw new Error("Local session not found");
        return {
          id: local.id,
          title: local.title,
          session_type: local.session_type,
          session_date: local.session_date,
          duration_minutes: local.duration_minutes,
          notes: local.notes,
        };
      }
      // Prefer server; fall back to local cache when offline.
      try {
        return await getAttendanceSession({ data: { id } });
      } catch (err) {
        const cached = await getLocalSession(id);
        if (cached) {
          return {
            id: cached.id,
            title: cached.title,
            session_type: cached.session_type,
            session_date: cached.session_date,
            duration_minutes: cached.duration_minutes,
            notes: cached.notes,
          };
        }
        throw err;
      }
    },
    networkMode: "offlineFirst",
  });

  async function handleSubmit(v: AttendanceSessionSubmitValues) {
    // Duration is measured by the live session timer, so it is preserved as-is.
    await enqueueUpdateSession(id, {
      ...v,
      duration_minutes: (data as { duration_minutes?: number | null })?.duration_minutes ?? null,
    });
    qc.invalidateQueries({ queryKey: qk.attendance.all });
    qc.invalidateQueries({ queryKey: qk.attendance.detail(id) });
    qc.invalidateQueries({ queryKey: ["attendance", "local-sessions"] });
    if (typeof navigator !== "undefined" && navigator.onLine) {
      toast.success("Session updated");
      void drainOnce();
    } else {
      toast.success("Update queued — will sync when online");
    }
    navigate({ to: "/attendance/$id", params: { id } });
  }

  if (isLoading) return <LoadingForm />;
  if (error) return <ErrorState message={(error as Error).message} reset={() => refetch()} />;
  if (!data) return null;

  const initial: AttendanceSessionFormValues = {
    title: data.title,
    session_type: data.session_type,
    session_date: data.session_date,
    
    notes: data.notes ?? null,
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Training" title="Edit attendance session" />
      <AttendanceSessionForm
        mode="edit"
        defaultValues={initial}
        onSubmit={handleSubmit}
        onCancel={() => navigate({ to: "/attendance/$id", params: { id } })}
      />
    </div>
  );
}
