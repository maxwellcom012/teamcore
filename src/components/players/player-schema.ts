import { z } from "zod";

export const PLAYER_POSITIONS = [
  "GK",
  "CB",
  "LB",
  "RB",
  "LWB",
  "RWB",
  "CDM",
  "CM",
  "CAM",
  "LM",
  "RM",
  "LW",
  "RW",
  "CF",
  "ST",
  "SS",
] as const;

export const PLAYER_STATUSES = ["active", "injured", "suspended", "unavailable"] as const;
export const FEET = ["left", "right", "both"] as const;

export const playerSchema = z.object({
  profile_id: z.string().uuid("Select a linked user"),
  season_id: z.string().uuid().nullable(),
  first_name: z.string().trim().min(1, "Required").max(80),
  last_name: z.string().trim().min(1, "Required").max(80),
  display_name: z
    .string()
    .trim()
    .max(80)
    .nullable()
    .transform((v) => (v && v.length ? v : null)),
  date_of_birth: z
    .string()
    .nullable()
    .transform((v) => (v && v.length ? v : null)),
  nationality: z
    .string()
    .trim()
    .max(2, "Use ISO alpha-2 code")
    .nullable()
    .transform((v) => (v && v.length ? v.toUpperCase() : null)),
  height_cm: z
    .union([z.number(), z.string(), z.null()])
    .transform((v) => (v === null || v === "" ? null : Number(v)))
    .refine((v) => v === null || (v > 0 && v < 260), "Between 1 and 259 cm"),
  weight_kg: z
    .union([z.number(), z.string(), z.null()])
    .transform((v) => (v === null || v === "" ? null : Number(v)))
    .refine((v) => v === null || (v > 0 && v < 200), "Between 1 and 199 kg"),
  preferred_foot: z.enum(FEET).nullable(),
  primary_position: z.enum(PLAYER_POSITIONS).nullable(),
  secondary_position: z.enum(PLAYER_POSITIONS).nullable(),
  jersey_number: z
    .union([z.number(), z.string(), z.null()])
    .transform((v) => (v === null || v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 99), "1–99"),
  status: z.enum(PLAYER_STATUSES),
  joined_at: z
    .string()
    .nullable()
    .transform((v) => (v && v.length ? v : null)),
  notes: z
    .string()
    .max(2000)
    .nullable()
    .transform((v) => (v && v.length ? v : null)),
});

export type PlayerFormValues = z.input<typeof playerSchema>;
export type PlayerSubmitValues = z.output<typeof playerSchema>;
