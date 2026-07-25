import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { InjuryForm } from "@/components/injuries/injury-form";
import type { InjuryFormValues, InjurySubmitValues } from "@/components/injuries/injury-schema";
import { LoadingForm } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { getInjury, updateInjury } from "@/lib/injuries.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import type {
  INJURY_SEVERITY,
  INJURY_STATUS,
  BODY_SIDES,
} from "@/components/injuries/injury-schema";

export const Route = createFileRoute("/_authenticated/injuries/$id/edit")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "injuries.manage" }),
  component: EditInjuryPage,
});

function EditInjuryPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.injuries.detail(id),
    queryFn: () => getInjury({ data: { id } }),
  });

  const mutation = useMutation({
    mutationFn: (v: InjurySubmitValues) => updateInjury({ data: { id, ...v } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.injuries.all });

      qc.invalidateQueries({ queryKey: qk.srpe.all });
      qc.invalidateQueries({ queryKey: qk.injuries.detail(id) });
      qc.invalidateQueries({ queryKey: qk.players.all });
      qc.invalidateQueries({ queryKey: qk.availability.all });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success("Injury updated");
      navigate({ to: "/injuries/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <LoadingForm />;
  if (error) return <ErrorState message={(error as Error).message} reset={() => refetch()} />;
  if (!data) return null;

  const initial: InjuryFormValues = {
    player_id: data.player_id,
    season_id: data.season_id,
    injury_type: data.injury_type,
    body_area: data.body_area,
    body_side: data.body_side as (typeof BODY_SIDES)[number],
    mechanism: data.mechanism,
    severity: data.severity as (typeof INJURY_SEVERITY)[number],
    status: data.status as (typeof INJURY_STATUS)[number],
    injured_on: data.injured_on,
    expected_return_date: data.expected_return_date,
    actual_return_date: data.actual_return_date,
    notes: data.notes,
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Rehab" title="Edit injury" />
      <InjuryForm
        mode="edit"
        defaultValues={initial}
        lockPlayer
        currentPlayerLabel={data.player?.full_name ?? undefined}
        submitting={mutation.isPending}
        onSubmit={async (v) => {
          await mutation.mutateAsync(v);
        }}
        onCancel={() => navigate({ to: "/injuries/$id", params: { id } })}
      />
    </div>
  );
}
