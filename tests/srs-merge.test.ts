import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  ensureDueSoon,
  gradeAgain,
  gradeGood,
  mergeSrsCards,
  type SrsCards,
} from "@/lib/srs";

const at = (iso: string) => new Date(iso);

describe("mergeSrsCards", () => {
  test("an Again grade beats a stale copy with more reps", () => {
    const server: SrsCards = {
      casa: {
        intervalDays: 12,
        ease: 2.6,
        dueAt: "2026-03-20T10:00:00.000Z",
        reps: 4,
        lastReviewedAt: "2026-03-01T10:00:00.000Z",
      },
    };
    const client: SrsCards = {
      casa: gradeAgain(server.casa, at("2026-03-02T10:00:00.000Z")),
    };
    const merged = mergeSrsCards(server, client);
    assert.equal(merged.casa.reps, 0);
    assert.equal(merged.casa.lastReviewedAt, "2026-03-02T10:00:00.000Z");
  });

  test("a lesson miss (ensureDueSoon) beats a stale copy too", () => {
    const server: SrsCards = {
      casa: {
        intervalDays: 12,
        ease: 2.6,
        dueAt: "2026-03-20T10:00:00.000Z",
        reps: 4,
        lastReviewedAt: "2026-03-01T10:00:00.000Z",
      },
    };
    const client: SrsCards = {
      casa: ensureDueSoon(server.casa, at("2026-03-02T10:00:00.000Z")),
    };
    const merged = mergeSrsCards(server, client);
    assert.equal(merged.casa.dueAt, "2026-03-02T10:00:00.000Z");
    assert.equal(merged.casa.intervalDays, 1);
  });

  test("a newer Good grade wins over an older Again grade", () => {
    const server: SrsCards = {
      casa: {
        intervalDays: 1,
        ease: 2.3,
        dueAt: "2026-03-01T10:00:00.000Z",
        reps: 0,
        lastReviewedAt: "2026-03-01T10:00:00.000Z",
      },
    };
    const client: SrsCards = {
      casa: gradeGood(server.casa, at("2026-03-02T10:00:00.000Z")),
    };
    const merged = mergeSrsCards(server, client);
    assert.equal(merged.casa.reps, 1);
    assert.equal(merged.casa.lastReviewedAt, "2026-03-02T10:00:00.000Z");
  });

  test("an older client copy does not overwrite a newer server copy", () => {
    const server: SrsCards = {
      casa: {
        intervalDays: 6,
        ease: 2.5,
        dueAt: "2026-03-08T10:00:00.000Z",
        reps: 2,
        lastReviewedAt: "2026-03-02T10:00:00.000Z",
      },
    };
    const client: SrsCards = {
      casa: {
        intervalDays: 1,
        ease: 2.3,
        dueAt: "2026-03-01T10:00:00.000Z",
        reps: 0,
        lastReviewedAt: "2026-03-01T10:00:00.000Z",
      },
    };
    const merged = mergeSrsCards(server, client);
    assert.equal(merged.casa.reps, 2);
    assert.equal(merged.casa.intervalDays, 6);
  });

  test("legacy copies without timestamps fall back to higher reps", () => {
    const server: SrsCards = {
      casa: { intervalDays: 6, ease: 2.5, dueAt: "2026-03-08T10:00:00.000Z", reps: 3 },
    };
    const client: SrsCards = {
      casa: { intervalDays: 1, ease: 2.3, dueAt: "2026-03-01T10:00:00.000Z", reps: 0 },
    };
    const merged = mergeSrsCards(server, client);
    assert.equal(merged.casa.reps, 3);
  });

  test("a fresh client review wins over a legacy card", () => {
    const server: SrsCards = {
      casa: { intervalDays: 6, ease: 2.5, dueAt: "2026-03-08T10:00:00.000Z", reps: 3 },
    };
    const client: SrsCards = {
      casa: gradeAgain(server.casa, at("2026-03-02T10:00:00.000Z")),
    };
    const merged = mergeSrsCards(server, client);
    assert.equal(merged.casa.reps, 0);
  });

  test("cards only on one side are kept", () => {
    const merged = mergeSrsCards(
      { casa: { intervalDays: 1, ease: 2.3, dueAt: "2026-03-01T10:00:00.000Z", reps: 0 } },
      { jugo: { intervalDays: 2, ease: 2.3, dueAt: "2026-03-02T10:00:00.000Z", reps: 1 } }
    );
    assert.deepEqual(Object.keys(merged).sort(), ["casa", "jugo"]);
  });
});
