import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { fallback, zodValidator } from "@tanstack/zod-adapter";

import { PageHeader } from "@/components/common/page-header";
import { InjuryForm } from "@/components/injuries/injury-form";
import type { InjuryFormValues, InjurySubmitValues } from "@/components/injuries/injury-schema";
import { createInjury } from "@/lib/injuries.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

const searchSchema = z.object({
  playerId: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/_authenticated/injuries/new")({
  validateSearch: zodValidator(searchSchema),
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "injuries.manage" }),
  component: NewInjuryPage,
});

const today = new Date().toISOString().slice(0, 10);

function NewInjuryPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { playerId } = useSearch({ from: "/_authenticated/injuries/new" });

  const initial: InjuryFormValues = {
    player_id: playerId || "",
    season_id: null,
    injury_type: "",
    body_area: null,
    body_side: "unspecified",
    mechanism: null,
    severity: "minor",
    status: "active",
    injured_on: today,
    expected_return_date: null,
    actual_return_date: null,
    notes: null,
  };

  const mutation = useMutation({
    mutationFn: (v: InjurySubmitValues) => createInjury({ data: v }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: qk.injuries.all });

      qc.invalidateQueries({ queryKey: qk.srpe.all });
      qc.invalidateQueries({ queryKey: qk.players.all });
      qc.invalidateQueries({ queryKey: qk.availability.all });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success("Injury recorded");
      navigate({ to: "/injuries/$id", params: { id: res.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Rehab" title="New injury" />
      <InjuryForm
        mode="create"
        defaultValues={initial}
        submitting={mutation.isPending}
        onSubmit={async (v) => {
          await mutation.mutateAsync(v);
        }}
        onCancel={() => navigate({ to: "/injuries" })}
      />
    </div>
  );
}
