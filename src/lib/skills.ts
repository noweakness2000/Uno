import type {
  Exercise,
  OptionalSkillKey,
  SkillKey,
  SkillMetric,
  SkillScores,
  SrsCards,
  WordCard,
} from "@/lib/types";

export const ACTIVE_SKILL_KEYS: readonly SkillKey[] = [
  "vocabulary",
  "grammar",
  "listening",
  "reading",
  "writing",
];

export const SKILL_META: Record<
  SkillKey,
  { label: string; shortLabel: string; description: string }
> = {
  vocabulary: {
    label: "Vocabulary",
    shortLabel: "Vocab",
    description: "Word meanings, everyday phrases, and card recall.",
  },
  grammar: {
    label: "Grammar",
    shortLabel: "Grammar",
    description: "Conjugations, gender/number agreement, and sentence patterns.",
  },
  listening: {
    label: "Listening",
    shortLabel: "Listen",
    description: "Understanding spoken Latin American Spanish and dictation.",
  },
  reading: {
    label: "Reading",
    shortLabel: "Read",
    description: "Story comprehension, dialogues, and situational replies.",
  },
  writing: {
    label: "Writing",
    shortLabel: "Write",
    description: "Building Spanish sentences, translations, and spelling.",
  },
};

/** Infer which of the 5 active skills an exercise trains when `skillTags` is omitted. */
export function skillsForExercise(exercise: Exercise): SkillKey[] {
  if (exercise.skillTags && exercise.skillTags.length > 0) {
    return Array.from(new Set(exercise.skillTags));
  }
  switch (exercise.type) {
    case "teach":
      return [];
    case "match-pairs":
      return ["vocabulary"];
    case "select":
      return ["vocabulary", "grammar"];
    case "situational-choose":
      return ["reading", "vocabulary"];
    case "listening-choose":
      return ["listening", "vocabulary"];
    case "story-listen":
      return ["listening", "reading"];
    case "dictation":
      return ["listening", "writing"];
    case "dialogue":
      return ["reading", "vocabulary"];
    case "tap-chips":
      return ["writing", "grammar"];
    case "translate":
      return exercise.direction === "es-en"
        ? ["reading", "vocabulary"]
        : ["writing", "grammar"];
    case "fill-blank":
      return ["grammar", "writing"];
    case "cloze":
      return ["reading", "grammar"];
    case "conjugate":
      return ["grammar", "writing"];
    case "spot-error":
      return ["grammar", "reading"];
    default:
      return ["vocabulary"];
  }
}

export interface SkillAttemptSample {
  skills: SkillKey[];
  /** 1.0 = first-try correct, 0.65 = near-miss or hint-assisted correct, 0 = wrong */
  outcome: number;
}

/**
 * Update 5-skill EWMA scores from a batch of exercise attempts.
 * Recent attempts carry more weight (alpha tapers gently as attempts grow).
 */
export function applySkillAttempts(
  prev: SkillScores | undefined,
  samples: SkillAttemptSample[],
  now: Date = new Date()
): SkillScores {
  const next: SkillScores = { ...(prev ?? {}) };
  const nowIso = now.toISOString();

  for (const sample of samples) {
    const pct = Math.max(0, Math.min(100, Math.round(sample.outcome * 100)));
    for (const skill of sample.skills) {
      const existing = next[skill];
      if (!existing || existing.attempts === 0) {
        next[skill] = {
          score: pct,
          attempts: 1,
          updatedAt: nowIso,
        };
      } else {
        // Faster adaptation early (alpha up to 0.35), steady smoothing (0.18) once established.
        const alpha = Math.max(0.18, Math.min(0.35, 2 / (existing.attempts + 4)));
        const score = Math.max(
          0,
          Math.min(100, Math.round(existing.score * (1 - alpha) + pct * alpha))
        );
        next[skill] = {
          score,
          attempts: existing.attempts + 1,
          updatedAt: nowIso,
        };
      }
    }
  }
  return next;
}

/**
 * Effective displayed skill score with gentle inactivity decay after 14 days
 * (-1 point per 3 idle days, floored at 50% of stored score so progress never vanishes).
 */
