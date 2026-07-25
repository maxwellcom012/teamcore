import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { qk } from "@/lib/query-keys";
import { listNotificationTemplates } from "@/lib/notifications.functions";
import {
  DAYS_OF_WEEK,
  NOTIFICATION_MODULE_KEYS,
  NOTIFICATION_TYPES,
  computeNextExecution,
  type NotificationModuleKey,
  type NotificationType,
  type ScheduleInput,
} from "@/lib/notifications.shared";

type Props = {
  initial: ScheduleInput;
  submitLabel: string;
  onSubmit: (v: ScheduleInput) => Promise<void>;
  canManage: boolean;
};

export function ScheduleForm({ initial, submitLabel, onSubmit, canManage }: Props) {
  const navigate = useNavigate();
  const [value, setValue] = useState<ScheduleInput>(initial);
  const [saving, setSaving] = useState(false);
  const [newTime, setNewTime] = useState("08:00");

  useEffect(() => setValue(initial), [initial]);

  const set = <K extends keyof ScheduleInput>(k: K, v: ScheduleInput[K]) =>
    setValue((prev) => ({ ...prev, [k]: v }));

  const { data: templates } = useQuery({
    queryKey: qk.notifications.templates({ status: "active" }),
    queryFn: () => listNotificationTemplates({ data: { status: "active" } }),
  });

  const filteredTemplates = templates?.filter((t) => t.type === value.type) ?? [];

  const toggleDay = (d: number) => {
    set(
      "days_of_week",
      value.days_of_week.includes(d)
        ? value.days_of_week.filter((x) => x !== d)
        : [...value.days_of_week, d].sort((a, b) => a - b),
    );
  };

  const addTime = () => {
    if (!/^\d{2}:\d{2}$/.test(newTime)) {
      toast.error("Use HH:MM format");
      return;
    }
    if (value.reminder_times.includes(newTime)) return;
    set("reminder_times", [...value.reminder_times, newTime].sort());
  };

  const removeTime = (t: string) =>
    set(
      "reminder_times",
      value.reminder_times.filter((x) => x !== t),
    );

  const next = computeNextExecution(value.reminder_times, value.days_of_week);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    try {
      await onSubmit(value);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            value={value.name}
            onChange={(e) => set("name", e.target.value)}
            required
            disabled={!canManage}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Type</Label>
          <Select
            value={value.type}
            onValueChange={(v) => set("type", v as NotificationType)}
            disabled={!canManage}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {NOTIFICATION_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Module</Label>
          <Select
            value={value.module_key ?? "__none"}
            onValueChange={(v) =>
              set("module_key", v === "__none" ? null : (v as NotificationModuleKey))
            }
            disabled={!canManage}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">None</SelectItem>
              {NOTIFICATION_MODULE_KEYS.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <Label>Template</Label>
          <Select
            value={value.template_id ?? "__none"}
            onValueChange={(v) => set("template_id", v === "__none" ? null : v)}
            disabled={!canManage}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select template" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">None</SelectItem>
              {filteredTemplates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name} ({t.key})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Only active templates matching the selected type are shown.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="timezone">Timezone</Label>
          <Input
            id="timezone"
            value={value.timezone ?? ""}
            onChange={(e) => set("timezone", e.target.value || null)}
            placeholder="Europe/London"
            disabled={!canManage}
          />
        </div>
        <div className="flex items-center gap-3">
          <Switch
            id="active"
            checked={value.is_active}
            onCheckedChange={(v) => set("is_active", v)}
            disabled={!canManage}
          />
          <Label htmlFor="active">Active</Label>
        </div>
        <div className="sm:col-span-2 flex flex-col gap-2">
          <Label>Days of week</Label>
          <div className="flex flex-wrap gap-2">
            {DAYS_OF_WEEK.map((d) => {
              const on = value.days_of_week.includes(d.value);
              return (
                <button
                  type="button"
                  key={d.value}
                  disabled={!canManage}
                  onClick={() => toggleDay(d.value)}
                  className={`rounded-md border px-3 py-1 text-xs font-medium transition ${
                    on
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="sm:col-span-2 flex flex-col gap-2">
          <Label>Reminder times</Label>
          <div className="flex flex-wrap gap-2">
            {value.reminder_times.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 text-xs"
              >
                {t}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => removeTime(t)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
          {canManage && (
            <div className="flex items-center gap-2">
              <Input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="w-32"
              />
              <Button type="button" variant="outline" size="sm" onClick={addTime}>
                <Plus className="mr-1 h-3.5 w-3.5" /> Add time
              </Button>
            </div>
          )}
        </div>
        <div className="sm:col-span-2 rounded-md border border-border bg-muted/40 p-3 text-xs">
          <div className="font-medium text-foreground">Next execution (approx.)</div>
          <div className="text-muted-foreground">
            {next ? next.toLocaleString() : "Not derivable from current config."}
          </div>
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={!canManage || saving}>
          {saving ? "Saving…" : submitLabel}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => navigate({ to: "/notifications/schedules" })}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
