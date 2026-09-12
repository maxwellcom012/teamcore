// Team Intelligence — Phase 8.9.
//
// A reading layer, not a new calculation layer. Every number here is taken
// straight from the completed Team Statistics / Passing / Sequence / Attacking
// / Defensive / Transition / Set Piece / Goalkeeper analyses. Nothing is
// recomputed, nothing is inferred and no tactical conclusion is stated as a
// fact: a pattern is only ever "observed" in the tagged data.
//
// Own team only. The opponent appears exclusively as a situation against us
// (a corner we conceded, a goal against us) and is never analysed as a team.

import { MIN_RELIABLE_SAMPLE, type Measure, type MetricReliability } from "@/lib/sequences";
import type { TeamSequenceAnalysis } from "@/lib/team-sequence-analysis";
import type { TeamPassingAnalysis } from "@/lib/team-passing";
import type { AttackingSequenceReport, TeamAttackingAnalysis } from "@/lib/team-attacking";
import type { TeamDefendingAnalysis } from "@/lib/team-defending";
import type { TeamTransitionAnalysis } from "@/lib/team-transitions";
import type { TeamSetPieceAnalysis } from "@/lib/team-set-pieces";

// -- Contract ---------------------------------------------------------------

/** How far the tagged sample lets us go. Never upgraded by interpretation. */
export type PatternQuality = "reliable" | "limited_sample" | "insufficient_data";

export type PatternCategory =
  | "attacking"
  | "build_up"
  | "sequence"
  | "progression"
  | "entry"
  | "passing"
  | "defending"
  | "concession"
  | "set_piece"
  | "trend";

export const CATEGORY_LABEL: Record<PatternCategory, string> = {
  attacking: "Attacking patterns",
  build_up: "Build-up patterns",
  sequence: "Sequence productivity",
  progression: "Progression zones",
  entry: "Final-third & box entries",
  passing: "Passing combinations",
  defending: "Defensive recovery patterns",
  concession: "Concession patterns",
  set_piece: "Set-piece patterns",
  trend: "Match-to-match trends",
};

/** Wording is fixed by quality so no page can over-state a finding. */
export const QUALITY_LEAD: Record<PatternQuality, string> = {
  reliable: "Observed pattern",
  limited_sample: "Limited sample",
  insufficient_data: "Insufficient data",
};

export interface TeamPattern {
  id: string;
  category: PatternCategory;
  /** Short label of what was looked at. */
  title: string;
  /** Fixed lead word: Observed pattern / Limited sample / Insufficient data. */
  lead: string;
  /** The reading itself, phrased as an observation of the tagged data. */
  statement: string;
  /** Where the number comes from — which analysis and which population. */
  evidence: string;
  metricLabel: string;
  /** Formatted value, or "Not available" when nothing is measurable. */
  metricValue: string;
  /** Sample size = the denominator the value was measured over. */
  sample: number;
  sampleLabel: string;
  /** Matches contributing to the sample. */
  matches: number;
  matchIds: string[];
  quality: PatternQuality;
  /** Data-quality status in plain words. */
  dataQuality: string;
}

export interface TeamIntelligenceInput {
  /** The scoped match set every pattern is measured over. */
  matchIds: readonly string[];
  matches: number;
  passing?: TeamPassingAnalysis | null;
  attacking?: TeamAttackingAnalysis | null;
  attackingSequences?: AttackingSequenceReport | null;
  sequences?: TeamSequenceAnalysis | null;
  defending?: TeamDefendingAnalysis | null;
  transitions?: TeamTransitionAnalysis | null;
  setPieces?: TeamSetPieceAnalysis | null;
}

export interface TeamIntelligenceGroup {
  category: PatternCategory;
  label: string;
  patterns: TeamPattern[];
}

export interface TeamIntelligenceReport {
  matches: number;
  matchIds: string[];
  patterns: TeamPattern[];
  groups: TeamIntelligenceGroup[];
  counts: Record<PatternQuality, number>;
  /** Stated limits of this layer, shown to the coach as-is. */
  limitations: string[];
}

// -- Helpers ----------------------------------------------------------------

/** A pattern needs this many observations before it stops being a hint. */
export const MIN_PATTERN_SAMPLE = 3;

export function qualityOf(sample: number, base?: MetricReliability): PatternQuality {
  if (sample < MIN_PATTERN_SAMPLE) return "insufficient_data";
  if (base === "insufficient_data") return "insufficient_data";
  if (base === "partial") return "limited_sample";
  return sample < MIN_RELIABLE_SAMPLE ? "limited_sample" : "reliable";
}

