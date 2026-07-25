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
import { listPlayers } from "@/lib/players.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import {
  BODY_SIDES,
  INJURY_SEVERITY,
  INJURY_STATUS,
  injurySchema,
  type InjuryFormValues,
  type InjurySubmitValues,
} from "./injury-schema";

interface InjuryFormProps {
  mode: "create" | "edit";
  defaultValues: InjuryFormValues;
  onSubmit: (v: InjurySubmitValues) => Promise<void> | void;
  onCancel?: () => void;
  submitting?: boolean;
  lockPlayer?: boolean;
  currentPlayerLabel?: string;
}

export function InjuryForm({
  mode,
  defaultValues,
  onSubmit,
  onCancel,
  submitting,
  lockPlayer,
  currentPlayerLabel,
}: InjuryFormProps) {
  const form = useForm<InjuryFormValues, unknown, InjurySubmitValues>({
    resolver: zodResolver(injurySchema) as Resolver<InjuryFormValues, unknown, InjurySubmitValues>,
    defaultValues,
  });

  const players = useQuery({
    queryKey: qk.players.list({}),
    queryFn: () => listPlayers({ data: { pageSize: 100 } }),
    enabled: !lockPlayer,
  });
  const seasons = useQuery({ queryKey: qk.seasons, queryFn: () => listSeasons() });

  if (!lockPlayer && players.isLoading) return <LoadingForm />;

  const errors = form.formState.errors;

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={form.handleSubmit((v) => onSubmit(v))}
      noValidate
    >
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Player" error={errors.player_id?.message as string | undefined}>
          {lockPlayer ? (
            <Input value={currentPlayerLabel ?? ""} readOnly disabled />
          ) : (
            <Select
              value={form.watch("player_id") ?? ""}
              onValueChange={(v) => form.setValue("player_id", v, { shouldDirty: true })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select…" />
              </SelectTrigger>
              <SelectContent>
                {(players.data?.rows ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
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
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Injury type" error={errors.injury_type?.message as string | undefined}>
          <Input placeholder="e.g. Hamstring strain" {...form.register("injury_type")} />
        </Field>
        <Field label="Body area" error={errors.body_area?.message as string | undefined}>
          <Input placeholder="e.g. Hamstring" {...form.register("body_area")} />
        </Field>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field label="Side" error={errors.body_side?.message as string | undefined}>
          <Select
            value={form.watch("body_side")}
            onValueChange={(v) =>
              form.setValue("body_side", v as (typeof BODY_SIDES)[number], { shouldDirty: true })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BODY_SIDES.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Severity" error={errors.severity?.message as string | undefined}>
          <Select
            value={form.watch("severity")}
            onValueChange={(v) =>
              form.setValue("severity", v as (typeof INJURY_SEVERITY)[number], {
                shouldDirty: true,
              })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INJURY_SEVERITY.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s.replace("_", " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Status" error={errors.status?.message as string | undefined}>
          <Select
            value={form.watch("status")}
            onValueChange={(v) =>
              form.setValue("status", v as (typeof INJURY_STATUS)[number], { shouldDirty: true })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INJURY_STATUS.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field label="Injured on" error={errors.injured_on?.message as string | undefined}>
          <Input type="date" {...form.register("injured_on")} />
        </Field>
        <Field
          label="Expected return"
          error={errors.expected_return_date?.message as string | undefined}
        >
          <Input type="date" {...form.register("expected_return_date")} />
        </Field>
        <Field
          label="Actual return"
          error={errors.actual_return_date?.message as string | undefined}
        >
          <Input type="date" {...form.register("actual_return_date")} />
        </Field>
      </section>

      <Field label="Mechanism" error={errors.mechanism?.message as string | undefined}>
        <Input placeholder="e.g. Sprint, non-contact" {...form.register("mechanism")} />
      </Field>

      <Field label="Notes" error={errors.notes?.message as string | undefined}>
        <Textarea rows={3} {...form.register("notes")} />
      </Field>

      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : mode === "create" ? "Create injury" : "Save changes"}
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
