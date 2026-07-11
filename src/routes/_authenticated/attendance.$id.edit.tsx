import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { LoadingForm } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { AttendanceSessionForm } from "@/components/attendance/session-form";
import type {
  AttendanceSessionFormValues,
  AttendanceSessionSubmitValues,
} from "@/components/attendance/session-schema";
import {
  getAttendanceSession,
  updateAttendanceSession,
} from "@/lib/attendance.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/attendance/$id/edit")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "attendance.manage" }),
  component: EditAttendancePage,
});

function EditAttendancePage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.attendance.detail(id),
    queryFn: () => getAttendanceSession({ data: { id } }),
  });

  const mutation = useMutation({
    mutationFn: (v: AttendanceSessionSubmitValues) =>
      updateAttendanceSession({ data: { id, ...v } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.attendance.all });

      qc.invalidateQueries({ queryKey: qk.srpe.all });
      qc.invalidateQueries({ queryKey: qk.attendance.detail(id) });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success("Session updated");
      navigate({ to: "/attendance/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <LoadingForm />;
  if (error)
    return <ErrorState message={(error as Error).message} reset={() => refetch()} />;
  if (!data) return null;

  const initial: AttendanceSessionFormValues = {
    title: data.title,
    session_type: data.session_type,
    session_date: data.session_date,
    duration_minutes: (data as { duration_minutes: number | null }).duration_minutes ?? null,
    notes: data.notes ?? null,
  };


  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Training" title="Edit attendance session" />
      <AttendanceSessionForm
        mode="edit"
        defaultValues={initial}
        submitting={mutation.isPending}
        onSubmit={async (v) => {
          await mutation.mutateAsync(v);
        }}
        onCancel={() => navigate({ to: "/attendance/$id", params: { id } })}
      />
    </div>
  );
}
