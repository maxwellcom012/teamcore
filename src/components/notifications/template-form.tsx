import { useState } from "react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_MODULE_KEYS,
  NOTIFICATION_TYPES,
  type NotificationChannel,
  type NotificationModuleKey,
  type NotificationType,
  type TemplateInput,
} from "@/lib/notifications.shared";

type Props = {
  initial: TemplateInput;
  submitLabel: string;
  onSubmit: (v: TemplateInput) => Promise<void>;
  canManage: boolean;
};

export function TemplateForm({ initial, submitLabel, onSubmit, canManage }: Props) {
  const navigate = useNavigate();
  const [value, setValue] = useState<TemplateInput>(initial);
  const [saving, setSaving] = useState(false);
  const [variablesText, setVariablesText] = useState(initial.supported_variables.join(", "));

  const set = <K extends keyof TemplateInput>(k: K, v: TemplateInput[K]) =>
    setValue((prev) => ({ ...prev, [k]: v }));

  const toggleChannel = (c: NotificationChannel) => {
    set(
      "default_channels",
      value.default_channels.includes(c)
        ? value.default_channels.filter((x) => x !== c)
        : [...value.default_channels, c],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    try {
      const vars = variablesText
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await onSubmit({ ...value, supported_variables: vars });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="key">Key</Label>
          <Input
            id="key"
            value={value.key}
            onChange={(e) => set("key", e.target.value)}
            placeholder="wellness_daily_reminder"
            required
            disabled={!canManage}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            value={value.name}
            onChange={(e) => set("name", e.target.value)}
            required
            disabled={!canManage}
          />
        </div>
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            rows={2}
            value={value.description ?? ""}
            onChange={(e) => set("description", e.target.value || null)}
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
          <Label htmlFor="title_template">Title template</Label>
          <Input
            id="title_template"
            value={value.title_template}
            onChange={(e) => set("title_template", e.target.value)}
            placeholder="Daily wellness check-in"
            required
            disabled={!canManage}
          />
        </div>
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <Label htmlFor="message_template">Message template</Label>
          <Textarea
            id="message_template"
            rows={4}
            value={value.message_template}
            onChange={(e) => set("message_template", e.target.value)}
            placeholder="Hi {{first_name}}, please complete your check-in."
            required
            disabled={!canManage}
          />
        </div>
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <Label>Default channels</Label>
          <div className="flex flex-wrap gap-2">
            {NOTIFICATION_CHANNELS.map((c) => {
              const on = value.default_channels.includes(c);
              return (
                <button
                  type="button"
                  key={c}
                  disabled={!canManage}
                  onClick={() => toggleChannel(c)}
                  className={`rounded-md border px-3 py-1 text-xs font-medium transition ${
                    on
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <Label htmlFor="variables">Supported variables (comma-separated)</Label>
          <Input
            id="variables"
            value={variablesText}
            onChange={(e) => setVariablesText(e.target.value)}
            placeholder="first_name, date"
            disabled={!canManage}
          />
        </div>
        <div className="sm:col-span-2 flex items-center gap-3">
          <Switch
            id="active"
            checked={value.is_active}
            onCheckedChange={(v) => set("is_active", v)}
            disabled={!canManage}
          />
          <Label htmlFor="active">Active</Label>
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={!canManage || saving}>
          {saving ? "Saving…" : submitLabel}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => navigate({ to: "/notifications/templates" })}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
