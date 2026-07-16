import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { AttendanceSessionForm } from "@/components/attendance/session-form";
import type {
  AttendanceSessionFormValues,
  AttendanceSessionSubmitValues,
} from "@/components/attendance/session-schema";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import { enqueueCreateSession } from "@/lib/offline/attendance-outbox";
import { drainOnce } from "@/lib/offline/sync-engine";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/attendance/new")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "attendance.manage" }),
  component: NewAttendancePage,
});

const today = new Date().toISOString().slice(0, 10);

function NewAttendancePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { profile } = usePermissions();

  const initial: AttendanceSessionFormValues = {
    title: "",
    session_type: "training",
    session_date: today,
    duration_minutes: 90,
    notes: null,
  };

  async function handleSubmit(v: AttendanceSessionSubmitValues) {
    const localId = await enqueueCreateSession({
      title: v.title,
      session_type: v.session_type,
      session_date: v.session_date,
      duration_minutes: v.duration_minutes,
      notes: v.notes,
      createdBy: {
        id: profile?.id ?? null,
        name: profile?.display_name || profile?.full_name || profile?.email || null,
      },
    });
    qc.invalidateQueries({ queryKey: qk.attendance.all });
    qc.invalidateQueries({ queryKey: ["attendance", "local-sessions"] });

    if (typeof navigator !== "undefined" && navigator.onLine) {
      toast.success("Session created");
      // Try to sync immediately so the id becomes a real server id before
      // the user opens the marking screen. If it fails, we still navigate to
      // the local id; the sync engine will retry.
      void drainOnce();
    } else {
      toast.success("Session saved offline — will sync when online");
    }
    navigate({ to: "/attendance/$id/mark", params: { id: localId } });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Training" title="New attendance session" />
      <AttendanceSessionForm
        mode="create"
        defaultValues={initial}
        onSubmit={handleSubmit}
        onCancel={() => navigate({ to: "/attendance" })}
      />
    </div>
  );
}
