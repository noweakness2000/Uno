import type {
  Lesson,
  LessonGradeTier,
  LessonKind,
  LessonResult,
  LessonResults,
  SkillKey,
  SkillScores,
  Unit,
} from "@/lib/types";

export const NORMAL_PASS_THRESHOLD = 70;
export const CHECKPOINT_PASS_THRESHOLD = 80;
export const CHECKPOINT_DISTINCTION_THRESHOLD = 95;

export const CHECKPOINT_PASS_BONUS_XP = 25;
export const CHECKPOINT_DISTINCTION_BONUS_XP = 10;
export const CHECKPOINT_IMPROVE_BONUS_XP = 10;
export const NORMAL_GOLD_BONUS_XP = 5;
export const NORMAL_SILVER_BONUS_XP = 3;

const ACTIVE_SKILLS: readonly SkillKey[] = [
  "vocabulary",
  "grammar",
  "listening",
  "reading",
  "writing",
];

const TIER_RANK: Record<LessonGradeTier, number> = {
  practice: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
};

/** Lesson 12 of every unit (`uN-l12`) is its formal Unit Checkpoint unless overridden. */
export function isCheckpointLessonId(lessonId: string): boolean {
  return /^u\d+-l12$/i.test(lessonId);
}

export function lessonKindFor(lesson: Pick<Lesson, "id" | "kind" | "title">): LessonKind {
  if (lesson.kind) return lesson.kind;
  if (isCheckpointLessonId(lesson.id)) return "checkpoint";
  if (/^story:/i.test(lesson.title)) return "story";
  return "lesson";
}

export function isCheckpointLesson(
  lesson: Pick<Lesson, "id" | "kind" | "title"> | undefined | null
): boolean {
  if (!lesson) return false;
  return lessonKindFor(lesson) === "checkpoint";
}

export interface LessonScoreInput {
  /** Answered right without needing a near-miss soft retry. */
  correctFirstTry: number;
  /** Answered right on the near-miss soft retry. */
  correctAfterNearMiss: number;
  wrongCount: number;
  skippedCount: number;
  hintsUsed: number;
  durationMs: number;
  isCheckpoint: boolean;
}

export interface LessonScoreBreakdown {
  /** Final 0–100 score. */
  score: number;
  /** Raw accuracy 0–100 (excluding skips/hints/pace). */
  accuracyPct: number;
  tier: LessonGradeTier;
  passed: boolean;
  distinction: boolean;
  hintPenalty: number;
  paceBonus: number;
  totalGraded: number;
}

/**
 * Compute Broto's no-lockout lesson/checkpoint grade (0–100).
 *
 * - First-try correct = 1.0 credit; near-miss retry correct = 0.5 credit.
 * - Skips never mark weak words or lock lessons, but scale the score ceiling
 *   proportionally so skipping most of a lesson can't yield 100%.
 * - Hints apply a gentle -3 pt adjustment (capped at -15).
 * - Pace bonus adds +0..+3 when accuracy >= 85% and avg <= 15s/item (never penalizes).
 */
export function computeLessonScore(input: LessonScoreInput): LessonScoreBreakdown {
  const firstTry = Math.max(0, Math.trunc(input.correctFirstTry));
  const nearMiss = Math.max(0, Math.trunc(input.correctAfterNearMiss));
  const wrong = Math.max(0, Math.trunc(input.wrongCount));
  const skipped = Math.max(0, Math.trunc(input.skippedCount));
  const hints = Math.max(0, Math.trunc(input.hintsUsed));
  const durationMs = Math.max(0, Math.trunc(input.durationMs));

  const totalGraded = firstTry + nearMiss + wrong;
  if (totalGraded === 0) {
    return {
      score: 0,
      accuracyPct: 0,
      tier: "practice",
      passed: false,
      distinction: false,
      hintPenalty: 0,
      paceBonus: 0,
      totalGraded: 0,
    };
  }

  const rawAccuracy = (firstTry + nearMiss * 0.5) / totalGraded;
  const accuracyPct = Math.round(((firstTry + nearMiss) / totalGraded) * 100);
  const skipFactor = totalGraded / (totalGraded + skipped);
  const baseScore = Math.round(rawAccuracy * skipFactor * 100);

  const hintPenalty = input.isCheckpoint ? 0 : Math.min(15, hints * 3);

  let paceBonus = 0;
  if (rawAccuracy >= 0.85 && durationMs > 0) {
    const avgMs = durationMs / totalGraded;
    if (avgMs <= 8_000) paceBonus = 3;
    else if (avgMs <= 12_000) paceBonus = 2;
    else if (avgMs <= 15_000) paceBonus = 1;
  }

  const score = Math.max(0, Math.min(100, baseScore - hintPenalty + paceBonus));
  const passThreshold = input.isCheckpoint
    ? CHECKPOINT_PASS_THRESHOLD
    : NORMAL_PASS_THRESHOLD;
  const passed = score >= passThreshold;
  const distinction = input.isCheckpoint && score >= CHECKPOINT_DISTINCTION_THRESHOLD;

  let tier: LessonGradeTier;
  if (
    score >= 95 &&
    ((input.isCheckpoint && skipped === 0) || (wrong === 0 && skipped === 0))
  ) {
    tier = "gold";
  } else if (score >= 85) {
    tier = "silver";
  } else if (passed) {
    tier = "bronze";
  } else {
    tier = "practice";
  }

  return {
    score,
    accuracyPct,
    tier,
    passed,
    distinction,
    hintPenalty,
    paceBonus,
    totalGraded,
  };
}