const round1 = (v: number) => Math.round(v * 10) / 10;

const pctOf = (part: number, whole: number): number | null =>
  whole > 0 ? round1((part * 100) / whole) : null;

const fmtPct = (v: number | null) => (v === null ? "Not available" : `${round1(v)}%`);
const fmtNum = (v: number | null) => (v === null ? "Not available" : String(round1(v)));

/** A Measure rate (0..1) as a percentage string. */
const measurePct = (m: Measure) => (m.value === null ? "Not available" : `${round1(m.value * 100)}%`);

const qualityNote = (q: PatternQuality, sample: number, sampleLabel: string): string => {
  if (q === "insufficient_data")
    return `Insufficient data: only ${sample} ${sampleLabel} in the tagged sample.`;
  if (q === "limited_sample")
    return `Limited sample: ${sample} ${sampleLabel}. Data suggests a tendency, not a settled pattern.`;
  return `Sample of ${sample} ${sampleLabel} across the matches listed.`;
};

interface Row {
  key: string;
  label: string;
  count: number;
}

function topRow(rows: readonly Row[]): Row | null {
  let best: Row | null = null;
  for (const r of rows) {
    if (r.key === "unknown" || r.count <= 0) continue;
    if (!best || r.count > best.count) best = r;
  }
  return best;
}

const ZONE_LABEL: Record<string, string> = {
  defensive: "our defensive third",
  middle: "the middle third",
  attacking: "the final third",
  unknown: "an untagged zone",
};

const CHANNEL_LABEL: Record<string, string> = {
  left: "the left channel",
  central: "the central channel",
  right: "the right channel",
  unknown: "an untagged channel",
};

function countRows(counts: Record<string, number>, labels: Record<string, string>): Row[] {
  return Object.entries(counts).map(([key, count]) => ({
    key,
    label: labels[key] ?? key,
    count: count ?? 0,
  }));
}

// -- Pattern builders -------------------------------------------------------

interface Ctx {
  matches: number;
  matchIds: string[];
}

function pattern(
  ctx: Ctx,
  p: Omit<TeamPattern, "matches" | "matchIds" | "lead" | "dataQuality"> & {
    dataQuality?: string;
  },
): TeamPattern {
  return {
    ...p,
    lead: QUALITY_LEAD[p.quality],
    matches: ctx.matches,
    matchIds: ctx.matchIds,
    dataQuality: p.dataQuality ?? qualityNote(p.quality, p.sample, p.sampleLabel),
  };
}

/** Strongest attacking pattern: the sequence group with the best shot rate. */
function attackingPatterns(ctx: Ctx, a: TeamSequenceAnalysis): TeamPattern[] {
  const out: TeamPattern[] = [];
  const ranked = a.groups
    .filter((g) => g.profile.sequences > 0 && g.profile.shotRate.value !== null)
    .sort((x, y) => (y.profile.shotRate.value ?? 0) - (x.profile.shotRate.value ?? 0));
  const best = ranked[0];
  if (best) {
    const m = best.profile.shotRate;
    const q = qualityOf(m.measurable, m.reliability);
    out.push(
      pattern(ctx, {
        id: "attacking.best_shot_rate_group",
        category: "attacking",
        title: "Sequence type producing most shots",
        statement:
          q === "insufficient_data"
            ? `Not enough ${best.label.toLowerCase()} sequences were tagged to read a shot rate.`
            : `Data suggests ${best.label.toLowerCase()} sequences reach a shot most often (${measurePct(m)} of them).`,
        evidence: `Sequence Engine · ${best.label}: ${best.definition}`,
        metricLabel: "Sequences ending in a shot",
        metricValue: measurePct(m),
        sample: m.measurable,
        sampleLabel: "sequences of this type",
        quality: q,
      }),
    );
  }
  return out;
}

