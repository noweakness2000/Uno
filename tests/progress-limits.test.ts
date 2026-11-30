import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { LESSONS, UNITS, WORD_CARDS } from "@/lib/mock-data";
import {
  PROGRESS_LIMITS as L,
  capNewKeys,
  mergeIdsCapped,
  progressSchema,
  readJsonWithLimit,
} from "@/lib/progress-limits";
import { gradeGood, type SrsCardState } from "@/lib/srs";

const accepts = (payload: unknown) => progressSchema.safeParse(payload).success;
const many = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);
const card = { intervalDays: 3, ease: 2.5, dueAt: "2026-11-29T00:00:00.000Z", reps: 2 };

/** A learner with every lesson and card in every list at once. */
function fullHonestPayload() {
  const now = new Date().toISOString();
  const cards = Object.keys(WORD_CARDS);
  return {
    displayName: "A".repeat(40),
    xp: 20_000,
    streak: 900,
    dailyGoal: 150,
    dailyXp: 900,
    lastStreakDate: "2026-11-29",
    localDate: "2026-11-29",
    startingLevel: "absolute_beginner",
    onboardingComplete: true,
    completedLessonIds: Object.keys(LESSONS),
    weakWordIds: cards,
    archivedWordIds: cards,
    gotItAt: Object.fromEntries(cards.map((c) => [c, now])),
    srsCards: Object.fromEntries(
      cards.map((c) => [c, { ...card, dueAt: now, lastReviewedAt: now }])
    ),
    skippedUnitIds: UNITS.map((u) => u.id),
    recommendedUnitId: "unit-11",
  };
}

describe("progress limits never reject honest data", () => {
  test("a learner with everything passes, well under the size limit", () => {
    const payload = fullHonestPayload();
    assert.equal(accepts(payload), true);
    // Room for the card count to roughly quadruple.
    assert.ok(JSON.stringify(payload).length * 4 < L.bodyBytes);
  });

  test("a card graded Good many times in a row still passes", () => {
    let state: SrsCardState | undefined;
    for (let i = 0; i < 25; i++) state = gradeGood(state);
    assert.equal(accepts({ srsCards: { hola: state } }), true);
  });
});

describe("progress limits reject abuse", () => {
  test("oversized numbers", () => {
    for (const bad of [
      { xp: L.xp + 1 },
      { xp: 2 ** 40 },
      { xp: -1 },
      { streak: L.streak + 1 },
      { dailyXp: L.dailyXp + 1 },
      { srsCards: { a: { ...card, intervalDays: L.intervalDays + 1 } } },
      { srsCards: { a: { ...card, ease: 11 } } },
      { srsCards: { a: { ...card, reps: L.reps + 1 } } },
    ]) {
      assert.equal(accepts(bad), false, JSON.stringify(bad));
    }
  });

  test("oversized lists and maps", () => {
    const keys = many(L.cardEntries + 1);
    for (const bad of [
      { completedLessonIds: many(L.lessonEntries + 1) },
      { weakWordIds: keys },
      { archivedWordIds: keys },
      { gotItAt: Object.fromEntries(keys.map((k) => [k, "x"])) },
      { srsCards: Object.fromEntries(keys.map((k) => [k, card])) },
      { skippedUnitIds: many(L.unitEntries + 1) },
    ]) {
      assert.equal(accepts(bad), false, Object.keys(bad)[0]);
    }
  });

  test("oversized text", () => {
    const long = "x".repeat(L.idLength + 1);
    for (const bad of [
      { displayName: "x".repeat(65) },
      { completedLessonIds: [long] },
      { weakWordIds: [long] },
      { gotItAt: { [long]: "x" } },
      { gotItAt: { a: "x".repeat(L.timestampLength + 1) } },
      { srsCards: { [long]: card } },
      { srsCards: { a: { ...card, dueAt: long } } },
      { recommendedUnitId: long },
    ]) {
      assert.equal(accepts(bad), false, JSON.stringify(bad).slice(0, 60));
    }
  });
});

describe("merged results stay capped", () => {
  test("repeated requests can't grow an id list past the cap", () => {
    assert.deepEqual(mergeIdsCapped(["a", "b"], ["b", "c", "d"], 3), ["a", "b", "c"]);
  });

  test("nothing already stored is dropped, even above the cap", () => {
    assert.deepEqual(mergeIdsCapped(["a", "b", "c"], ["d"], 2), ["a", "b", "c"]);
    assert.deepEqual(capNewKeys({ a: 1, b: 2 }, { a: 9, b: 2, c: 3 }, 1), { a: 9, b: 2 });
  });

  test("new map keys fill only the remaining room", () => {
    assert.deepEqual(capNewKeys({ a: 1 }, { a: 1, b: 2, c: 3 }, 2), { a: 1, b: 2 });
  });
});

describe("readJsonWithLimit", () => {
  const request = (body: BodyInit, headers: Record<string, string> = {}) =>
    new Request("http://localhost/api/progress", {
      method: "PUT",
      body,
      headers,
      // Required by Node for a streamed body.
      duplex: "half",
    } as RequestInit);

  test("parses a normal body, including multi-byte text", async () => {
    assert.deepEqual(await readJsonWithLimit(request('{"displayName":"José"}')), {
      ok: true,
      value: { displayName: "José" },
    });
  });

  test("rejects a body over the limit", async () => {
    const result = await readJsonWithLimit(request(JSON.stringify("x".repeat(200))), 100);
    assert.deepEqual(result, { ok: false, status: 413 });
  });

  test("counts streamed bytes when there is no Content-Length", async () => {
    const stream = new ReadableStream({
      start(controller) {
        for (let i = 0; i < 20; i++) controller.enqueue(new Uint8Array(10).fill(32));
        controller.close();
      },
    });
    assert.deepEqual(await readJsonWithLimit(request(stream), 100), { ok: false, status: 413 });
  });

  test("trusts a too-large Content-Length without reading", async () => {
    const result = await readJsonWithLimit(request("{}", { "content-length": "999" }), 100);
    assert.deepEqual(result, { ok: false, status: 413 });
  });

  test("rejects invalid JSON", async () => {
    assert.deepEqual(await readJsonWithLimit(request("{nope")), { ok: false, status: 400 });
  });
});
