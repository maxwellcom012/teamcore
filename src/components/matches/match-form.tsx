import { useState } from "react";
import { Link } from "@tanstack/react-router";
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
import type { Competition } from "@/lib/competitions.functions";

export interface MatchFormValues {
  opponent_name: string;
  competition_id: string | null;
  competition_type: string;
  competition_name: string | null;
  round_label: string | null;
  kickoff_date: string; // yyyy-mm-dd
  kickoff_time: string; // HH:MM
  venue_type: string;
  venue_name: string | null;
  formation_own: string | null;
  notes: string | null;
}

const DEFAULTS: MatchFormValues = {
  opponent_name: "",
  competition_id: null,
  competition_type: "league",
  competition_name: "",
  round_label: "",
  kickoff_date: new Date().toISOString().slice(0, 10),
  kickoff_time: "18:00",
  venue_type: "home",
  venue_name: "",
  formation_own: "4-3-3",
  notes: "",
};

const NO_COMPETITION = "__none__";

export function MatchForm({
  initial,
  saving,
  onSubmit,
  submitLabel = "Save Draft",
  extraActions,
  competitions = [],
  opponentSuggestions = [],
}: {
  initial?: Partial<MatchFormValues>;
  saving?: boolean;
  onSubmit: (v: MatchFormValues) => void;
  submitLabel?: string;
  extraActions?: (v: MatchFormValues) => React.ReactNode;
  competitions?: Competition[];
  opponentSuggestions?: string[];
}) {
  const [v, setV] = useState<MatchFormValues>({ ...DEFAULTS, ...initial });

  function bind<K extends keyof MatchFormValues>(k: K) {
    return {
      value: (v[k] as string) ?? "",
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setV({ ...v, [k]: e.target.value }),
    };
  }

  function pickCompetition(id: string) {
    if (id === NO_COMPETITION) {
      setV({ ...v, competition_id: null });
      return;
    }
    const c = competitions.find((x) => x.id === id);
    setV({
      ...v,
      competition_id: id,
      competition_name: c?.name ?? v.competition_name,
      competition_type: c?.type ?? v.competition_type,
    });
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
        <Input
          required
          list="match-opponent-suggestions"
          {...bind("opponent_name")}
          placeholder="e.g. Al Ahly"
        />
        {opponentSuggestions.length > 0 && (
          <datalist id="match-opponent-suggestions">
            {opponentSuggestions.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        )}
      </div>
      <div className="space-y-1.5">
        <Label>Competition</Label>
        {competitions.length > 0 ? (
          <Select value={v.competition_id ?? NO_COMPETITION} onValueChange={pickCompetition}>
            <SelectTrigger>
              <SelectValue placeholder="Select competition" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_COMPETITION}>Not set</SelectItem>
              {competitions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <div className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
            No competitions yet.
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Competitions are managed in{" "}
          <Link to="/seasons" className="underline underline-offset-2">
            Seasons
          </Link>
          .
        </p>
      </div>
      <div className="space-y-1.5">
        <Label>Round / stage</Label>
        <Input {...bind("round_label")} placeholder="e.g. Matchday 7, Quarter-final" />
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
      <div className="space-y-1.5 md:col-span-2">
        <Label>Notes</Label>
        <Textarea rows={3} {...bind("notes")} placeholder="Optional notes" />
      </div>
      <p className="text-xs text-muted-foreground md:col-span-2">
        The score is filled in automatically from goals tagged in the workspace, and match length
        comes from the attached video. Neither is typed here.
      </p>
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
