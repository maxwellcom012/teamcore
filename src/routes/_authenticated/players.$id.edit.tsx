import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { PlayerForm } from "@/components/players/player-form";
import { PlayerPhotoEditor } from "@/components/players/player-photo-editor";
import type { PlayerFormValues, PlayerSubmitValues } from "@/components/players/player-schema";
import { LoadingForm } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { getPlayer, updatePlayer } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import type { PLAYER_POSITIONS, PLAYER_STATUSES, FEET } from "@/components/players/player-schema";

export const Route = createFileRoute("/_authenticated/players/$id/edit")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "players.manage" }),
  component: EditPlayerPage,
});

function EditPlayerPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.players.detail(id),
    queryFn: () => getPlayer({ data: { id } }),
  });

  const mutation = useMutation({
    mutationFn: (values: PlayerSubmitValues) => updatePlayer({ data: { id, ...values } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.players.all });
      qc.invalidateQueries({ queryKey: qk.players.detail(id) });
      toast.success("Player updated");
      navigate({ to: "/players/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <LoadingForm />;
  if (error) return <ErrorState message={(error as Error).message} reset={() => refetch()} />;
  if (!data) return null;

  const initial: PlayerFormValues = {
    profile_id: data.profile_id,
    season_id: data.season_id,
    first_name: data.first_name,
    last_name: data.last_name,
    display_name: data.display_name,
    date_of_birth: data.date_of_birth,
    nationality: data.nationality,
    height_cm: data.height_cm,
    weight_kg: data.weight_kg,
    preferred_foot: data.preferred_foot as (typeof FEET)[number] | null,
    primary_position: data.primary_position as (typeof PLAYER_POSITIONS)[number] | null,
    secondary_position: data.secondary_position as (typeof PLAYER_POSITIONS)[number] | null,
    jersey_number: data.jersey_number,
    status: data.status as (typeof PLAYER_STATUSES)[number],
    joined_at: data.joined_at,
    notes: data.notes,
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Squad" title={`Edit ${data.full_name}`} />
      <PlayerPhotoEditor playerId={id} path={data.photo_path} name={data.full_name ?? undefined} />
      <PlayerForm
        mode="edit"
        defaultValues={initial}
        currentProfileLabel={data.profile?.email ?? data.profile?.full_name ?? undefined}
        submitting={mutation.isPending}
        onSubmit={async (v) => {
          await mutation.mutateAsync(v);
        }}
        onCancel={() => navigate({ to: "/players/$id", params: { id } })}
      />
    </div>
  );
}
