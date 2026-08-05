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
import type { AnnouncementAudience, AnnouncementInput } from "@/lib/announcements.functions";

const AUDIENCES: AnnouncementAudience[] = ["all", "players", "staff", "role"];

/** ISO string → `YYYY-MM-DDTHH:mm` in LOCAL time for datetime-local inputs. */
function toLocalInputValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type Props = {
  initial: AnnouncementInput;
  submitLabel: string;
  onSubmit: (v: AnnouncementInput, publish: boolean) => Promise<void>;
  canManage: boolean;
  onArchive?: () => void;
  archiving?: boolean;
  isArchived?: boolean;
};

export function AnnouncementForm({
  initial,
  submitLabel,
  onSubmit,
  canManage,
  onArchive,
  archiving,
  isArchived,
}: Props) {
  const navigate = useNavigate();
  const [value, setValue] = useState<AnnouncementInput>(initial);
  const [saving, setSaving] = useState<"draft" | "publish" | null>(null);
  const [rolesText, setRolesText] = useState(initial.audience_roles.join(", "));

  const set = <K extends keyof AnnouncementInput>(k: K, v: AnnouncementInput[K]) =>
    setValue((prev) => ({ ...prev, [k]: v }));

  const submit = async (publish: boolean) => {
    if (!canManage) return;
    if (!value.title.trim() || !value.body.trim()) {
      toast.error("Title and body are required");
      return;
    }
    setSaving(publish ? "publish" : "draft");
    try {
      const audience_roles = rolesText
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await onSubmit({ ...value, audience_roles, publish }, publish);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(null);
    }
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit(value.publish);
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="ann-title">Title</Label>
        <Input
          id="ann-title"
          value={value.title}
          onChange={(e) => set("title", e.target.value)}
          disabled={!canManage}
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label>Audience</Label>
          <Select
            value={value.audience}
            onValueChange={(v) => set("audience", v as AnnouncementAudience)}
            disabled={!canManage}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AUDIENCES.map((a) => (
                <SelectItem key={a} value={a}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ann-roles">Audience roles (comma-separated, when audience = role)</Label>
          <Input
            id="ann-roles"
            value={rolesText}
            onChange={(e) => setRolesText(e.target.value)}
            disabled={!canManage || value.audience !== "role"}
            placeholder="coach, medical"
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="ann-body">Body</Label>
        <Textarea
          id="ann-body"
          rows={8}
          value={value.body}
          onChange={(e) => set("body", e.target.value)}
          disabled={!canManage}
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="ann-publish-date">Notify at (optional)</Label>
          <Input
            id="ann-publish-date"
            type="datetime-local"
            value={toLocalInputValue(value.published_at)}
            onChange={(e) =>
              set("published_at", e.target.value ? new Date(e.target.value).toISOString() : null)
            }
            disabled={!canManage}
          />
          <p className="text-xs text-muted-foreground">
            Leave empty to notify immediately on publish. Pick a future time to
            schedule the notification.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ann-expires">Expires at (optional)</Label>
          <Input
            id="ann-expires"
            type="datetime-local"
            value={value.expires_at ? value.expires_at.slice(0, 16) : ""}
            onChange={(e) =>
              set("expires_at", e.target.value ? new Date(e.target.value).toISOString() : null)
            }
            disabled={!canManage}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Switch
          checked={value.is_pinned}
          onCheckedChange={(v) => set("is_pinned", v)}
          disabled={!canManage}
          id="ann-pinned"
        />
        <Label htmlFor="ann-pinned">Pinned</Label>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2">
        {canManage && (
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => submit(false)}
              disabled={saving !== null}
            >
              {saving === "draft" ? "Saving…" : "Save draft"}
            </Button>
            <Button type="button" onClick={() => submit(true)} disabled={saving !== null}>
              {saving === "publish" ? "Publishing…" : submitLabel}
            </Button>
            {onArchive && !isArchived && (
              <Button type="button" variant="outline" onClick={onArchive} disabled={archiving}>
                {archiving ? "Archiving…" : "Archive"}
              </Button>
            )}
          </>
        )}
        <Button type="button" variant="ghost" onClick={() => navigate({ to: "/announcements" })}>
          Back
        </Button>
      </div>
    </form>
  );
}
