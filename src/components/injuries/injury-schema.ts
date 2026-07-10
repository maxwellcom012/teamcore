import { z } from "zod";

export const INJURY_SEVERITY = ["minor", "moderate", "severe", "season_ending"] as const;
export const INJURY_STATUS = ["active", "recovering", "resolved", "chronic"] as const;
export const BODY_SIDES = ["left", "right", "both", "central", "unspecified"] as const;

export const injurySchema = z
  .object({
    player_id: z.string().uuid("Select a player"),
    season_id: z.string().uuid().nullable(),
    injury_type: z.string().trim().min(1, "Required").max(120),
    body_area: z
      .string()
      .max(120)
      .nullable()
      .transform((v) => (v && v.length ? v : null)),
    body_side: z.enum(BODY_SIDES),
    mechanism: z
      .string()
      .max(500)
      .nullable()
      .transform((v) => (v && v.length ? v : null)),
    severity: z.enum(INJURY_SEVERITY),
    status: z.enum(INJURY_STATUS),
    injured_on: z.string().min(1, "Required"),
    expected_return_date: z
      .string()
      .nullable()
      .transform((v) => (v && v.length ? v : null)),
    actual_return_date: z
      .string()
      .nullable()
      .transform((v) => (v && v.length ? v : null)),
    notes: z
      .string()
      .max(2000)
      .nullable()
      .transform((v) => (v && v.length ? v : null)),
  })
  .refine(
    (v) => !v.expected_return_date || v.expected_return_date >= v.injured_on,
    { path: ["expected_return_date"], message: "Must be on/after injury date" },
  )
  .refine(
    (v) => !v.actual_return_date || v.actual_return_date >= v.injured_on,
    { path: ["actual_return_date"], message: "Must be on/after injury date" },
  );

export type InjuryFormValues = z.input<typeof injurySchema>;
export type InjurySubmitValues = z.output<typeof injurySchema>;
