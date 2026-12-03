import { z } from "zod";
import { STARTING_LEVELS } from "@/lib/types";

/** Remove ASCII control characters (C0 + DEL) and normalize surrounding/inner spaces. */
export function sanitizeDisplayName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const MAX_LESSONS = 500;
const MAX_WORDS = 2000;
const MAX_UNITS = 100;
const MAX_RECORD_KEYS = 2000;

const idString = (maxLen: number) => z.string().trim().min(1).max(maxLen);

const isoLikeString = z
  .string()
  .min(1)
  .max(64)
  .refine((v) => Number.isFinite(Date.parse(v)), "Invalid timestamp");

const dateKeyString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const srsCardSchema = z.object({
  intervalDays: z.number().min(0).max(3650),
  ease: z.number().min(1.0).max(5.0),
  dueAt: isoLikeString,
  reps: z.number().int().min(0).max(10_000),
  lastReviewedAt: isoLikeString.optional(),
});

function boundedRecord<V extends z.ZodTypeAny>(
  keyMaxLen: number,
  valueSchema: V
) {
  return z
    .record(idString(keyMaxLen), valueSchema)
    .refine(
      (obj) => Object.keys(obj).length <= MAX_RECORD_KEYS,
      `At most ${MAX_RECORD_KEYS} entries allowed`
    );
}

/** Validated and bounded payload for PUT /api/progress. */
export const progressSchema = z.object({
  displayName: z
    .string()
    .transform(sanitizeDisplayName)
    .pipe(z.string().min(1).max(64))
    .optional(),
  xp: z.number().int().min(0).max(10_000_000).optional(),
  streak: z.number().int().min(0).max(10_000).optional(),
  dailyGoal: z.number().int().min(1).max(500).optional(),
  dailyXp: z.number().int().min(0).max(50_000).optional(),
  lastStreakDate: dateKeyString.nullable().optional(),
  localDate: dateKeyString.optional(),
  startingLevel: z.enum(STARTING_LEVELS).optional(),
  onboardingComplete: z.boolean().optional(),
  completedLessonIds: z.array(idString(64)).max(MAX_LESSONS).optional(),
  weakWordIds: z.array(idString(128)).max(MAX_WORDS).optional(),
  archivedWordIds: z.array(idString(128)).max(MAX_WORDS).optional(),
  gotItAt: boundedRecord(128, isoLikeString).optional(),
  srsCards: boundedRecord(128, srsCardSchema).optional(),
  skippedUnitIds: z.array(idString(64)).max(MAX_UNITS).optional(),
  recommendedUnitId: idString(64).nullable().optional(),
});

export type ProgressPayloadInput = z.infer<typeof progressSchema>;