export function effectiveSkillScore(
  metric: SkillMetric | undefined,
  now: Date = new Date()
): number | null {
  if (!metric || metric.attempts === 0) return null;
  const updatedMs = Date.parse(metric.updatedAt);
  if (!Number.isFinite(updatedMs)) return metric.score;
  const idleDays = Math.max(0, (now.getTime() - updatedMs) / (24 * 60 * 60 * 1000));
  if (idleDays <= 14) return metric.score;
  const decay = Math.floor((idleDays - 14) / 3);
  const floor = Math.round(metric.score * 0.5);
  return Math.max(floor, metric.score - decay);
}

export function skillBandLabel(score: number | null): string {
  if (score === null) return "Not practiced yet";
  if (score >= 90) return "Mastered";
  if (score >= 75) return "Strong";
  if (score >= 50) return "Solid";
  if (score >= 25) return "Developing";
  return "Exploring";
}

/** Pick the weakest practiced active skill (or null if none practiced yet). */
export function findWeakestSkill(
  scores: SkillScores | undefined,
  now: Date = new Date()
): SkillKey | null {
  let weakest: SkillKey | null = null;
  let lowest = Infinity;
  for (const key of ACTIVE_SKILL_KEYS) {
    const val = effectiveSkillScore(scores?.[key], now);
    if (val === null) continue;
    if (val < lowest) {
      lowest = val;
      weakest = key;
    }
  }
  return weakest;
}

/** Merge two SkillScores maps by taking the more recently updated metric (tie: higher attempts). */
export function mergeSkillScores(
  a: SkillScores | undefined,
  b: SkillScores | undefined
): SkillScores {
  const out: SkillScores = { ...(a ?? {}) };
  for (const [rawKey, incoming] of Object.entries(b ?? {})) {
    const key = rawKey as OptionalSkillKey;
    if (!incoming) continue;
    const existing = out[key];
    if (!existing) {
      out[key] = incoming;
      continue;
    }
    const aMs = Date.parse(existing.updatedAt) || 0;
    const bMs = Date.parse(incoming.updatedAt) || 0;
    if (bMs > aMs || (bMs === aMs && incoming.attempts > existing.attempts)) {
      out[key] = incoming;
    }
  }
  return out;
}

/**
 * Per-word strength (0–100%) derived from SRS schedule + mastery archive + weak flag.
 * Returns null when the word has never been tracked.
 */
export function wordStrengthPercent(opts: {
  wordId: string;
  srsCards: SrsCards | undefined;
  weakWordIds: string[];
  archivedWordIds: string[];
  now?: Date;
}): number | null {
  const now = opts.now ?? new Date();
  if (opts.archivedWordIds.includes(opts.wordId)) return 100;
  const card = opts.srsCards?.[opts.wordId];
  const isWeak = opts.weakWordIds.includes(opts.wordId);
  if (!card) return isWeak ? 20 : null;

  // Base from reps & interval (0..100)
  const repBase = Math.min(70, card.reps * 18);
  const intervalBase = Math.min(30, Math.round(Math.log2(card.intervalDays + 1) * 7));
  let strength = Math.max(15, Math.min(100, repBase + intervalBase));

  const dueMs = Date.parse(card.dueAt);
  if (Number.isFinite(dueMs) && dueMs < now.getTime()) {
    const overdueDays = (now.getTime() - dueMs) / (24 * 60 * 60 * 1000);
    const overduePenalty = Math.min(35, Math.round(overdueDays * 4));
    strength = Math.max(15, strength - overduePenalty);
  }
  if (isWeak) strength = Math.min(strength, 45);
  return strength;
}

/** Sort word cards by lowest strength first (for smart review queues). */
export function sortWordsByStrength(
  cards: WordCard[],
  opts: {
    srsCards: SrsCards | undefined;
    weakWordIds: string[];
    archivedWordIds: string[];
    now?: Date;
  }
): { card: WordCard; strength: number }[] {
  return cards
    .map((card) => ({
      card,
      strength:
        wordStrengthPercent({
          wordId: card.id,
          srsCards: opts.srsCards,
          weakWordIds: opts.weakWordIds,
          archivedWordIds: opts.archivedWordIds,
          now: opts.now,
        }) ?? 30,
    }))
    .sort((a, b) => a.strength - b.strength);
}