/** Most frequent build-up pattern. */
function buildUpPatterns(ctx: Ctx, a: TeamSequenceAnalysis): TeamPattern[] {
  const out: TeamPattern[] = [];
  const buildUpKeys = new Set(["build_up", "gk_build_up", "defensive_third_build_up", "restart"]);
  const groups = a.groups.filter((g) => buildUpKeys.has(g.key));
  const top = groups.slice().sort((x, y) => y.profile.sequences - x.profile.sequences)[0];
  if (top) {
    const sample = top.profile.sequences;
    const q = qualityOf(sample);
    const share = pctOf(sample, a.aggregate.volume.totalSequences);
    out.push(
      pattern(ctx, {
        id: "build_up.most_frequent",
        category: "build_up",
        title: "Most frequent build-up pattern",
        statement:
          q === "insufficient_data"
            ? "Not enough build-up sequences were tagged to name a dominant pattern."
            : `Data suggests ${top.label.toLowerCase()} is our most frequent way of building (${sample} sequences, ${fmtPct(share)} of all possessions).`,
        evidence: `Sequence Engine · ${top.definition}`,
        metricLabel: "Sequences of this type",
        metricValue: String(sample),
        sample,
        sampleLabel: "sequences",
        quality: q,
      }),
    );
  }

  const b = a.buildUp;
  const q2 = qualityOf(b.measurable, b.successRate.reliability);
  out.push(
    pattern(ctx, {
      id: "build_up.success_rate",
      category: "build_up",
      title: "Build-up reaching its objective",
      statement:
        q2 === "insufficient_data"
          ? "Too few build-up sequences could be measured to report a success rate."
          : `Observed in the tagged data: ${measurePct(b.successRate)} of measurable build-ups progressed successfully (${b.successes} of ${b.measurable}).`,
      evidence: "Sequence Engine · build-up success as defined by the engine, partial starts excluded",
      metricLabel: "Build-up success rate",
      metricValue: measurePct(b.successRate),
      sample: b.measurable,
      sampleLabel: "measurable build-ups",
      quality: q2,
    }),
  );
  return out;
}

/** Most productive sequence types (goals, then shots). */
function sequencePatterns(
  ctx: Ctx,
  a: TeamSequenceAnalysis,
  seq: AttackingSequenceReport | null | undefined,
): TeamPattern[] {
  const out: TeamPattern[] = [];
  const ranked = a.groups
    .filter((g) => g.profile.sequences > 0)
    .sort((x, y) => (y.profile.goalRate.value ?? 0) - (x.profile.goalRate.value ?? 0));
  const best = ranked[0];
  if (best) {
    const m = best.profile.goalRate;
    const q = qualityOf(m.measurable, m.reliability);
    out.push(
      pattern(ctx, {
        id: "sequence.most_productive",
        category: "sequence",
        title: "Most productive sequence type",
        statement:
          q === "insufficient_data"
            ? "Goal-producing sequences are too few to rank sequence types by productivity."
            : `Data suggests ${best.label.toLowerCase()} sequences end in a goal most often (${measurePct(m)}).`,
        evidence: `Sequence Engine · ${best.definition}`,
        metricLabel: "Sequences ending in a goal",
        metricValue: measurePct(m),
        sample: m.measurable,
        sampleLabel: "sequences of this type",
        quality: q,
      }),
    );
  }

  if (seq) {
    const q = qualityOf(seq.sequences);
    out.push(
      pattern(ctx, {
        id: "sequence.to_shot",
        category: "sequence",
        title: "Possessions reaching a shot",
        statement:
          q === "insufficient_data"
            ? "Too few possessions were tagged to report how often we reach a shot."
            : `Observed in the tagged data: ${fmtPct(seq.sequenceToShot)} of our possessions ended with a shot, ${fmtPct(seq.sequenceToGoal)} with a goal.`,
        evidence: "Sequence Engine · attacking read of every own possession in scope",
        metricLabel: "Possession → shot",
        metricValue: fmtPct(seq.sequenceToShot),
        sample: seq.sequences,
        sampleLabel: "possessions",
        quality: q,
      }),
    );
  }
  return out;
}

