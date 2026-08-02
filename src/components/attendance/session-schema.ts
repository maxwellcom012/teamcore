import { z } from "zod";

export const SESSION_TYPES = ["training", "match"] as const;

export const attendanceSessionSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  session_type: z.enum(SESSION_TYPES),
  session_date: z.string().min(1, "Date is required"),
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
