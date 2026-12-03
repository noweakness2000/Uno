import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  CHECKPOINT_DISTINCTION_BONUS_XP,
  CHECKPOINT_IMPROVE_BONUS_XP,
  CHECKPOINT_PASS_BONUS_XP,
  NORMAL_GOLD_BONUS_XP,
  NORMAL_SILVER_BONUS_XP,
  computeGradeBonusXp,
  computeLessonScore,
  estimateCefrLevel,
  isCheckpointLessonId,
  mergeDailyXpHistory,
  mergeLessonResults,
  upsertLessonResult,
} from "@/lib/scoring";
import { UNITS } from "@/lib/mock-data";

describe("isCheckpointLessonId", () => {
  test("treats lesson 12 of any unit as a checkpoint", () => {
    assert.equal(isCheckpointLessonId("u1-l12"), true);
    assert.equal(isCheckpointLessonId("u16-l12"), true);
    assert.equal(isCheckpointLessonId("u1-l11"), false);
    assert.equal(isCheckpointLessonId("u1-l1"), false);
  });
});

describe("computeLessonScore", () => {
  test("awards 100 / gold for a flawless run", () => {
    const res = computeLessonScore({
      correctFirstTry: 10,
      correctAfterNearMiss: 0,
      wrongCount: 0,
      skippedCount: 0,
      hintsUsed: 0,
      durationMs: 70_000,
      isCheckpoint: false,
    });
    assert.equal(res.score, 100);
    assert.equal(res.accuracyPct, 100);
    assert.equal(res.tier, "gold");
    assert.equal(res.passed, true);
  });

  test("credits near-miss retries at half weight and deducts capped hint penalty", () => {
    const res = computeLessonScore({
      correctFirstTry: 8,
      correctAfterNearMiss: 2,
      wrongCount: 0,
      skippedCount: 0,
      hintsUsed: 2,
      durationMs: 200_000,
      isCheckpoint: false,
    });
    // Raw accuracy = (8 + 1) / 10 = 90%, hint penalty = 6 → 84
    assert.equal(res.score, 84);
    assert.equal(res.hintPenalty, 6);
    assert.equal(res.tier, "bronze");
    assert.equal(res.passed, true);
  });

  test("caps score proportionally when exercises are skipped", () => {
    const res = computeLessonScore({
      correctFirstTry: 5,
      correctAfterNearMiss: 0,
      wrongCount: 0,
      skippedCount: 5,
      hintsUsed: 0,
      durationMs: 120_000,
      isCheckpoint: false,
    });
    assert.equal(res.score, 50);
    assert.equal(res.paceBonus, 0);
  });

  test("enforces 80% passing threshold and 95% distinction on checkpoints", () => {
    const failCp = computeLessonScore({
      correctFirstTry: 7,
      correctAfterNearMiss: 0,
      wrongCount: 3,
      skippedCount: 0,
      hintsUsed: 0,
      durationMs: 180_000,
      isCheckpoint: true,
    });
    assert.equal(failCp.score, 70);
    assert.equal(failCp.passed, false);
    assert.equal(failCp.tier, "practice");

    const passCp = computeLessonScore({
      correctFirstTry: 8,
      correctAfterNearMiss: 0,
      wrongCount: 2,
      skippedCount: 0,
      hintsUsed: 0,
      durationMs: 180_000,
      isCheckpoint: true,
    });
    assert.equal(passCp.score, 80);
    assert.equal(passCp.passed, true);
    assert.equal(passCp.distinction, false);
    assert.equal(passCp.tier, "bronze");

    const distCp = computeLessonScore({
      correctFirstTry: 19,
      correctAfterNearMiss: 0,
      wrongCount: 1,
      skippedCount: 0,
      hintsUsed: 0,
      durationMs: 300_000,
      isCheckpoint: true,
    });
    assert.equal(distCp.score, 96); // 95 base + 1 pace bonus (15s/item)
    assert.equal(distCp.paceBonus, 1);
    assert.equal(distCp.passed, true);
    assert.equal(distCp.distinction, true);
    assert.equal(distCp.tier, "gold");
  });

  test("handles zero graded items safely", () => {
    const res = computeLessonScore({
      correctFirstTry: 0,
      correctAfterNearMiss: 0,
      wrongCount: 0,
      skippedCount: 3,
      hintsUsed: 0,
      durationMs: 10_000,
      isCheckpoint: false,
    });
    assert.equal(res.score, 0);
    assert.equal(res.passed, false);
  });
});