/** Strongest progression zones — by start zone shot rate. */
function progressionPatterns(ctx: Ctx, a: TeamSequenceAnalysis): TeamPattern[] {
  const out: TeamPattern[] = [];
  const rows = a.startZoneRows.filter((r) => r.zone !== "unknown" && r.sequences > 0);
  const byEntry = rows
    .slice()
    .sort(
      (x, y) =>
        (pctOf(y.finalThirdEntries, y.sequences) ?? 0) -
        (pctOf(x.finalThirdEntries, x.sequences) ?? 0),
    )[0];
  if (byEntry) {
    const q = qualityOf(byEntry.sequences);
    const share = pctOf(byEntry.finalThirdEntries, byEntry.sequences);
    out.push(
      pattern(ctx, {
        id: "progression.best_start_zone",
        category: "progression",
        title: "Start zone progressing best",
        statement:
          q === "insufficient_data"
            ? "Too few possessions per start zone to compare progression."
            : `Data suggests possessions started in ${ZONE_LABEL[byEntry.zone] ?? byEntry.label} progress into the final third most often (${fmtPct(share)}).`,
        evidence: "Sequence Engine · start-zone rows; possessions with an untagged start are excluded from this comparison",
        metricLabel: "Reach the final third",
        metricValue: fmtPct(share),
        sample: byEntry.sequences,
        sampleLabel: "possessions from this zone",
        quality: q,
      }),
    );
  }

  const prog = a.aggregate.progression.progressiveSequences;
  const q2 = qualityOf(prog.measurable, prog.reliability);
  out.push(
    pattern(ctx, {
      id: "progression.progressive_share",
      category: "progression",
      title: "Possessions carrying a progressive action",
      statement:
        q2 === "insufficient_data"
          ? "Not enough measurable possessions to report progressive actions."
          : `Observed in the tagged data: ${measurePct(prog)} of possessions contained at least one progressive action.`,
      evidence: "Sequence Engine · progression profile over the scoped possessions",
      metricLabel: "Possessions with a progressive action",
      metricValue: measurePct(prog),
      sample: prog.measurable,
      sampleLabel: "measurable possessions",
      quality: q2,
    }),
  );
  return out;
}

/** Final-third entry channels and box-entry routes. */
function entryPatterns(
  ctx: Ctx,
  a: TeamSequenceAnalysis,
  seq: AttackingSequenceReport | null | undefined,
): TeamPattern[] {
  const out: TeamPattern[] = [];

  const ft = countRows(a.finalThirdChannels, CHANNEL_LABEL);
  const ftTotal = ft.filter((r) => r.key !== "unknown").reduce((s, r) => s + r.count, 0);
  const ftTop = topRow(ft);
  if (ftTop) {
    const q = qualityOf(ftTotal);
    out.push(
      pattern(ctx, {
        id: "entry.final_third_channel",
        category: "entry",
        title: "Most frequent final-third entry channel",
        statement:
          q === "insufficient_data"
            ? "Too few located final-third entries to compare channels."
            : `Data suggests we enter the final third through ${ftTop.label} most often (${ftTop.count} of ${ftTotal} located entries, ${fmtPct(pctOf(ftTop.count, ftTotal))}).`,
        evidence: "Sequence Engine · channel of the tagged final-third entry; entries without a location are excluded",
        metricLabel: "Share of located entries",
        metricValue: fmtPct(pctOf(ftTop.count, ftTotal)),
        sample: ftTotal,
        sampleLabel: "located final-third entries",
        quality: q,
      }),
    );
  }

  const box = countRows(a.boxEntryChannels, CHANNEL_LABEL);
  const boxTotal = box.filter((r) => r.key !== "unknown").reduce((s, r) => s + r.count, 0);
  const boxTop = topRow(box);
  if (boxTop) {
    const q = qualityOf(boxTotal);
    out.push(
      pattern(ctx, {
        id: "entry.box_route",
        category: "entry",
        title: "Most used box-entry route",
        statement:
          q === "insufficient_data"
            ? "Too few located box entries to name a route."
            : `Data suggests our box entries arrive through ${boxTop.label} most often (${boxTop.count} of ${boxTotal} located entries).`,
        evidence: "Sequence Engine · channel of the tagged box entry; a box entry is progression, not a chance",
        metricLabel: "Share of located box entries",
        metricValue: fmtPct(pctOf(boxTop.count, boxTotal)),
        sample: boxTotal,
        sampleLabel: "located box entries",
        quality: q,
      }),
    );
  }

  if (seq) {
    const q = qualityOf(seq.boxEntries);
    out.push(
      pattern(ctx, {
        id: "entry.box_to_shot",
        category: "entry",
        title: "Box entries followed by a shot",
        statement:
          q === "insufficient_data"
            ? "Too few box entries were tagged to report what followed them."
            : `Observed in the tagged data: ${fmtPct(seq.boxEntryToShot)} of box entries were followed by a shot in the same possession.`,
        evidence: "Sequence Engine · box entries and the shots tagged afterwards in the same possession; no causal claim is made",
        metricLabel: "Box entry → shot",
        metricValue: fmtPct(seq.boxEntryToShot),
        sample: seq.boxEntries,
        sampleLabel: "box entries",
        quality: q,
      }),
    );
  }
  return out;
}

