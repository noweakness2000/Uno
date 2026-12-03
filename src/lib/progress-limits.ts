/**
 * Input limits for PUT /api/progress.
 *
 * The client computes progress, so these do NOT stop cheating — a signed-in
 * user can still claim any value inside them. They stop absurd values and
 * unbounded growth of a user's row. Keep them far above anything honest: a
 * rejected payload means that learner's progress stops syncing.
 */
import { z } from "zod";

export const PROGRESS_LIMITS = {
  /** Whole request body. Every current lesson and card at once is ~50 KB. */
  bodyBytes: 512 * 1024,
  xp: 1_000_000,
  dailyXp: 100_000,
  /** 100 years of daily practice. */
  streak: 36_500,
  /** Entries in any per-card list or map (236 cards today). */
  cardEntries: 2_000,
  lessonEntries: 2_000,
  unitEntries: 100,
  idLength: 100,
  timestampLength: 40,
  /**
   * Deliberately loose: repeated "Good" grades on one card grow its interval
   * geometrically, so honest data can reach millions of days.
   */
  intervalDays: 1_000_000_000,
  ease: 10,
  reps: 1_000_000,
} as const;

const L = PROGRESS_LIMITS;

const id = z.string().max(L.idLength);
const timestamp = z.string().max(L.timestampLength);
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const count = (max: number) => z.number().int().min(0).max(max);

/** Remove ASCII control characters (C0 + DEL) and normalize spaces. */
export function sanitizeDisplayName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const lessonResultSchema = z.object({
  bestScore: z.number().int().min(0).max(100),
  lastScore: z.number().int().min(0).max(100),
  bestTier: z.enum(["gold", "silver", "bronze", "practice"]),
  attempts: count(100_000),
  passed: z.boolean(),
  distinction: z.boolean().optional(),
  bestDurationMs: count(3_600_000).optional(),
  lastCompletedAt: timestamp,
});

const skillMetricSchema = z.object({
  score: z.number().int().min(0).max(100),
  attempts: count(1_000_000),
  updatedAt: timestamp,
});

const skillScoresSchema = z
  .object({
    vocabulary: skillMetricSchema.optional(),
    grammar: skillMetricSchema.optional(),
    listening: skillMetricSchema.optional(),
    reading: skillMetricSchema.optional(),
    writing: skillMetricSchema.optional(),
    speaking: skillMetricSchema.optional(),
  })
  .strict();

/** A string-keyed map with a bounded number of bounded-length keys. */
function boundedRecord<V extends z.ZodType>(value: V, maxEntries: number) {
  return z
    .record(id, value)
    .refine((r) => Object.keys(r).length <= maxEntries, {
      message: "Too many entries",
    });
}

export const progressSchema = z.object({
  displayName: z
    .string()
    .transform(sanitizeDisplayName)
    .pipe(z.string().min(1).max(64))
    .optional(),
  xp: count(L.xp).optional(),
  streak: count(L.streak).optional(),
  dailyGoal: z.number().int().min(1).max(500).optional(),
  dailyXp: count(L.dailyXp).optional(),
  lastStreakDate: dateKey.nullable().optional(),
  localDate: dateKey.optional(),
  startingLevel: z
    .enum(["absolute_beginner", "some_words", "conversational_basics", "past_tense"])
    .optional(),
  onboardingComplete: z.boolean().optional(),
  completedLessonIds: z.array(id).max(L.lessonEntries).optional(),
  weakWordIds: z.array(id).max(L.cardEntries).optional(),
  archivedWordIds: z.array(id).max(L.cardEntries).optional(),
  gotItAt: boundedRecord(timestamp, L.cardEntries).optional(),
  srsCards: boundedRecord(
    z.object({
      intervalDays: z.number().min(0).max(L.intervalDays),
      ease: z.number().min(0).max(L.ease),
      dueAt: timestamp,
      reps: count(L.reps),
      lastReviewedAt: timestamp.optional(),
    }),
    L.cardEntries
  ).optional(),
  skippedUnitIds: z.array(id).max(L.unitEntries).optional(),
  recommendedUnitId: id.nullable().optional(),
  lessonResults: boundedRecord(lessonResultSchema, L.lessonEntries).optional(),
  skillScores: skillScoresSchema.optional(),
  dailyXpHistory: z
    .record(dateKey, count(L.dailyXp))
    .refine((r) => Object.keys(r).length <= 120, { message: "Too many entries" })
    .optional(),
  streakFreezes: count(5).optional(),
  lastFreezeEarnedStreak: count(L.streak).optional(),
  freezeUsedDate: dateKey.nullable().optional(),
});

/**
 * Union of stored and incoming ids, capped. The server merges rather than
 * replaces, so without a cap many small requests could grow a list forever.
 * Stored ids come first and are the last to be dropped.
 */
export function mergeIdsCapped(
  stored: string[],
  incoming: string[],
  max: number
): string[] {
  const merged = Array.from(new Set([...stored, ...incoming]));
  return merged.slice(0, Math.max(max, stored.length));
}

/** Same rule for a merged map: every stored key stays, new keys fill up to max. */
export function capNewKeys<T>(
  stored: Record<string, T>,
  merged: Record<string, T>,
  max: number
): Record<string, T> {
  const keys = Object.keys(merged);
  if (keys.length <= max) return merged;
  let room = max - Object.keys(stored).length;
  return Object.fromEntries(
    keys
      .filter((k) => Object.hasOwn(stored, k) || room-- > 0)
      .map((k) => [k, merged[k]])
  );
}

export type LimitedJson =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413 };

/**
 * Parse a JSON body, giving up as soon as it passes `maxBytes`. Counts the
 * bytes actually read, because Content-Length can be absent or wrong.
 */
export async function readJsonWithLimit(
  req: Request,
  maxBytes: number = L.bodyBytes
): Promise<LimitedJson> {
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) {
    return { ok: false, status: 413 };
  }
  if (!req.body) return { ok: false, status: 400 };

  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400 };
  }
}
