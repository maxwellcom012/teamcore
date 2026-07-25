import { z } from "zod";

export const SESSION_TYPES = ["training", "match"] as const;

export const attendanceSessionSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  session_type: z.enum(SESSION_TYPES),
  session_date: z.string().min(1, "Date is required"),
  duration_minutes: z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((v) => {
      if (v === null || v === undefined || v === "") return null;
      const n = typeof v === "number" ? v : Number(v);
      return Number.isFinite(n) ? Math.round(n) : null;
    })
    .pipe(
      z
        .number()
        .int()
        .min(1, "Duration must be at least 1 minute")
        .max(600, "Duration must be 600 minutes or less")
        .nullable(),
    ),
  notes: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .optional()
    .transform((v) => v ?? null),
});

export type AttendanceSessionFormValues = z.input<typeof attendanceSessionSchema>;
export type AttendanceSessionSubmitValues = z.output<typeof attendanceSessionSchema>;