/** Passing combinations that actually recur. */
function passingPatterns(
  ctx: Ctx,
  p: TeamPassingAnalysis,
  nameOf: (id: string) => string,
): TeamPattern[] {
  const out: TeamPattern[] = [];
  const top = p.combinations.slice().sort((a, b) => b.count - a.count)[0];
  if (top) {
    const q = qualityOf(top.count);
    const acc = pctOf(top.completed, top.count);
    out.push(
      pattern(ctx, {
        id: "passing.top_combination",
        category: "passing",
        title: "Most frequent passing combination",
        statement:
          q === "insufficient_data"
            ? "No passing combination recurs often enough in the tagged receivers."
            : `Data suggests ${nameOf(top.from)} → ${nameOf(top.to)} is our most repeated combination (${top.count} passes, ${fmtPct(acc)} completed).`,
        evidence: "Team Passing · combinations built only from tagged receivers; passes without a receiver are excluded",
        metricLabel: "Passes in this combination",
        metricValue: String(top.count),
        sample: top.count,
        sampleLabel: "passes between these two players",
        quality: q,
      }),
    );
  }

  const receiverShare = pctOf(p.coverage.withReceiver, p.coverage.passes);
  const prog = p.progression;
  const q2 = qualityOf(prog.measurable);
  out.push(
    pattern(ctx, {
      id: "passing.progressive_share",
      category: "passing",
      title: "Progressive passing share",
      statement:
        q2 === "insufficient_data"
          ? "Too few passes have both ends tagged to measure progression."
          : `Observed in the tagged data: ${fmtPct(prog.share)} of measurable passes moved the ball forward significantly (${prog.progressive} of ${prog.measurable}).`,
      evidence: `Team Passing · passes with both ends tagged; ${prog.unmeasurable} passes could not be measured. Receiver tagged on ${fmtPct(receiverShare)} of passes.`,
      metricLabel: "Progressive passes",
      metricValue: fmtPct(prog.share),
      sample: prog.measurable,
      sampleLabel: "measurable passes",
      quality: q2,
    }),
  );
  return out;
}

/** Defensive recovery behaviour. */
function defendingPatterns(
  ctx: Ctx,
  d: TeamDefendingAnalysis,
  t: TeamTransitionAnalysis | null | undefined,
): TeamPattern[] {
  const out: TeamPattern[] = [];

  const thirds = d.recovery.byThird.map((r) => ({ key: r.third, label: r.label, count: r.recoveries }));
  const topThird = topRow(thirds);
  const located = d.recovery.withLocation;
  if (topThird) {
    const q = qualityOf(located);
    out.push(
      pattern(ctx, {
        id: "defending.recovery_third",
        category: "defending",
        title: "Where we win the ball back",
        statement:
          q === "insufficient_data"
            ? "Too few located recoveries to describe where we regain the ball."
            : `Data suggests most of our regains happen in ${topThird.label.toLowerCase()} (${topThird.count} of ${located} located recoveries, ${fmtPct(pctOf(topThird.count, located))}).`,
        evidence: "Team Defending · one row per regain; recoveries without a location are excluded from the split",
        metricLabel: "Share of located recoveries",
        metricValue: fmtPct(pctOf(topThird.count, located)),
        sample: located,
        sampleLabel: "located recoveries",
        quality: q,
      }),
    );
  }

  const lane = topRow(
    d.recovery.defensiveThirdByChannel.map((r) => ({ key: r.channel, label: r.label, count: r.count })),
  );
  if (lane) {
    const total = d.recovery.defensiveThird;
    const q = qualityOf(total);
    out.push(
      pattern(ctx, {
        id: "defending.defensive_third_channel",
        category: "defending",
        title: "Defensive-third recovery channel",
        statement:
          q === "insufficient_data"
            ? "Too few defensive-third recoveries to compare channels."
            : `Observed in the tagged data: defensive-third regains occur most in ${lane.label.toLowerCase()} (${lane.count} of ${total}).`,
        evidence: "Team Defending · channel of the tagged recovery point inside our defensive third",
        metricLabel: "Recoveries in this channel",
        metricValue: String(lane.count),
        sample: total,
        sampleLabel: "defensive-third recoveries",
        quality: q,
      }),
    );
  }

  if (t) {
    const src = topRow(t.attacking.bySource.map((r) => ({ key: r.key, label: r.label, count: r.count })));
    const f = t.attacking.funnel;
    if (src) {
      const q = qualityOf(f.transitions);
      out.push(
        pattern(ctx, {
          id: "defending.recovery_to_attack",
          category: "defending",
          title: "Regains turned into attacks",
          statement:
            q === "insufficient_data"
              ? "Too few tagged regains to read recovery-to-attack behaviour."
              : `Data suggests our attacking transitions start mostly from ${src.label.toLowerCase()} (${src.count} of ${f.transitions}), and ${fmtPct(f.toShot)} of them reach a shot.`,
          evidence: "Team Transitions · tagged regain starts only; possessions with an untagged start are excluded",
          metricLabel: "Transition → shot",
          metricValue: fmtPct(f.toShot),
          sample: f.transitions,
          sampleLabel: "attacking transitions",
          quality: q,
        }),
      );
    }
  }
  return out;
}

