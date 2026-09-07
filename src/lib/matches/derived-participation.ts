// Derived participation — minutes played come from the workspace, not typing.
//
// Sources, all already tagged today:
//   - the saved squad (who started, who was on the bench);
//   - substitution_in / substitution_out events (minute of the change);
//   - red_card / second_yellow events (the player's match ends there).
// The end of the match is the derived match length (video length, else the last
// tagged moment, else the competition default).
//
// Pure logic — no data access, no React. The participation screen shows these
// numbers and lets a coach override a single row by hand.

export interface DerivedSquadRow {
  id: string;
  player_id: string;
  role: string; // starter | substitute | unused_sub
  position_code: string | null;
  is_captain: boolean;
}

export interface DerivedEventRow {
  event_type: string;
  player_id: string | null;
  related_player_id?: string | null;
  minute: number | null;
  side?: string | null;
}

export interface DerivedParticipationRow {
  player_id: string;
  squad_player_id: string | null;
  position: string | null;
  is_starter: boolean;
  minute_in: number;
  minute_out: number | null;
  is_captain: boolean;
  notes: string | null;
}

const OFF_TYPES = new Set(["substitution_out"]);
const ON_TYPES = new Set(["substitution_in"]);
const DISMISSAL_TYPES = new Set(["red_card", "second_yellow"]);

export function deriveParticipation(
  squad: DerivedSquadRow[],
  events: DerivedEventRow[],
  matchLengthMinutes: number,
): DerivedParticipationRow[] {
  const ownEvents = events.filter((e) => (e.side ?? "own") === "own");
  const minuteOf = (e: DerivedEventRow) =>
    Math.max(0, Math.min(matchLengthMinutes, Math.floor(e.minute ?? 0)));

  const onMinute = new Map<string, number>();
  const offMinute = new Map<string, number>();

  for (const e of ownEvents) {
    const m = minuteOf(e);
    if (ON_TYPES.has(e.event_type) && e.player_id) {
      const prev = onMinute.get(e.player_id);
      if (prev == null || m < prev) onMinute.set(e.player_id, m);
      // A substitution_in that names the outgoing player also ends that spell.
      if (e.related_player_id) {
        const prevOff = offMinute.get(e.related_player_id);
        if (prevOff == null || m < prevOff) offMinute.set(e.related_player_id, m);
      }
    } else if (OFF_TYPES.has(e.event_type) && e.player_id) {
      const prev = offMinute.get(e.player_id);
      if (prev == null || m < prev) offMinute.set(e.player_id, m);
      if (e.related_player_id && !onMinute.has(e.related_player_id)) {
        onMinute.set(e.related_player_id, m);
      }
    } else if (DISMISSAL_TYPES.has(e.event_type) && e.player_id) {
      const prev = offMinute.get(e.player_id);
      if (prev == null || m < prev) offMinute.set(e.player_id, m);
    }
  }

  return squad
    .filter((s) => s.role === "starter" || s.role === "substitute")
    .map((s) => {
      const isStarter = s.role === "starter";
      const cameOn = onMinute.get(s.player_id);
      const wentOff = offMinute.get(s.player_id);

      const minuteIn = isStarter ? 0 : (cameOn ?? 0);
      let minuteOut: number | null;
      if (isStarter) {
        minuteOut = wentOff ?? matchLengthMinutes;
      } else if (cameOn == null) {
        minuteOut = 0; // never came on
      } else {
        minuteOut = wentOff != null && wentOff >= cameOn ? wentOff : matchLengthMinutes;
      }

      return {
        player_id: s.player_id,
        squad_player_id: s.id,
        position: s.position_code,
        is_starter: isStarter,
        minute_in: minuteIn,
        minute_out: minuteOut,
        is_captain: s.is_captain,
        notes: null,
      } satisfies DerivedParticipationRow;
    });
}

/** True when a saved row no longer matches what the workspace measures. */
export function isOverridden(
  saved: { minute_in: number; minute_out: number | null },
  derived: { minute_in: number; minute_out: number | null } | undefined,
): boolean {
  if (!derived) return false;
  return saved.minute_in !== derived.minute_in || saved.minute_out !== derived.minute_out;
}