/** Grade-scaled XP bonus (motivational only; never reduces earned exercise XP). */
export function computeGradeBonusXp(opts: {
  score: number;
  tier: LessonGradeTier;
  passed: boolean;
  distinction: boolean;
  isCheckpoint: boolean;
  isPerfect: boolean;
  previous?: LessonResult;
}): number {
  if (opts.isCheckpoint) {
    if (!opts.passed) return 0;
    const prevPassed = Boolean(opts.previous?.passed);
    const prevBest = opts.previous?.bestScore ?? 0;
    const prevDistinction = Boolean(opts.previous?.distinction);
    if (!prevPassed) {
      return (
        CHECKPOINT_PASS_BONUS_XP +
        (opts.distinction ? CHECKPOINT_DISTINCTION_BONUS_XP : 0)
      );
    }
    let bonus = 0;
    if (opts.score > prevBest) bonus += CHECKPOINT_IMPROVE_BONUS_XP;
    if (opts.distinction && !prevDistinction) {
      bonus += CHECKPOINT_DISTINCTION_BONUS_XP;
    }
    return bonus;
  }

  if (opts.isPerfect || opts.tier === "gold") return NORMAL_GOLD_BONUS_XP;
  if (opts.tier === "silver") return NORMAL_SILVER_BONUS_XP;
  return 0;
}

export function betterTier(a: LessonGradeTier, b: LessonGradeTier): LessonGradeTier {
  return TIER_RANK[a] >= TIER_RANK[b] ? a : b;
}

export function upsertLessonResult(
  prev: LessonResult | undefined,
  run: {
    score: number;
    tier: LessonGradeTier;
    passed: boolean;
    distinction: boolean;
    durationMs?: number;
    completedAt?: string;
  }
): LessonResult {
  const nowIso = run.completedAt ?? new Date().toISOString();
  const dur = run.durationMs && run.durationMs > 0 ? Math.trunc(run.durationMs) : undefined;
  if (!prev) {
    return {
      bestScore: run.score,
      lastScore: run.score,
      bestTier: run.tier,
      attempts: 1,
      passed: run.passed,
      distinction: run.distinction || undefined,
      bestDurationMs: dur,
      lastCompletedAt: nowIso,
    };
  }
  const bestDurationMs =
    prev.bestDurationMs && dur
      ? Math.min(prev.bestDurationMs, dur)
      : (prev.bestDurationMs ?? dur);
  return {
    bestScore: Math.max(prev.bestScore, run.score),
    lastScore: run.score,
    bestTier: betterTier(prev.bestTier, run.tier),
    attempts: prev.attempts + 1,
    passed: prev.passed || run.passed,
    distinction: prev.distinction || run.distinction || undefined,
    bestDurationMs,
    lastCompletedAt: nowIso,
  };
}

/** Merge local + server lessonResults without losing best scores or newer runs. */
export function mergeLessonResults(
  a: LessonResults | undefined,
  b: LessonResults | undefined
): LessonResults {
  const out: LessonResults = { ...(a ?? {}) };
  for (const [lessonId, incoming] of Object.entries(b ?? {})) {
    const existing = out[lessonId];
    if (!existing) {
      out[lessonId] = incoming;
      continue;
    }
    const aTime = Date.parse(existing.lastCompletedAt) || 0;
    const bTime = Date.parse(incoming.lastCompletedAt) || 0;
    const latest = bTime >= aTime ? incoming : existing;
    const bestDurationMs =
      existing.bestDurationMs && incoming.bestDurationMs
        ? Math.min(existing.bestDurationMs, incoming.bestDurationMs)
        : (existing.bestDurationMs ?? incoming.bestDurationMs);
    out[lessonId] = {
      bestScore: Math.max(existing.bestScore, incoming.bestScore),
      lastScore: latest.lastScore,
      bestTier: betterTier(existing.bestTier, incoming.bestTier),
      attempts: Math.max(existing.attempts, incoming.attempts),
      passed: existing.passed || incoming.passed,
      distinction: existing.distinction || incoming.distinction || undefined,
      bestDurationMs,
      lastCompletedAt: latest.lastCompletedAt,
    };
  }
  return out;
}

