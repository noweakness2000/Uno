import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { DEMO_USER, UNITS } from "@/lib/mock-data";
import {
  getPlacementBanner,
  getRecommendedLessonId,
  recommendedUnitForLevel,
  skippedUnitsForLevel,
  suggestsIntermediate,
} from "@/lib/placement";
import type { DemoUser } from "@/lib/types";

const newBeginner = (completedLessonIds: string[]): DemoUser => ({
  ...DEMO_USER,
  startingLevel: "absolute_beginner",
  recommendedUnitId: "unit-1",
  skippedUnitIds: [],
  completedLessonIds,
});

describe("every unit is open; placement only recommends", () => {
  test("finishing intermediate lessons early doesn't move Continue", () => {
    assert.equal(getRecommendedLessonId(newBeginner([])), "u1-l1");
    assert.equal(
      getRecommendedLessonId(newBeginner(["u4-l1", "u7-l3"])),
      "u1-l1"
    );
  });

  test("opening an intermediate lesson doesn't change what gets suggested", () => {
    assert.equal(suggestsIntermediate(newBeginner(["u4-l1"])), false);
  });

  test("every unit has a level label", () => {
    assert.deepEqual(
      UNITS.map((u) => u.level),
      [
        "A1",
        "A1",
        "A1",
        "A2",
        "A2",
        "A2",
        "A2",
        "A2",
        "A2",
        "A2–B1",
        "A2",
        "A2–B1",
        "B1",
        "B1",
        "B1",
        "B1",
      ]
    );
  });

  test("maps starting levels to recommended and skipped units", () => {
    assert.equal(recommendedUnitForLevel("absolute_beginner"), "unit-1");
    assert.equal(recommendedUnitForLevel("some_words"), "unit-2");
    assert.equal(recommendedUnitForLevel("conversational_basics"), "unit-4");
    assert.equal(recommendedUnitForLevel("past_tense"), "unit-7");

    assert.deepEqual(skippedUnitsForLevel("absolute_beginner"), []);
    assert.deepEqual(skippedUnitsForLevel("some_words"), []);
    assert.deepEqual(skippedUnitsForLevel("conversational_basics"), [
      "unit-1",
      "unit-2",
      "unit-3",
    ]);
    assert.deepEqual(skippedUnitsForLevel("past_tense"), [
      "unit-1",
      "unit-2",
      "unit-3",
      "unit-4",
      "unit-5",
      "unit-6",
    ]);
  });

  test("routes Continue to the right first lesson for intermediate starts", () => {
    const pastUser: DemoUser = {
      ...DEMO_USER,
      startingLevel: "past_tense",
      recommendedUnitId: "unit-7",
      skippedUnitIds: skippedUnitsForLevel("past_tense"),
      completedLessonIds: [],
    };
    assert.equal(getRecommendedLessonId(pastUser), "u7-l1");
    assert.equal(suggestsIntermediate(pastUser), true);
    assert.match(getPlacementBanner(pastUser) ?? "", /Unit 7/);
  });
});
