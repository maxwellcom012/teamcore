import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import type { Resolver } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LoadingForm } from "@/components/common/loading-state";
import { listSeasons } from "@/lib/seasons.functions";
import { listLinkableProfiles } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import {
  FEET,
  PLAYER_POSITIONS,
  PLAYER_STATUSES,
  type PlayerFormValues,
  type PlayerSubmitValues,
  playerSchema,
} from "./player-schema";

interface PlayerFormProps {
  mode: "create" | "edit";
  defaultValues: PlayerFormValues;
  onSubmit: (values: PlayerSubmitValues) => Promise<void> | void;
  onCancel?: () => void;
  submitting?: boolean;
  currentProfileLabel?: string;
}

export function PlayerForm({
  mode,
  defaultValues,
  onSubmit,
  onCancel,
  submitting,
  currentProfileLabel,
}: PlayerFormProps) {
  const form = useForm<PlayerFormValues, unknown, PlayerSubmitValues>({
    resolver: zodResolver(playerSchema) as Resolver<PlayerFormValues, unknown, PlayerSubmitValues>,
    defaultValues,
  });

  const seasons = useQuery({ queryKey: qk.seasons, queryFn: () => listSeasons() });
  const linkables = useQuery({
    queryKey: ["linkable-profiles"],
    queryFn: () => listLinkableProfiles(),
    enabled: mode === "create",
  });

  if (mode === "create" && linkables.isLoading) return <LoadingForm />;

  const errors = form.formState.errors;

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={form.handleSubmit((v) => onSubmit(v))}
      noValidate
    >
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <Label>Linked user account</Label>
          {mode === "edit" ? (
            <Input value={currentProfileLabel ?? ""} readOnly disabled />
          ) : (
            <Select
              value={form.watch("profile_id") ?? ""}
              onValueChange={(v) => form.setValue("profile_id", v, { shouldDirty: true })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select user…" />
              </SelectTrigger>
              <SelectContent>
                {(linkables.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.full_name || p.display_name || p.email || p.id}
                    {p.has_archived_player ? " · archived player record (will be restored)" : ""}
                  </SelectItem>
                ))}

              </SelectContent>
            </Select>
          )}
          {errors.profile_id && (
            <p className="text-xs text-destructive">{errors.profile_id.message as string}</p>
          )}
          <p className="text-xs text-muted-foreground">
            Each player must be linked to an existing user account.
          </p>
        </div>

        <Field label="First name" error={errors.first_name?.message as string | undefined}>
          <Input {...form.register("first_name")} />
        </Field>
        <Field label="Last name" error={errors.last_name?.message as string | undefined}>
          <Input {...form.register("last_name")} />
        </Field>
        <Field label="Display name" error={errors.display_name?.message as string | undefined}>
          <Input {...form.register("display_name")} placeholder="Optional" />
        </Field>
        <Field label="Date of birth" error={errors.date_of_birth?.message as string | undefined}>
          <Input type="date" {...form.register("date_of_birth")} />
        </Field>
        <Field
          label="Nationality (ISO alpha-2)"
          error={errors.nationality?.message as string | undefined}
        >
          <Input placeholder="e.g. GB" maxLength={2} {...form.register("nationality")} />
        </Field>
        <Field label="Joined at" error={errors.joined_at?.message as string | undefined}>
          <Input type="date" {...form.register("joined_at")} />
        </Field>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field label="Height (cm)" error={errors.height_cm?.message as string | undefined}>
          <Input type="number" step="0.1" {...form.register("height_cm")} />
        </Field>
        <Field label="Weight (kg)" error={errors.weight_kg?.message as string | undefined}>
          <Input type="number" step="0.1" {...form.register("weight_kg")} />
        </Field>
        <Field label="Preferred foot" error={errors.preferred_foot?.message as string | undefined}>
          <Select
            value={form.watch("preferred_foot") ?? ""}
            onValueChange={(v) =>
              form.setValue("preferred_foot", (v as "left" | "right" | "both") || null, {
                shouldDirty: true,
              })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {FEET.map((f) => (
                <SelectItem key={f} value={f} className="capitalize">
                  {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field
          label="Primary position"
          error={errors.primary_position?.message as string | undefined}
        >
          <Select
            value={form.watch("primary_position") ?? ""}
            onValueChange={(v) =>
              form.setValue("primary_position", (v as (typeof PLAYER_POSITIONS)[number]) || null, {
                shouldDirty: true,
              })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {PLAYER_POSITIONS.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          label="Secondary position"
          error={errors.secondary_position?.message as string | undefined}
        >
          <Select
            value={form.watch("secondary_position") ?? ""}
            onValueChange={(v) =>
              form.setValue(
                "secondary_position",
                (v as (typeof PLAYER_POSITIONS)[number]) || null,
                { shouldDirty: true },
              )
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {PLAYER_POSITIONS.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Jersey #" error={errors.jersey_number?.message as string | undefined}>
          <Input type="number" min={1} max={99} {...form.register("jersey_number")} />
        </Field>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Season" error={errors.season_id?.message as string | undefined}>
          <Select
            value={form.watch("season_id") ?? ""}
            onValueChange={(v) => form.setValue("season_id", v || null, { shouldDirty: true })}
          >
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {(seasons.data ?? []).map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Status" error={errors.status?.message as string | undefined}>
          <Select
            value={form.watch("status")}
            onValueChange={(v) =>
              form.setValue("status", v as (typeof PLAYER_STATUSES)[number], { shouldDirty: true })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PLAYER_STATUSES.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </section>

      <Field label="Notes" error={errors.notes?.message as string | undefined}>
        <Textarea rows={3} placeholder="Optional notes" {...form.register("notes")} />
      </Field>

      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : mode === "create" ? "Create player" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