/** Keep max XP per local calendar day and trim to the most recent 90 days. */
export function mergeDailyXpHistory(
  a: Record<string, number> | undefined,
  b: Record<string, number> | undefined,
  maxDays = 90
): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const src of [a, b]) {
    for (const [day, xp] of Object.entries(src ?? {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      if (!Number.isFinite(xp) || xp < 0) continue;
      merged[day] = Math.max(merged[day] ?? 0, Math.trunc(xp));
    }
  }
  const keys = Object.keys(merged).sort();
  if (keys.length <= maxDays) return merged;
  const trimmed: Record<string, number> = {};
  for (const key of keys.slice(keys.length - maxDays)) {
    trimmed[key] = merged[key];
  }
  return trimmed;
}

export type EstimatedCefr = "Pre-A1" | "A1" | "A2" | "B1";

export interface CefrEstimate {
  level: EstimatedCefr;
  nextLevel: EstimatedCefr | null;
  /** 0–100 progress toward the next CEFR milestone. */
  progressToNext: number;
  checkpointsPassed: number;
  totalCheckpoints: number;
  averageScore: number | null;
  skillAverage: number | null;
}

function unitCheckpointPassed(
  unit: Unit,
  lessonResults: LessonResults,
  completedLessonIds: string[]
): boolean {
  const cpId = unit.lessonIds[unit.lessonIds.length - 1];
  if (!cpId) return false;
  const res = lessonResults[cpId];
  if (res) return res.passed;
  // Backward compatibility: existing learners who completed a full unit before
  // grades existed count as having cleared that unit's lessons.
  return (
    unit.lessonIds.length > 0 &&
    unit.lessonIds.every((id) => completedLessonIds.includes(id))
  );
}

/**
 * Estimate course CEFR readiness from Unit Checkpoint mastery + active skill averages.
 *
 * - A1: Beginner units (1–3) cleared + core skills >= 65 (if tracked)
 * - A2: Core intermediate units (4–8) cleared + core skills >= 70 (if tracked)
 * - B1: Upper intermediate units (9–16) cleared + core skills >= 75 (if tracked)
 */
export function estimateCefrLevel(opts: {
  units: Unit[];
  lessonResults: LessonResults | undefined;
  completedLessonIds: string[];
  skillScores: SkillScores | undefined;
}): CefrEstimate {
  const results = opts.lessonResults ?? {};
  const completed = opts.completedLessonIds ?? [];

  const a1Units = opts.units.filter((u) => u.number <= 3);
  const a2Units = opts.units.filter((u) => u.number >= 4 && u.number <= 8);
  const b1Units = opts.units.filter((u) => u.number >= 9);

  const countPassed = (group: Unit[]) =>
    group.filter((u) => unitCheckpointPassed(u, results, completed)).length;

  const a1Passed = countPassed(a1Units);
  const a2Passed = countPassed(a2Units);
  const b1Passed = countPassed(b1Units);
  const checkpointsPassed = a1Passed + a2Passed + b1Passed;
  const totalCheckpoints = opts.units.length;

  const skillValues = ACTIVE_SKILLS.map((k) => opts.skillScores?.[k]?.score).filter(
    (s): s is number => typeof s === "number" && Number.isFinite(s)
  );
  const skillAverage = skillValues.length
    ? Math.round(skillValues.reduce((acc, v) => acc + v, 0) / skillValues.length)
    : null;

  const scoreValues = Object.values(results).map((r) => r.bestScore);
  const averageScore = scoreValues.length
    ? Math.round(scoreValues.reduce((acc, v) => acc + v, 0) / scoreValues.length)
    : null;

  const skillOk = (min: number) => skillAverage === null || skillAverage >= min;

  const a1Met = a1Units.length > 0 && a1Passed >= a1Units.length && skillOk(65);
  const a2Met = a1Met && a2Units.length > 0 && a2Passed >= a2Units.length && skillOk(70);
  const b1Met =
    a2Met &&
    b1Units.length > 0 &&
    b1Passed >= Math.min(b1Units.length, Math.max(3, b1Units.length - 1)) &&
    skillOk(75);

  if (b1Met) {
    return {
      level: "B1",
      nextLevel: null,
      progressToNext: 100,
      checkpointsPassed,
      totalCheckpoints,
      averageScore,
      skillAverage,
    };
  }

  if (a2Met) {
    const target = Math.max(1, b1Units.length);
    return {
      level: "A2",
      nextLevel: "B1",
      progressToNext: Math.min(99, Math.round((b1Passed / target) * 100)),
      checkpointsPassed,
      totalCheckpoints,
      averageScore,
      skillAverage,
    };
  }

  if (a1Met) {
    const target = Math.max(1, a2Units.length);
    return {
      level: "A1",
      nextLevel: "A2",
      progressToNext: Math.min(99, Math.round((a2Passed / target) * 100)),
      checkpointsPassed,
      totalCheckpoints,
      averageScore,
      skillAverage,
    };
  }

  const target = Math.max(1, a1Units.length);
  return {
    level: "Pre-A1",
    nextLevel: "A1",
    progressToNext: Math.min(99, Math.round((a1Passed / target) * 100)),
    checkpointsPassed,
    totalCheckpoints,
    averageScore,
    skillAverage,
  };
}

export function tierLabel(tier: LessonGradeTier, isCheckpoint = false): string {
  if (isCheckpoint) {
    if (tier === "gold") return "Distinction";
    if (tier === "silver" || tier === "bronze") return "Passed";
    return "Keep practicing";
  }
  if (tier === "gold") return "Gold";
  if (tier === "silver") return "Silver";
  if (tier === "bronze") return "Bronze";
  return "Needs practice";
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}
