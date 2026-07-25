import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { PlayerForm } from "@/components/players/player-form";
import type { PlayerFormValues, PlayerSubmitValues } from "@/components/players/player-schema";
import { createPlayer } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/players/new")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "players.manage" }),
  component: NewPlayerPage,
});

const empty: PlayerFormValues = {
  profile_id: "",
  season_id: null,
  first_name: "",
  last_name: "",
  display_name: null,
  date_of_birth: null,
  nationality: null,
  height_cm: null,
  weight_kg: null,
  preferred_foot: null,
  primary_position: null,
  secondary_position: null,
  jersey_number: null,
  status: "active",
  joined_at: null,
  notes: null,
};

function NewPlayerPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: (data: PlayerSubmitValues) => createPlayer({ data }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: qk.players.all });
      toast.success("Player created");
      navigate({ to: "/players/$id", params: { id: res.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Squad" title="New player" description="Add a player to the roster." />
      <PlayerForm
        mode="create"
        defaultValues={empty}
        submitting={mutation.isPending}
        onSubmit={async (v) => {
          await mutation.mutateAsync(v);
        }}
        onCancel={() => navigate({ to: "/players" })}
      />
    </div>
  );
}
