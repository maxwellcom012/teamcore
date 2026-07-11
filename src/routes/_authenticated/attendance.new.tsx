import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { AttendanceSessionForm } from "@/components/attendance/session-form";
import type {
  AttendanceSessionFormValues,
  AttendanceSessionSubmitValues,
} from "@/components/attendance/session-schema";
import { createAttendanceSession } from "@/lib/attendance.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/attendance/new")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "attendance.manage" }),
  component: NewAttendancePage,
});

const today = new Date().toISOString().slice(0, 10);

function NewAttendancePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const initial: AttendanceSessionFormValues = {
    title: "",
    session_type: "training",
    session_date: today,
    duration_minutes: 90,
    notes: null,
  };


  const mutation = useMutation({
    mutationFn: (v: AttendanceSessionSubmitValues) => createAttendanceSession({ data: v }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: qk.attendance.all });

      qc.invalidateQueries({ queryKey: qk.srpe.all });
      toast.success("Session created");
      navigate({ to: "/attendance/$id/mark", params: { id: res.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Training" title="New attendance session" />
      <AttendanceSessionForm
        mode="create"
        defaultValues={initial}
        submitting={mutation.isPending}
        onSubmit={async (v) => {
          await mutation.mutateAsync(v);
        }}
        onCancel={() => navigate({ to: "/attendance" })}
      />
    </div>
  );
}
