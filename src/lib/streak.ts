/** Local-calendar streak helpers. Dates are YYYY-MM-DD in the device timezone. */

export function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function shiftDateKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return localDateKey(dt);
}

export const STREAK_FREEZE_STEP = 7;
export const MAX_STREAK_FREEZES = 2;

export type StreakFields = {
  streak: number;
  dailyXp: number;
  lastStreakDate?: string | null;
  streakFreezes?: number;
  lastFreezeEarnedStreak?: number;
  freezeUsedDate?: string | null;
};

export type DailyXpFields = Pick<StreakFields, "dailyXp" | "lastStreakDate">;

/** True if the last practice day still counts as an active streak. */
export function streakIsAlive(
  lastStreakDate: string | null | undefined,
  now = new Date()
): boolean {
  const last = lastStreakDate || "";
  if (!last) return false;
  const today = localDateKey(now);
  return last === today || last === shiftDateKey(today, -1);
}

/** Streak to show: stored value if last practice was today or yesterday, else 0. */
export function effectiveStreak(user: StreakFields, now = new Date()): number {
  if (!streakIsAlive(user.lastStreakDate, now)) return 0;
  return Math.max(0, user.streak);
}

/** Today's XP — 0 unless last practice was this local calendar day. */
export function effectiveDailyXp(user: DailyXpFields, now = new Date()): number {
  const last = user.lastStreakDate || "";
  if (!last || last !== localDateKey(now)) return 0;
  return Math.max(0, user.dailyXp);
}

/**
 * Persist midnight rollover: keep streak overnight (until a missed day),
 * zero today's XP on a new morning, and break the streak after a gap.
 */
export function applyStreakRollover<T extends StreakFields>(
  user: T,
  todayOrNow: string | Date = new Date()
): T {
  const today =
    typeof todayOrNow === "string" ? todayOrNow : localDateKey(todayOrNow);
  const last = user.lastStreakDate || "";
  if (last && last >= today) return user;
  const yesterday = shiftDateKey(today, -1);
  if (last && last === yesterday) {
    if (user.dailyXp === 0) return user;
    return { ...user, dailyXp: 0 };
  }
  // Auto-protect a single missed calendar day if the learner banked a Streak Freeze.
  const twoDaysAgo = shiftDateKey(today, -2);
  const freezes = Math.max(0, user.streakFreezes ?? 0);
  if (last && last === twoDaysAgo && user.streak > 0 && freezes > 0) {
    return {
      ...user,
      dailyXp: 0,
      lastStreakDate: yesterday,
      streakFreezes: freezes - 1,
      freezeUsedDate: yesterday,
    };
  }
  if (user.streak === 0 && user.dailyXp === 0) return user;
  return { ...user, streak: 0, dailyXp: 0 };
}

/** Apply a completed lesson or practice activity to streak, today's XP, and earned freezes. */
export function applyLessonDay(
  user: StreakFields,
  earnedXp: number,
  now = new Date()
): StreakFields {
  const today = localDateKey(now);
  const last = user.lastStreakDate || "";
  const prevFreezes = Math.max(0, Math.min(MAX_STREAK_FREEZES, user.streakFreezes ?? 0));
  const prevEarnedAt = Math.max(0, user.lastFreezeEarnedStreak ?? 0);

  let nextStreak: number;
  let nextDailyXp: number;
  if (last === today) {
    nextStreak = Math.max(user.streak, 1);
    nextDailyXp = user.dailyXp + earnedXp;
  } else {
    const yesterday = shiftDateKey(today, -1);
    nextStreak = last === yesterday ? Math.max(user.streak, 0) + 1 : 1;
    nextDailyXp = earnedXp;
  }

  let nextFreezes = prevFreezes;
  let nextEarnedAt = prevEarnedAt;
  const milestone = Math.floor(nextStreak / STREAK_FREEZE_STEP) * STREAK_FREEZE_STEP;
  if (milestone >= STREAK_FREEZE_STEP && milestone > prevEarnedAt) {
    nextFreezes = Math.min(MAX_STREAK_FREEZES, prevFreezes + 1);
    nextEarnedAt = milestone;
  }

  const out: StreakFields = {
    streak: nextStreak,
    dailyXp: nextDailyXp,
    lastStreakDate: today,
  };
  if (user.streakFreezes !== undefined || nextFreezes > 0) {
    out.streakFreezes = nextFreezes;
  }
  if (user.lastFreezeEarnedStreak !== undefined || nextEarnedAt > 0) {
    out.lastFreezeEarnedStreak = nextEarnedAt;
  }
  if (user.freezeUsedDate !== undefined) {
    out.freezeUsedDate = user.freezeUsedDate;
  }
  return out;
}

/**
 * Pick streak/dailyXp from the newer calendar day.
 * Same day: take the higher counters. Never revive a broken streak via max().
 */
export function mergeStreakFields(
  a: StreakFields,
  b: StreakFields,
  today?: string | Date | null
): StreakFields {
  const da = a.lastStreakDate || "";
  const db = b.lastStreakDate || "";
  let merged: StreakFields;
  if (da && db) {
    if (da > db) {
      merged = { streak: a.streak, dailyXp: a.dailyXp, lastStreakDate: da };
    } else if (db > da) {
      merged = { streak: b.streak, dailyXp: b.dailyXp, lastStreakDate: db };
    } else {
      merged = {
        streak: Math.max(a.streak, b.streak),
        dailyXp: Math.max(a.dailyXp, b.dailyXp),
        lastStreakDate: da,
      };
    }
  } else if (da) {
    merged = { streak: a.streak, dailyXp: a.dailyXp, lastStreakDate: da };
  } else if (db) {
    merged = { streak: b.streak, dailyXp: b.dailyXp, lastStreakDate: db };
  } else {
    merged = {
      streak: Math.max(a.streak, b.streak),
      dailyXp: Math.max(a.dailyXp, b.dailyXp),
      lastStreakDate: null,
    };
  }
  if (today === null) return merged;
  return applyStreakRollover(merged, today ?? new Date());
}