describe("computeGradeBonusXp", () => {
  test("awards normal gold and silver bonuses", () => {
    assert.equal(
      computeGradeBonusXp({
        score: 100,
        tier: "gold",
        passed: true,
        distinction: false,
        isCheckpoint: false,
        isPerfect: true,
      }),
      NORMAL_GOLD_BONUS_XP
    );
    assert.equal(
      computeGradeBonusXp({
        score: 88,
        tier: "silver",
        passed: true,
        distinction: false,
        isCheckpoint: false,
        isPerfect: false,
      }),
      NORMAL_SILVER_BONUS_XP
    );
  });

  test("awards checkpoint first-pass, distinction, and improvement bonuses without farming", () => {
    const firstPass = computeGradeBonusXp({
      score: 84,
      tier: "bronze",
      passed: true,
      distinction: false,
      isCheckpoint: true,
      isPerfect: false,
    });
    assert.equal(firstPass, CHECKPOINT_PASS_BONUS_XP);

    const prev = upsertLessonResult(undefined, {
      score: 84,
      tier: "bronze",
      passed: true,
      distinction: false,
    });
    // Repeat at same or lower score earns 0 bonus.
    assert.equal(
      computeGradeBonusXp({
        score: 82,
        tier: "bronze",
        passed: true,
        distinction: false,
        isCheckpoint: true,
        isPerfect: false,
        previous: prev,
      }),
      0
    );
    // Retake improving to Distinction earns improve + distinction bonus.
    assert.equal(
      computeGradeBonusXp({
        score: 96,
        tier: "gold",
        passed: true,
        distinction: true,
        isCheckpoint: true,
        isPerfect: false,
        previous: prev,
      }),
      CHECKPOINT_IMPROVE_BONUS_XP + CHECKPOINT_DISTINCTION_BONUS_XP
    );
  });
});

describe("mergeLessonResults & mergeDailyXpHistory", () => {
  test("keeps best score/tier and most recent attempt", () => {
    const a = {
      "u1-l1": {
        bestScore: 95,
        lastScore: 95,
        bestTier: "gold" as const,
        attempts: 2,
        passed: true,
        lastCompletedAt: "2026-12-01T10:00:00.000Z",
      },
    };
    const b = {
      "u1-l1": {
        bestScore: 80,
        lastScore: 80,
        bestTier: "bronze" as const,
        attempts: 3,
        passed: true,
        lastCompletedAt: "2026-12-02T10:00:00.000Z",
      },
    };
    const merged = mergeLessonResults(a, b);
    assert.equal(merged["u1-l1"].bestScore, 95);
    assert.equal(merged["u1-l1"].lastScore, 80);
    assert.equal(merged["u1-l1"].bestTier, "gold");
    assert.equal(merged["u1-l1"].attempts, 3);
  });

  test("trims daily XP history to maxDays", () => {
    const history: Record<string, number> = {};
    for (let i = 1; i <= 10; i++) {
      history[`2026-11-${String(i).padStart(2, "0")}`] = i * 10;
    }
    const trimmed = mergeDailyXpHistory(history, { "2026-11-10": 150 }, 5);
    assert.deepEqual(Object.keys(trimmed), [
      "2026-11-06",
      "2026-11-07",
      "2026-11-08",
      "2026-11-09",
      "2026-11-10",
    ]);
    assert.equal(trimmed["2026-11-10"], 150);
  });
});

describe("estimateCefrLevel", () => {
  test("starts at Pre-A1 and advances to A1 once Units 1–3 checkpoints pass", () => {
    const fresh = estimateCefrLevel({
      units: UNITS,
      lessonResults: {},
      completedLessonIds: [],
      skillScores: {},
    });
    assert.equal(fresh.level, "Pre-A1");
    assert.equal(fresh.nextLevel, "A1");

    const pass = {
      bestScore: 88,
      lastScore: 88,
      bestTier: "silver" as const,
      attempts: 1,
      passed: true,
      lastCompletedAt: "2026-12-02T00:00:00.000Z",
    };
    const a1 = estimateCefrLevel({
      units: UNITS,
      lessonResults: { "u1-l12": pass, "u2-l12": pass, "u3-l12": pass },
      completedLessonIds: [],
      skillScores: {
        vocabulary: { score: 80, attempts: 10, updatedAt: "2026-12-02T00:00:00.000Z" },
      },
    });
    assert.equal(a1.level, "A1");
    assert.equal(a1.nextLevel, "A2");
  });
});
