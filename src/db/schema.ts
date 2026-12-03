import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";
import type { LessonResults, SkillScores } from "@/lib/types";

/** Auth.js users + optional Broto progress fields. */
export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  /** Display name shown in the app (may differ from OAuth name). */
  displayName: text("displayName"),
  xp: integer("xp").notNull().default(0),
  streak: integer("streak").notNull().default(0),
  dailyGoal: integer("dailyGoal").notNull().default(60),
  dailyXp: integer("dailyXp").notNull().default(0),
  lastStreakDate: text("lastStreakDate"),
  startingLevel: text("startingLevel").notNull().default("absolute_beginner"),
  onboardingComplete: boolean("onboardingComplete").notNull().default(false),
  completedLessonIds: jsonb("completedLessonIds")
    .$type<string[]>()
    .notNull()
    .default([]),
  weakWordIds: jsonb("weakWordIds").$type<string[]>().notNull().default([]),
  archivedWordIds: jsonb("archivedWordIds").$type<string[]>().notNull().default([]),
  gotItAt: jsonb("gotItAt").$type<Record<string, string>>().notNull().default({}),
  srsCards: jsonb("srsCards")
    .$type<
      Record<
        string,
        {
          intervalDays: number;
          ease: number;
          dueAt: string;
          reps: number;
          lastReviewedAt?: string;
        }
      >
    >()
    .notNull()
    .default({}),
  skippedUnitIds: jsonb("skippedUnitIds").$type<string[]>().notNull().default([]),
  recommendedUnitId: text("recommendedUnitId"),
  lessonResults: jsonb("lessonResults").$type<LessonResults>().notNull().default({}),
  skillScores: jsonb("skillScores").$type<SkillScores>().notNull().default({}),
  dailyXpHistory: jsonb("dailyXpHistory")
    .$type<Record<string, number>>()
    .notNull()
    .default({}),
  streakFreezes: integer("streakFreezes").notNull().default(0),
  lastFreezeEarnedStreak: integer("lastFreezeEarnedStreak").notNull().default(0),
  freezeUsedDate: text("freezeUsedDate"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow().notNull(),
});

/** Normalized attempt log for grading analytics, checkpoints, and trend tracking. */
export const lessonAttempts = pgTable(
  "lesson_attempts",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: text("lessonId").notNull(),
    lessonKind: text("lessonKind").notNull().default("lesson"),
    score: integer("score").notNull(),
    tier: text("tier").notNull(),
    correctCount: integer("correctCount").notNull(),
    nearMissCount: integer("nearMissCount").notNull().default(0),
    wrongCount: integer("wrongCount").notNull(),
    skippedCount: integer("skippedCount").notNull().default(0),
    hintsUsed: integer("hintsUsed").notNull().default(0),
    durationMs: integer("durationMs").notNull().default(0),
    earnedXp: integer("earnedXp").notNull().default(0),
    passed: boolean("passed").notNull().default(true),
    createdAt: timestamp("createdAt", { mode: "date" }).defaultNow().notNull(),
  },
  (table) => [
    index("lesson_attempts_user_created_idx").on(table.userId, table.createdAt),
    index("lesson_attempts_user_lesson_idx").on(table.userId, table.lessonId),
  ]
);

export const accounts = pgTable(
  "accounts",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => ({
    compoundKey: primaryKey({
      columns: [account.provider, account.providerAccountId],
    }),
  })
);

export const sessions = pgTable("sessions", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationTokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => ({
    compoundKey: primaryKey({ columns: [vt.identifier, vt.token] }),
  })
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type LessonAttemptRow = typeof lessonAttempts.$inferSelect;
