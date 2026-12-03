import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  applySkillAttempts,
  effectiveSkillScore,
  findWeakestSkill,
  mergeSkillScores,
  skillsForExercise,
  wordStrengthPercent,
} from "@/lib/skills";
import { enrollLearnedCard } from "@/lib/srs";
import { applyLessonDay, applyStreakRollover } from "@/lib/streak";
import type { ConjugateExercise, TranslateExercise } from "@/lib/types";

describe("skills engine", () => {
  test("infers active skills from exercise type and translation direction", () => {
    const enEs: TranslateExercise = {
      id: "t1",
      type: "translate",
      prompt: "Translate",
      acceptedAnswers: ["hola"],
      explanation: "",
      xp: 5,
    };
    const esEn: TranslateExercise = { ...enEs, direction: "es-en" };
    const conj: ConjugateExercise = {
      id: "c1",
      type: "conjugate",
      prompt: "Conjugate",
      infinitive: "hablar",
      pronoun: "yo",
      tense: "Present",
      acceptedAnswers: ["hablo"],
      explanation: "",
      xp: 5,
    };
    assert.deepEqual(skillsForExercise(enEs), ["writing", "grammar"]);
    assert.deepEqual(skillsForExercise(esEn), ["reading", "vocabulary"]);
    assert.deepEqual(skillsForExercise(conj), ["grammar", "writing"]);
  });

  test("updates EWMA scores and detects weakest practiced skill", () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    const s1 = applySkillAttempts(
      {},
      [
        { skills: ["vocabulary"], outcome: 1 },
        { skills: ["vocabulary"], outcome: 1 },
        { skills: ["listening"], outcome: 0 },
        { skills: ["listening"], outcome: 0.65 },
      ],
      now
    );
    assert.equal(s1.vocabulary?.score, 100);
    assert.ok((s1.listening?.score ?? 100) < 50);
    assert.equal(findWeakestSkill(s1, now), "listening");
  });

  test("applies gentle inactivity decay after 14 days without zeroing out", () => {
    const updated = "2026-11-01T00:00:00.000Z";
    const freshCheck = effectiveSkillScore(
      { score: 80, attempts: 10, updatedAt: updated },
      new Date("2026-11-10T00:00:00.000Z")
    );
    assert.equal(freshCheck, 80);

    const idleCheck = effectiveSkillScore(
      { score: 80, attempts: 10, updatedAt: updated },
      new Date("2026-12-01T00:00:00.000Z") // 30 days → 16 idle days past 14 → -5 pts
    );
    assert.equal(idleCheck, 75);
  });

  test("merges skill scores preferring fresher updatedAt", () => {
    const merged = mergeSkillScores(
      { grammar: { score: 60, attempts: 5, updatedAt: "2026-12-01T00:00:00.000Z" } },
      { grammar: { score: 78, attempts: 8, updatedAt: "2026-12-02T00:00:00.000Z" } }
    );
    assert.equal(merged.grammar?.score, 78);
  });

  test("computes per-word strength and auto-enrolls cleanly learned cards 3 days out", () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    const card = enrollLearnedCard(undefined, now);
    assert.equal(card.intervalDays, 3);
    assert.equal(card.reps, 1);

    const strength = wordStrengthPercent({
      wordId: "hola",
      srsCards: { hola: card },
      weakWordIds: [],
      archivedWordIds: [],
      now,
    });
    assert.ok(strength !== null && strength >= 25 && strength <= 60);

    assert.equal(
      wordStrengthPercent({
        wordId: "hola",
        srsCards: {},
        weakWordIds: [],
        archivedWordIds: ["hola"],
        now,
      }),
      100
    );
  });
});

describe("streak freeze protection", () => {
  test("earns 1 freeze on day 7 and caps at 2 freezes", () => {
    const day7 = applyLessonDay(
      {
        streak: 6,
        dailyXp: 30,
        lastStreakDate: "2026-12-01",
        streakFreezes: 0,
        lastFreezeEarnedStreak: 0,
      },
      30,
      new Date("2026-12-02T12:00:00")
    );
    assert.equal(day7.streak, 7);
    assert.equal(day7.streakFreezes, 1);
    assert.equal(day7.lastFreezeEarnedStreak, 7);

    // Reaching day 21 when already at max 2 stays capped at 2.
    const day21 = applyLessonDay(
      {
        streak: 20,
        dailyXp: 30,
        lastStreakDate: "2026-12-01",
        streakFreezes: 2,
        lastFreezeEarnedStreak: 14,
      },
      30,
      new Date("2026-12-02T12:00:00")
    );
    assert.equal(day21.streakFreezes, 2);
  });

  test("auto-consumes 1 freeze to protect a single missed day", () => {
    const protectedUser = applyStreakRollover(
      {
        streak: 8,
        dailyXp: 60,
        lastStreakDate: "2026-11-30",
        streakFreezes: 1,
        lastFreezeEarnedStreak: 7,
        freezeUsedDate: null,
      },
      "2026-12-02"
    );
    assert.equal(protectedUser.streak, 8);
    assert.equal(protectedUser.streakFreezes, 0);
    assert.equal(protectedUser.lastStreakDate, "2026-12-01");
    assert.equal(protectedUser.freezeUsedDate, "2026-12-01");
    assert.equal(protectedUser.dailyXp, 0);
  });
});
