import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { DEMO_USER, UNITS } from "@/lib/mock-data";
import { getRecommendedLessonId, suggestsIntermediate } from "@/lib/placement";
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
      ["A1", "A1", "A1", "A2", "A2", "A2", "A2", "A2", "A2", "A2–B1", "A2"]
    );
  });
});
