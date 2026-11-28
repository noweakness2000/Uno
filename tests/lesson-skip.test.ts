import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";

import { isPerfectLesson, useLessonStore } from "@/store/lesson-store";

describe("skipping an exercise", () => {
  beforeEach(() => {
    useLessonStore.getState().reset();
    useLessonStore.getState().startLesson("u1-l1");
  });

  test("earns 0 XP and counts neither correct nor wrong", () => {
    useLessonStore.getState().recordAnswer({
      correct: false,
      skipped: true,
      explanation: "Skipped for now.",
      xp: 0,
    });
    const s = useLessonStore.getState();
    assert.equal(s.earnedXp, 0);
    assert.equal(s.correctCount, 0);
    assert.equal(s.wrongCount, 0);
    assert.equal(s.skippedCount, 1);
    assert.equal(s.showFeedback, true);
    assert.equal(s.lastCorrect, null);
    assert.equal(s.lastSkipped, true);
    assert.equal(s.lastCorrectAnswer, "");
  });

  test("does not mark a weak word", () => {
    useLessonStore.getState().recordAnswer({
      correct: false,
      skipped: true,
      explanation: "Skipped for now.",
      wordCardIds: ["casa"],
      xp: 0,
    });
    assert.deepEqual(useLessonStore.getState().weakWordIds, []);
    assert.deepEqual(useLessonStore.getState().unsureWordIds, []);
    assert.deepEqual(useLessonStore.getState().reinforcedWordIds, []);
  });

  test("a real answer after a skip clears the skipped flag and scores", () => {
    useLessonStore.getState().recordAnswer({
      correct: false,
      skipped: true,
      explanation: "Skipped for now.",
      xp: 0,
    });
    useLessonStore.getState().recordAnswer({
      correct: true,
      explanation: "Nice.",
      xp: 5,
    });
    const s = useLessonStore.getState();
    assert.equal(s.earnedXp, 5);
    assert.equal(s.correctCount, 1);
    assert.equal(s.skippedCount, 1);
    assert.equal(s.lastSkipped, false);
  });
});

describe("isPerfectLesson", () => {
  test("a clean finished run is perfect", () => {
    assert.equal(
      isPerfectLesson({
        finished: true,
        correctCount: 10,
        wrongCount: 0,
        skippedCount: 0,
      }),
      true
    );
  });

  test("a skip disqualifies the Perfect bonus", () => {
    assert.equal(
      isPerfectLesson({
        finished: true,
        correctCount: 10,
        wrongCount: 0,
        skippedCount: 1,
      }),
      false
    );
  });

  test("a wrong answer disqualifies it", () => {
    assert.equal(
      isPerfectLesson({
        finished: true,
        correctCount: 10,
        wrongCount: 1,
        skippedCount: 0,
      }),
      false
    );
  });

  test("an unfinished run is never perfect", () => {
    assert.equal(
      isPerfectLesson({
        finished: false,
        correctCount: 10,
        wrongCount: 0,
        skippedCount: 0,
      }),
      false
    );
  });
});