/** Recurring concession patterns — tagged causes only. */
function concessionPatterns(
  ctx: Ctx,
  d: TeamDefendingAnalysis,
  t: TeamTransitionAnalysis | null | undefined,
): TeamPattern[] {
  const out: TeamPattern[] = [];
  const c = d.concession;
  const top = topRow(c.byCause.map((r) => ({ key: r.key, label: r.label, count: r.count })));
  const tagged = c.goals - c.causeNotTagged;
  const q = qualityOf(tagged);
  out.push(
    pattern(ctx, {
      id: "concession.top_cause",
      category: "concession",
      title: "Recurring cause of goals against us",
      statement:
        !top || q === "insufficient_data"
          ? `Insufficient data: ${c.goals} goals against us, ${c.causeNotTagged} of them with no cause tagged. A cause is never inferred.`
          : `Observed in the tagged data: ${top.count} of ${tagged} goals against us with a tagged cause came from ${top.label.toLowerCase()}.`,
      evidence: "Team Defending · explicitly tagged concession causes; cause, scorer and route are never inferred",
      metricLabel: "Goals with this tagged cause",
      metricValue: top ? String(top.count) : "Not available",
      sample: tagged,
      sampleLabel: "goals against us with a tagged cause",
      quality: q,
      dataQuality: `${c.goals} goals against us in scope · cause tagged on ${tagged} · not tagged on ${c.causeNotTagged}.`,
    }),
  );

  const lane = topRow(
    d.channels.map((r) => ({ key: r.channel, label: r.label, count: r.concessions })),
  );
  if (lane) {
    const q2 = qualityOf(c.withTaggedLane + c.withDerivedLane);
    out.push(
      pattern(ctx, {
        id: "concession.channel",
        category: "concession",
        title: "Channel of goals against us",
        statement:
          q2 === "insufficient_data"
            ? "Too few goals against us carry a location or tagged lane to compare channels."
            : `Observed in the tagged data: goals against us most often came through ${lane.label.toLowerCase()} (${lane.count}).`,
        evidence: "Team Defending · lane read from the tagging, or from the tagged location when present; unknown otherwise",
        metricLabel: "Goals conceded in this channel",
        metricValue: String(lane.count),
        sample: c.withTaggedLane + c.withDerivedLane,
        sampleLabel: "goals against us with a known lane",
        quality: q2,
      }),
    );
  }

  if (t) {
    const dt = t.defensive;
    const q3 = qualityOf(dt.total);
    out.push(
      pattern(ctx, {
        id: "concession.after_loss",
        category: "concession",
        title: "What follows our ball losses",
        statement:
          q3 === "insufficient_data"
            ? "Too few tagged ball losses to read what follows them."
            : `Observed in the tagged data: we regained the ball after ${fmtPct(dt.recoveryRate)} of tagged losses; ${dt.conceded} losses were followed by a goal against us before our next touch.`,
        evidence: "Team Transitions · derived from the tagged order of events after a loss; no cause is inferred",
        metricLabel: "Ball regained after a loss",
        metricValue: fmtPct(dt.recoveryRate),
        sample: dt.total,
        sampleLabel: "tagged ball losses",
        quality: q3,
      }),
    );
  }
  return out;
}

