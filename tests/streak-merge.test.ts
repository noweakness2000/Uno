import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { applyStreakRollover, mergeStreakFields } from "@/lib/streak";

const day = (streak: number, dailyXp: number, lastStreakDate: string | null) => ({
  streak,
  dailyXp,
  lastStreakDate,
});

describe("mergeStreakFields with the client's local day", () => {
  test("client one day ahead of UTC keeps its streak and XP", () => {
    // Server row last synced "yesterday" by the client's calendar.
    const server = day(5, 60, "2026-03-01");
    const client = day(6, 20, "2026-03-02");
    const merged = mergeStreakFields(server, client, "2026-03-02");
    assert.equal(merged.streak, 6);
    assert.equal(merged.dailyXp, 20);
    assert.equal(merged.lastStreakDate, "2026-03-02");
  });

  test("client one day behind UTC keeps the newer server day", () => {
    const server = day(7, 45, "2026-03-02");
    const client = day(6, 30, "2026-03-01");
    const merged = mergeStreakFields(server, client, "2026-03-01");
    assert.equal(merged.streak, 7);
    assert.equal(merged.dailyXp, 45);
    assert.equal(merged.lastStreakDate, "2026-03-02");
  });

  test("same day takes the higher counters", () => {
    const merged = mergeStreakFields(
      day(4, 30, "2026-03-02"),
      day(4, 50, "2026-03-02"),
      "2026-03-02"
    );
    assert.equal(merged.streak, 4);
    assert.equal(merged.dailyXp, 50);
    assert.equal(merged.lastStreakDate, "2026-03-02");
  });

  test("across midnight the new day's XP replaces yesterday's", () => {
    const merged = mergeStreakFields(
      day(5, 60, "2026-03-01"),
      day(6, 12, "2026-03-02"),
      "2026-03-02"
    );
    assert.equal(merged.streak, 6);
    assert.equal(merged.dailyXp, 12);
    assert.equal(merged.lastStreakDate, "2026-03-02");
  });

  test("an untouched row rolls over to today's zero on a new day", () => {
    const merged = mergeStreakFields(
      day(5, 60, "2026-03-01"),
      day(5, 60, "2026-03-01"),
      "2026-03-02"
    );
    assert.equal(merged.streak, 5);
    assert.equal(merged.dailyXp, 0);
  });

  test("a real gap still breaks the streak", () => {
    const merged = mergeStreakFields(
      day(5, 60, "2026-02-27"),
      day(5, 60, "2026-02-27"),
      "2026-03-02"
    );
    assert.equal(merged.streak, 0);
    assert.equal(merged.dailyXp, 0);
  });

  test("a client day ahead of the server never zeroes the row", () => {
    const merged = mergeStreakFields(
      day(3, 40, "2026-03-02"),
      day(3, 40, "2026-03-02"),
      "2026-03-01"
    );
    assert.equal(merged.streak, 3);
    assert.equal(merged.dailyXp, 40);
  });

  test("no localDate means no rollover at all", () => {
    const merged = mergeStreakFields(
      day(5, 60, "2026-03-01"),
      day(5, 60, "2026-03-01"),
      null
    );
    assert.equal(merged.streak, 5);
    assert.equal(merged.dailyXp, 60);
  });

  test("missing dates keep the higher counters without a rollover", () => {
    const merged = mergeStreakFields(day(2, 10, null), day(3, 5, null), null);
    assert.equal(merged.streak, 3);
    assert.equal(merged.dailyXp, 10);
    assert.equal(merged.lastStreakDate, null);
  });
});

describe("applyStreakRollover accepts a date key", () => {
  test("same day is a no-op", () => {
    const user = day(4, 30, "2026-03-02");
    assert.deepEqual(applyStreakRollover(user, "2026-03-02"), user);
  });

  test("a stored day ahead of the given today is left alone", () => {
    const user = day(4, 30, "2026-03-02");
    assert.deepEqual(applyStreakRollover(user, "2026-03-01"), user);
  });

  test("yesterday's XP resets but the streak holds", () => {
    const out = applyStreakRollover(day(4, 30, "2026-03-01"), "2026-03-02");
    assert.equal(out.streak, 4);
    assert.equal(out.dailyXp, 0);
    assert.equal(out.lastStreakDate, "2026-03-01");
  });
});
