import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { formatLeaderboardEntries, publicDisplayName } from "@/lib/leaderboard";
import { progressSchema, sanitizeDisplayName } from "@/lib/progress-schema";

describe("leaderboard formatting (no internal ID leaks)", () => {
  test("never emits internal user ids in public entries", () => {
    const entries = formatLeaderboardEntries(
      [
        {
          id: "550e8400-e29b-41d4-a716-446655440000",
          displayName: "Elena",
          name: "Elena OAuth",
          xp: 420,
          streak: 7,
        },
        {
          id: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
          displayName: "Learner",
          name: "Mateo",
          xp: 180,
          streak: 2,
        },
      ],
      "6ba7b810-9dad-11d1-80b4-00c04fd430c8"
    );

    assert.equal(entries.length, 2);
    assert.deepEqual(Object.keys(entries[0]).sort(), [
      "isMe",
      "name",
      "rank",
      "streak",
      "xp",
    ]);
    assert.equal("id" in entries[0], false);
    assert.equal(entries[0].isMe, false);
    assert.equal(entries[1].isMe, true);
    assert.equal(entries[1].name, "Mateo");
    assert.equal(entries[1].rank, 2);
  });

  test("falls back cleanly from placeholder names to Learner", () => {
    assert.equal(publicDisplayName("Guest", "Learner"), "Learner");
    assert.equal(publicDisplayName("  Sofia  ", "Fallback"), "Sofia");
  });
});

describe("progressSchema validation & sanitization", () => {
  test("sanitizes control characters and collapses whitespace in displayName", () => {
    assert.equal(sanitizeDisplayName("  Ana\u0000\n  Maria\t "), "Ana Maria");
    const parsed = progressSchema.safeParse({ displayName: "  Carlos\u0007  " });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.displayName, "Carlos");
    }
  });

  test("rejects control-only displayName, negative/absurd XP, and invalid dates", () => {
    assert.equal(progressSchema.safeParse({ displayName: "\u0000\n" }).success, false);
    assert.equal(progressSchema.safeParse({ xp: -1 }).success, false);
    assert.equal(progressSchema.safeParse({ xp: 99_999_999 }).success, false);
    assert.equal(progressSchema.safeParse({ dailyGoal: 999 }).success, false);
    assert.equal(
      progressSchema.safeParse({ lastStreakDate: "03/01/2026" }).success,
      false
    );
  });

  test("enforces upper bounds on arrays and SRS card records", () => {
    const tooManyLessons = Array.from({ length: 2001 }, (_, i) => `u1-l${i}`);
    assert.equal(
      progressSchema.safeParse({ completedLessonIds: tooManyLessons }).success,
      false
    );

    const validSrs = progressSchema.safeParse({
      srsCards: {
        hola: {
          intervalDays: 3,
          ease: 2.5,
          dueAt: "2026-12-05T12:00:00.000Z",
          reps: 2,
          lastReviewedAt: "2026-12-02T12:00:00.000Z",
        },
      },
    });
    assert.equal(validSrs.success, true);

    const badSrs = progressSchema.safeParse({
      srsCards: {
        hola: {
          intervalDays: 2_000_000_000,
          ease: 2.5,
          dueAt: "x".repeat(50),
          reps: 1,
        },
      },
    });
    assert.equal(badSrs.success, false);
  });
});
