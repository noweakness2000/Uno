import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { buildWeakSpotDrill } from "@/lib/weak-drill";

describe("buildWeakSpotDrill", () => {
  test("prioritizes exercises covering weak word cards", () => {
    const items = buildWeakSpotDrill({
      weakWordIds: ["hola", "gracias"],
      limit: 6,
    });
    assert.equal(items.length, 6);
    const hitsWeak = items.filter((e) =>
      (e.wordCardIds ?? []).some((id) => id === "hola" || id === "gracias")
    );
    assert.ok(hitsWeak.length >= 3, "should strongly prioritize weak word exercises");
    assert.ok(items.every((e) => e.type !== "teach"), "never includes teach cards");
  });

  test("falls back cleanly when learner has no weak words yet", () => {
    const items = buildWeakSpotDrill({
      weakWordIds: [],
      weakestSkill: "grammar",
      limit: 5,
    });
    assert.equal(items.length, 5);
  });
});