/** Set-piece patterns. */
function setPiecePatterns(ctx: Ctx, s: TeamSetPieceAnalysis): TeamPattern[] {
  const out: TeamPattern[] = [];
  const attacking = s.families.filter((f) => f.side === "attacking" && f.totals.attempts > 0);
  const top = attacking.slice().sort((a, b) => b.totals.attempts - a.totals.attempts)[0];
  if (top) {
    const count = top.totals.attempts;
    const q = qualityOf(count);
    out.push(
      pattern(ctx, {
        id: "set_piece.most_frequent",
        category: "set_piece",
        title: "Most frequent restart of ours",
        statement:
          q === "insufficient_data"
            ? "Too few tagged restarts of ours to name a dominant type."
            : `Observed in the tagged data: ${top.label.toLowerCase()} is our most frequent restart (${count} in scope).`,
        evidence:
          "Team Set Pieces \u00b7 tagged restarts only; delivery type, first contact and wall behaviour are not tagged",
        metricLabel: "Restarts of this type",
        metricValue: String(count),
        sample: count,
        sampleLabel: "restarts",
        quality: q,
      }),
    );
  }

  const shots = s.shots;
  const q2 = shots.supported ? qualityOf(shots.taggedShots) : "insufficient_data";
  out.push(
    pattern(ctx, {
      id: "set_piece.shots",
      category: "set_piece",
      title: "Shots from our set pieces",
      statement: shots.supported
        ? `Observed in the tagged data: ${shots.taggedShots} shots and ${shots.taggedGoals} goals were tagged as coming from a set piece.`
        : "Insufficient data: no shot was tagged with a set-piece phase, so set-piece shots cannot be reported.",
      evidence: "Team Set Pieces · canonical shot resolution over shots explicitly tagged to a set-piece phase",
      metricLabel: "Set-piece shots",
      metricValue: shots.supported ? String(shots.taggedShots) : "Not available",
      sample: shots.taggedShots,
      sampleLabel: "set-piece shots",
      quality: q2,
    }),
  );

  const def = s.defence;
  const q3 = qualityOf(def.cornersAgainst + def.freeKicksAgainst);
  out.push(
    pattern(ctx, {
      id: "set_piece.against",
      category: "set_piece",
      title: "Restarts we defend",
      statement:
        q3 === "insufficient_data"
          ? "Too few restarts against us were tagged to describe our defensive set-piece load."
          : `Observed in the tagged data: ${def.cornersAgainst} corners and ${def.freeKicksAgainst} free kicks against us; ${def.concededFromSetPiece} goals against us were tagged as coming from a set piece.`,
      evidence: "Team Set Pieces · situations against us; the opponent is never analysed as a team",
      metricLabel: "Corners against us",
      metricValue: String(def.cornersAgainst),
      sample: def.cornersAgainst + def.freeKicksAgainst,
      sampleLabel: "restarts against us",
      quality: q3,
    }),
  );
  return out;
}

/** Match-to-match trends and change over time. */
function trendPatterns(
  ctx: Ctx,
  a: TeamSequenceAnalysis | null | undefined,
  att: TeamAttackingAnalysis | null | undefined,
  d: TeamDefendingAnalysis | null | undefined,
): TeamPattern[] {
  const out: TeamPattern[] = [];

  if (a) {
    const recent = a.aggregate.trends.recent;
    const season = a.aggregate.trends.season;
    if (recent && recent.shotRate.value !== null && season.shotRate.value !== null) {
      const delta = round1((recent.shotRate.value - season.shotRate.value) * 100);
      const q = qualityOf(recent.sequences, recent.shotRate.reliability);
      const dir = delta > 0 ? "higher" : delta < 0 ? "lower" : "unchanged";
      out.push(
        pattern(ctx, {
          id: "trend.recent_shot_rate",
          category: "trend",
          title: "Recent form vs the whole scope",
          statement:
            q === "insufficient_data"
              ? "Too few recent possessions to compare recent form with the whole scope."
              : `Data suggests our possession-to-shot rate in the recent matches is ${dir} than the scope average (${measurePct(recent.shotRate)} vs ${measurePct(season.shotRate)}, ${delta > 0 ? "+" : ""}${delta} points).`,
          evidence: `Sequence Engine · ${recent.label} (${recent.matches} matches) against ${season.label} (${season.matches} matches)`,
          metricLabel: "Recent possession → shot",
          metricValue: measurePct(recent.shotRate),
          sample: recent.sequences,
          sampleLabel: "recent possessions",
          quality: q,
        }),
      );
    }
  }

  if (att && att.trends.length >= 2) {
    const rows = att.trends;
    const half = Math.floor(rows.length / 2);
    const early = rows.slice(0, half);
    const late = rows.slice(rows.length - half);
    const avg = (xs: typeof rows) => (xs.length ? xs.reduce((s, r) => s + r.shots, 0) / xs.length : 0);
    const delta = round1(avg(late) - avg(early));
    const q = qualityOf(rows.length);
    out.push(
      pattern(ctx, {
        id: "trend.shots_per_match",
        category: "trend",
        title: "Change in shot volume over time",
        statement:
          q === "insufficient_data"
            ? `Only ${rows.length} matches in scope — not enough to read a change over time.`
            : `Observed in the tagged data: ${round1(avg(late))} shots per match in the later half of the scope vs ${round1(avg(early))} in the earlier half (${delta > 0 ? "+" : ""}${delta}).`,
        evidence: "Team Attacking · canonical shot attempts per match, in tagged match order",
        metricLabel: "Shots per match, later half",
        metricValue: String(round1(avg(late))),
        sample: rows.length,
        sampleLabel: "matches",
        quality: q,
      }),
    );
  }

  if (d && d.trends.length >= 2) {
    const rows = d.trends;
    const half = Math.floor(rows.length / 2);
    const early = rows.slice(0, half);
    const late = rows.slice(rows.length - half);
    const avg = (xs: typeof rows) =>
      xs.length ? xs.reduce((s, r) => s + r.conceded, 0) / xs.length : 0;
    const q = qualityOf(rows.length);
    const delta = round1(avg(late) - avg(early));
    out.push(
      pattern(ctx, {
        id: "trend.conceded_per_match",
        category: "trend",
        title: "Change in goals against us",
        statement:
          q === "insufficient_data"
            ? `Only ${rows.length} matches in scope — not enough to read a change in goals against us.`
            : `Observed in the tagged data: ${round1(avg(late))} goals against us per match in the later half of the scope vs ${round1(avg(early))} earlier (${delta > 0 ? "+" : ""}${delta}).`,
        evidence: "Team Defending · tagged goals against us per match, in tagged match order",
        metricLabel: "Goals against per match, later half",
        metricValue: String(round1(avg(late))),
        sample: rows.length,
        sampleLabel: "matches",
        quality: q,
      }),
    );
  }
  return out;
}

