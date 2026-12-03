-- Additive, idempotent migration for Broto grading, 5-skill tracking,
-- daily XP history, streak freeze protection, and normalized lesson attempts.
-- Safe to run against live Postgres; existing app versions continue working.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "lessonResults" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "skillScores" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "dailyXpHistory" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "streakFreezes" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lastFreezeEarnedStreak" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "freezeUsedDate" text;

CREATE TABLE IF NOT EXISTS "lesson_attempts" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "lessonId" text NOT NULL,
  "lessonKind" text NOT NULL DEFAULT 'lesson',
  "score" integer NOT NULL,
  "tier" text NOT NULL,
  "correctCount" integer NOT NULL,
  "nearMissCount" integer NOT NULL DEFAULT 0,
  "wrongCount" integer NOT NULL,
  "skippedCount" integer NOT NULL DEFAULT 0,
  "hintsUsed" integer NOT NULL DEFAULT 0,
  "durationMs" integer NOT NULL DEFAULT 0,
  "earnedXp" integer NOT NULL DEFAULT 0,
  "passed" boolean NOT NULL DEFAULT true,
  "createdAt" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "lesson_attempts_user_created_idx"
  ON "lesson_attempts" ("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "lesson_attempts_user_lesson_idx"
  ON "lesson_attempts" ("userId", "lessonId");
