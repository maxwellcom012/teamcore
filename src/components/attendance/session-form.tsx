import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import {
  SESSION_TYPES,
  attendanceSessionSchema,
  type AttendanceSessionFormValues,
  type AttendanceSessionSubmitValues,
} from "./session-schema";

interface Props {
  mode: "create" | "edit";
  defaultValues: AttendanceSessionFormValues;
  onSubmit: (v: AttendanceSessionSubmitValues) => Promise<void> | void;
  onCancel?: () => void;
  submitting?: boolean;
}

export function AttendanceSessionForm({
  mode,
  defaultValues,
  onSubmit,
  onCancel,
  submitting,
}: Props) {
  const form = useForm<AttendanceSessionFormValues, unknown, AttendanceSessionSubmitValues>({
    resolver: zodResolver(attendanceSessionSchema) as Resolver<
      AttendanceSessionFormValues,
      unknown,
      AttendanceSessionSubmitValues
    >,
    defaultValues,
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = form;

  const sessionType = watch("session_type");

  return (
    <form
      onSubmit={handleSubmit(async (v) => {
        await onSubmit(v);
      })}
      className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5"
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="md:col-span-2 flex flex-col gap-1.5">
          <Label htmlFor="title">Title</Label>
          <Input
            id="title"
            placeholder="e.g. Tuesday training"
            {...register("title")}
          />
          {errors.title && (
            <p className="text-xs text-destructive">{errors.title.message}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>Session type</Label>
          <Select
            value={sessionType}
            onValueChange={(v) =>
              setValue("session_type", v as (typeof SESSION_TYPES)[number], {
                shouldValidate: true,
              })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="Select type" />
            </SelectTrigger>
            <SelectContent>
              {SESSION_TYPES.map((t) => (
                <SelectItem key={t} value={t} className="capitalize">
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.session_type && (
            <p className="text-xs text-destructive">{errors.session_type.message}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="session_date">Date</Label>
          <Input id="session_date" type="date" {...register("session_date")} />
          {errors.session_date && (
            <p className="text-xs text-destructive">{errors.session_date.message}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="duration_minutes">Duration (minutes)</Label>
          <Input
            id="duration_minutes"
            type="number"
            min={1}
            max={600}
            placeholder="e.g. 90"
            {...register("duration_minutes")}
          />
          <p className="text-xs text-muted-foreground">
            Used for sRPE session load (duration × RPE). Optional.
          </p>
          {errors.duration_minutes && (
            <p className="text-xs text-destructive">{errors.duration_minutes.message}</p>
          )}
        </div>


        <div className="md:col-span-2 flex flex-col gap-1.5">
          <Label htmlFor="notes">Notes</Label>
          <Textarea id="notes" rows={4} {...register("notes")} />
          {errors.notes && (
            <p className="text-xs text-destructive">{errors.notes.message}</p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : mode === "create" ? "Create session" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
