import { useState } from "react";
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
import { FORMATIONS } from "@/components/matches/tagging/formations";

export interface MatchFormValues {
  opponent_name: string;
  competition_type: string;
  competition_name: string | null;
  kickoff_date: string; // yyyy-mm-dd
  kickoff_time: string; // HH:MM
  venue_type: string;
  venue_name: string | null;
  formation_own: string | null;
  duration_minutes: number;
  score_own: number | null;
  score_opponent: number | null;
  abandoned: boolean;
  notes: string | null;
}

const DEFAULTS: MatchFormValues = {
  opponent_name: "",
  competition_type: "league",
  competition_name: "",
  kickoff_date: new Date().toISOString().slice(0, 10),
  kickoff_time: "18:00",
  venue_type: "home",
  venue_name: "",
  formation_own: "4-3-3",
  duration_minutes: 90,
  score_own: null,
  score_opponent: null,
  abandoned: false,
  notes: "",
};

export function MatchForm({
  initial,
  saving,
  onSubmit,
  submitLabel = "Save Draft",
  extraActions,
}: {
  initial?: Partial<MatchFormValues>;
  saving?: boolean;
  onSubmit: (v: MatchFormValues) => void;
  submitLabel?: string;
  extraActions?: (v: MatchFormValues) => React.ReactNode;
}) {
  const [v, setV] = useState<MatchFormValues>({ ...DEFAULTS, ...initial });

  function bind<K extends keyof MatchFormValues>(k: K) {
    return {
      value: (v[k] as string) ?? "",
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setV({ ...v, [k]: e.target.value }),
    };
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(v);
      }}
      className="grid gap-4 md:grid-cols-2"
    >
      <div className="space-y-1.5">
        <Label>Opponent Name *</Label>
        <Input required {...bind("opponent_name")} placeholder="e.g. Al Ahly" />
      </div>
      <div className="space-y-1.5">
        <Label>Competition</Label>
        <Input {...bind("competition_name")} placeholder="e.g. Premier League" />
      </div>
      <div className="space-y-1.5">
        <Label>Competition Type</Label>
        <Select
          value={v.competition_type}
          onValueChange={(x) => setV({ ...v, competition_type: x })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {["league", "cup", "friendly", "tournament", "training_match"].map((t) => (
              <SelectItem key={t} value={t}>
                {t.replace("_", " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Venue Type</Label>
        <Select value={v.venue_type} onValueChange={(x) => setV({ ...v, venue_type: x })}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {["home", "away", "neutral"].map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Match Date *</Label>
        <Input required type="date" {...bind("kickoff_date")} />
      </div>
      <div className="space-y-1.5">
        <Label>Kickoff Time *</Label>
        <Input required type="time" {...bind("kickoff_time")} />
      </div>
      <div className="space-y-1.5">
        <Label>Venue Name</Label>
        <Input {...bind("venue_name")} placeholder="Stadium / ground" />
      </div>
      <div className="space-y-1.5">
        <Label>Formation</Label>
        <Select
          value={v.formation_own ?? "4-3-3"}
          onValueChange={(x) => setV({ ...v, formation_own: x })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FORMATIONS.map((f) => (
              <SelectItem key={f.key} value={f.key}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Duration (minutes)</Label>
        <Input
          type="number"
          min={1}
          max={200}
          value={v.duration_minutes}
          onChange={(e) =>
            setV({ ...v, duration_minutes: Math.max(1, Number(e.target.value) || 90) })
          }
        />
      </div>
      <div className="space-y-1.5">
        <Label>Our score</Label>
        <Input
          type="number"
          min={0}
          max={99}
          placeholder="—"
          value={v.score_own ?? ""}
          onChange={(e) =>
            setV({
              ...v,
              score_own:
                e.target.value === ""
                  ? null
                  : Math.max(0, Math.min(99, Number(e.target.value))),
            })
          }
        />
      </div>
      <div className="space-y-1.5">
        <Label>Opponent score</Label>
        <Input
          type="number"
          min={0}
          max={99}
          placeholder="—"
          value={v.score_opponent ?? ""}
          onChange={(e) =>
            setV({
              ...v,
              score_opponent:
                e.target.value === ""
                  ? null
                  : Math.max(0, Math.min(99, Number(e.target.value))),
            })
          }
        />
      </div>
      <p className="text-xs text-muted-foreground md:col-span-2">
        Final score is optional and feeds team statistics (record, goals, clean sheets). Once
        goals are tagged in the Tagging Workspace, the score syncs automatically from tagged
        events — goals for either side, successful penalties, and own goals — and overrides the
        manual entry.
      </p>
      <div className="space-y-1.5">
        <Label>Match state</Label>
        <Select
          value={v.abandoned ? "abandoned" : "normal"}
          onValueChange={(x) => setV({ ...v, abandoned: x === "abandoned" })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="normal">Normal</SelectItem>
            <SelectItem value="abandoned">Abandoned</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label>Notes</Label>
        <Textarea rows={3} {...bind("notes")} placeholder="Optional notes" />
      </div>
      <div className="md:col-span-2 flex flex-wrap gap-2 pt-2">
        <Button type="submit" disabled={saving}>
          {submitLabel}
        </Button>
        {extraActions?.(v)}
      </div>
    </form>
  );
}

export function toKickoffIso(date: string, time: string): string {
  // Local time → ISO
  const d = new Date(`${date}T${time}:00`);
  return d.toISOString();
}
