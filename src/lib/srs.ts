/**
 * Lightweight SM-2-ish SRS for Word Cards.
 * Motivational only — never locks lessons.
 */

export interface SrsCardState {
  /** Days until next review after last grade. */
  intervalDays: number;
  /** Ease factor (SM-2 style); default 2.5. */
  ease: number;
  /** ISO timestamp when the card becomes due. */
  dueAt: string;
  /** Successful Good grades in a row (resets on Again). */
  reps: number;
  /** ISO timestamp of the last grade / lesson miss; used to merge copies. */
  lastReviewedAt?: string;
}

export type SrsCards = Record<string, SrsCardState>;

export const DEFAULT_EASE = 2.5;
const MIN_EASE = 1.3;

/** New / weak cards are due immediately. */
export function defaultSrsCard(now: Date = new Date()): SrsCardState {
  return {
    intervalDays: 0,
    ease: DEFAULT_EASE,
    dueAt: now.toISOString(),
    reps: 0,
    lastReviewedAt: now.toISOString(),
  };
}

function addDays(isoOrDate: Date, days: number): string {
  const d = new Date(isoOrDate.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

/** Interval ladder: 1 → 3 → 7 → 14 → 30 → grow by ease. */
export function nextGoodInterval(prevInterval: number, reps: number): number {
  if (reps <= 0 || prevInterval < 1) return 1;
  if (prevInterval < 3) return 3;
  if (prevInterval < 7) return 7;
  if (prevInterval < 14) return 14;
  if (prevInterval < 30) return 30;
  return Math.max(30, Math.round(prevInterval * 1.8));
}

/** Thumbs down / Again → short interval (≤1 day), requeue soon. */
export function gradeAgain(
  prev: SrsCardState | undefined,
  now: Date = new Date()
): SrsCardState {
  const ease = Math.max(MIN_EASE, (prev?.ease ?? DEFAULT_EASE) - 0.2);
  return {
    intervalDays: 0,
    ease,
    dueAt: now.toISOString(),
    reps: 0,
    lastReviewedAt: now.toISOString(),
  };
}

/** Thumbs up / Good → grow interval, light ease bump. */
export function gradeGood(
  prev: SrsCardState | undefined,
  now: Date = new Date()
): SrsCardState {
  const ease = Math.min(3.0, (prev?.ease ?? DEFAULT_EASE) + 0.05);
  const reps = (prev?.reps ?? 0) + 1;
  const intervalDays = nextGoodInterval(prev?.intervalDays ?? 0, reps - 1);
  return {
    intervalDays,
    ease,
    dueAt: addDays(now, intervalDays),
    reps,
    lastReviewedAt: now.toISOString(),
  };
}

/**
 * Correct in a lesson but flagged "Not sure" → the interval still steps up
 * the ladder, but no ease bump and reps stay put, so a run of shaky wins
 * doesn't accelerate the card the way confident ones do.
 */
export function gradeGoodUnsure(
  prev: SrsCardState | undefined,
  now: Date = new Date()
): SrsCardState {
  const ease = prev?.ease ?? DEFAULT_EASE;
  const reps = prev?.reps ?? 0;
  const intervalDays = nextGoodInterval(prev?.intervalDays ?? 0, reps);
  return {
    intervalDays,
    ease,
    dueAt: addDays(now, intervalDays),
    reps,
    lastReviewedAt: now.toISOString(),
  };
}

/**
 * Auto-enroll a cleanly learned word card from a completed lesson.
 * Leaves existing SRS cards untouched; new cards start 3 days out so lessons
 * don't flood today's flashcard queue immediately.
 */
export function enrollLearnedCard(
  prev: SrsCardState | undefined,
  now: Date = new Date()
): SrsCardState {
  if (prev) return prev;
  return {
    intervalDays: 3,
    ease: DEFAULT_EASE,
    dueAt: addDays(now, 3),
    reps: 1,
    lastReviewedAt: now.toISOString(),
  };
}

/** Lesson miss → ensure card is due today (do not wipe progress). */
export function ensureDueSoon(
  prev: SrsCardState | undefined,
  now: Date = new Date()
): SrsCardState {
  if (!prev) return defaultSrsCard(now);
  const due = new Date(prev.dueAt);
  // Already due: still stamp the review so this miss wins over a stale copy.
  if (due.getTime() <= now.getTime()) {
    return { ...prev, lastReviewedAt: now.toISOString() };
  }
  // Pull forward to now so it shows in today's queue
  return {
    ...prev,
    dueAt: now.toISOString(),
    intervalDays: Math.min(prev.intervalDays, 1),
    lastReviewedAt: now.toISOString(),
  };
}

export function isDue(card: SrsCardState, now: Date = new Date()): boolean {
  return new Date(card.dueAt).getTime() <= now.getTime();
}

export function countDue(
  srsCards: SrsCards | undefined,
  now: Date = new Date()
): number {
  if (!srsCards) return 0;
  let n = 0;
  for (const id of Object.keys(srsCards)) {
    if (isDue(srsCards[id], now)) n += 1;
  }
  return n;
}

/** Parse a card's `lastReviewedAt`; null when missing or unparseable. */
function reviewedMs(card: SrsCardState): number | null {
  if (!card.lastReviewedAt) return null;
  const ms = new Date(card.lastReviewedAt).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Merge server + local SRS maps. The most recently reviewed copy wins
 * (`lastReviewedAt`), so an "Again" grade (reps → 0) or a lesson miss is not
 * lost to a stale server copy with higher reps. Cards without a timestamp
 * (legacy data) fall back to the old heuristic: higher reps, else later
 * dueAt, else higher interval.
 */
export function mergeSrsCards(
  a: SrsCards | undefined,
  b: SrsCards | undefined
): SrsCards {
  const out: SrsCards = { ...(a ?? {}) };
  for (const [id, card] of Object.entries(b ?? {})) {
    const existing = out[id];
    if (!existing) {
      out[id] = card;
      continue;
    }
    const aTime = reviewedMs(existing);
    const bTime = reviewedMs(card);
    if (aTime !== null && bTime !== null) {
      if (bTime > aTime) {
        out[id] = card;
      } else if (bTime === aTime) {
        const aDue = new Date(existing.dueAt).getTime();
        const bDue = new Date(card.dueAt).getTime();
        if (
          card.reps > existing.reps ||
          (card.reps === existing.reps &&
            (bDue > aDue || card.intervalDays > existing.intervalDays))
        ) {
          out[id] = card;
        }
      }
      continue;
    }
    // Fresh client review vs legacy card without a timestamp → take the review.
    if (bTime !== null) {
      out[id] = card;
      continue;
    }
    // Only the existing copy has a timestamp → it is the newer one.
    if (aTime !== null) continue;
    // Both legacy: old heuristic.
    if (card.reps > existing.reps) {
      out[id] = card;
    } else if (card.reps === existing.reps) {
      const aDue = new Date(existing.dueAt).getTime();
      const bDue = new Date(card.dueAt).getTime();
      if (bDue > aDue || card.intervalDays > existing.intervalDays) {
        out[id] = card;
      }
    }
  }
  return out;
}

export function getDueSrsCardIds(
  srsCards: SrsCards | undefined,
  now: Date = new Date()
): string[] {
  if (!srsCards) return [];
  return Object.entries(srsCards)
    .filter(([, c]) => isDue(c, now))
    .sort(
      (a, b) =>
        new Date(a[1].dueAt).getTime() - new Date(b[1].dueAt).getTime()
    )
    .map(([id]) => id);
}