// -- Entry point ------------------------------------------------------------

export const INTELLIGENCE_LIMITATIONS: readonly string[] = [
  "Own team only. The opponent appears solely as a situation against us and is never analysed as a team.",
  "Every value is read from the existing analysis engines; nothing is recomputed and no coordinate, receiver, cause or outcome is invented.",
  "A pattern is an observation of the tagged data, not a tactical conclusion. Wording is fixed by sample size.",
  "Timing-dependent readings (tempo, duration, fast attacks) are withheld whenever the Sequence Engine reports insufficient timing quality.",
];

export function buildTeamIntelligence(
  input: TeamIntelligenceInput,
  options?: { nameOf?: (playerId: string) => string },
): TeamIntelligenceReport {
  const ctx: Ctx = { matches: input.matches, matchIds: [...input.matchIds] };
  const nameOf = options?.nameOf ?? ((id: string) => `Player ${id.slice(0, 6)}`);

  const patterns: TeamPattern[] = [];
  if (input.sequences) {
    patterns.push(...attackingPatterns(ctx, input.sequences));
    patterns.push(...buildUpPatterns(ctx, input.sequences));
    patterns.push(...sequencePatterns(ctx, input.sequences, input.attackingSequences));
    patterns.push(...progressionPatterns(ctx, input.sequences));
    patterns.push(...entryPatterns(ctx, input.sequences, input.attackingSequences));
  }
  if (input.passing) patterns.push(...passingPatterns(ctx, input.passing, nameOf));
  if (input.defending) {
    patterns.push(...defendingPatterns(ctx, input.defending, input.transitions));
    patterns.push(...concessionPatterns(ctx, input.defending, input.transitions));
  }
  if (input.setPieces) patterns.push(...setPiecePatterns(ctx, input.setPieces));
  patterns.push(...trendPatterns(ctx, input.sequences, input.attacking, input.defending));

  const counts: Record<PatternQuality, number> = {
    reliable: 0,
    limited_sample: 0,
    insufficient_data: 0,
  };
  for (const p of patterns) counts[p.quality]++;

  const order: PatternCategory[] = [
    "attacking",
    "build_up",
    "sequence",
    "progression",
    "entry",
    "passing",
    "defending",
    "concession",
    "set_piece",
    "trend",
  ];
  const groups: TeamIntelligenceGroup[] = order
    .map((category) => ({
      category,
      label: CATEGORY_LABEL[category],
      patterns: patterns.filter((p) => p.category === category),
    }))
    .filter((g) => g.patterns.length > 0);

  return {
    matches: input.matches,
    matchIds: ctx.matchIds,
    patterns,
    groups,
    counts,
    limitations: [...INTELLIGENCE_LIMITATIONS],
  };
}
