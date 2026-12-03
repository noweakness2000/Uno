"use client";

import { create } from "zustand";
import type { PlaybackRate } from "@/lib/audio";
import type { AnswerConfidence, Exercise, SkillKey } from "@/lib/types";
import type { SkillAttemptSample } from "@/lib/skills";

interface LessonSessionState {
  lessonId: string | null;
  startedAt: number;
  index: number;
  correctCount: number;
  nearMissCount: number;
  wrongCount: number;
  hintsUsed: number;
  earnedXp: number;
  weakWordIds: string[];
  reinforcedWordIds: string[];
  unsureWordIds: string[];
  /** Skill samples collected during this run for 5-skill EWMA updates. */
  skillSamples: SkillAttemptSample[];
  showFeedback: boolean;
  lastCorrect: boolean | null;
  lastExplanation: string;
  lastCorrectAnswer: string;
  /** Skipped exercises this session — excluded from the Perfect bonus. */
  skippedCount: number;
  /** The feedback sheet currently up is for a skip, not a verdict. */
  lastSkipped: boolean;
  finished: boolean;
  /**
   * Exercises generated during this session (e.g. a story follow-up),
   * spliced into the lesson at `at` in the combined list. Never persisted.
   */
  injected: { at: number; exercise: Exercise }[];
  /**
   * Listening speed for this lesson session. Chosen once, kept across the
   * lesson's exercises, reset to 1× by startLesson. Never persisted or
   * synced — it's a per-sitting convenience, not progress.
   */
  playbackRate: PlaybackRate;
  setPlaybackRate: (rate: PlaybackRate) => void;
  startLesson: (lessonId: string) => void;
  recordAnswer: (opts: {
    correct: boolean;
    explanation: string;
    xp: number;
    wordCardIds?: string[];
    correctAnswer?: string;
    /** "unsure" = the learner pressed Not sure; defaults to "certain". */
    confidence?: AnswerConfidence;
    /** True when the learner needed a near-miss soft retry before succeeding. */
    nearMiss?: boolean;
    /** True when the learner revealed a hint on this item. */
    hintUsed?: boolean;
    /** Skills practiced by this item. */
    skills?: SkillKey[];
    /** Skipped instead of answering: 0 XP, no SRS, no weak-word penalty. */
    skipped?: boolean;
  }) => void;
  /** Advance past a Teach step — 0 XP, no wrong count, no feedback panel. */
  continueTeach: (totalExercises: number) => void;
  continueAfterFeedback: (totalExercises: number) => void;
  /** Queue a runtime exercise at position `at` of the combined list. */
  injectExercise: (at: number, exercise: Exercise) => void;
  reset: () => void;
}

/** Lesson exercises with this session's injected ones spliced in. */
export function withInjected(
  base: Exercise[],
  injected: { at: number; exercise: Exercise }[]
): Exercise[] {
  if (!injected.length) return base;
  const out = [...base];
  for (const { at, exercise } of [...injected].sort((a, b) => a.at - b.at)) {
    out.splice(Math.min(at, out.length), 0, exercise);
  }
  return out;
}

/** A finished run with no wrong answers and no skips earns the Perfect bonus. */
export function isPerfectLesson(s: {
  finished: boolean;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
}): boolean {
  return (
    s.finished && s.wrongCount === 0 && s.skippedCount === 0 && s.correctCount > 0
  );
}

const initial = {
  lessonId: null as string | null,
  startedAt: 0,
  index: 0,
  correctCount: 0,
  nearMissCount: 0,
  wrongCount: 0,
  hintsUsed: 0,
  earnedXp: 0,
  weakWordIds: [] as string[],
  /** Word cards answered correctly with confidence — SRS "good" at the end. */
  reinforcedWordIds: [] as string[],
  /** Word cards answered correctly but flagged Not sure — softer SRS credit. */
  unsureWordIds: [] as string[],
  skillSamples: [] as SkillAttemptSample[],
  showFeedback: false,
  lastCorrect: null as boolean | null,
  lastExplanation: "",
  lastCorrectAnswer: "",
  skippedCount: 0,
  lastSkipped: false,
  finished: false,
  injected: [] as { at: number; exercise: Exercise }[],
  playbackRate: 1 as PlaybackRate,
};

export const useLessonStore = create<LessonSessionState>((set, get) => ({
  ...initial,
  startLesson: (lessonId) => set({ ...initial, lessonId, startedAt: Date.now() }),
  setPlaybackRate: (rate) => set({ playbackRate: rate }),
  recordAnswer: ({
    correct,
    explanation,
    xp,
    wordCardIds,
    correctAnswer,
    confidence = "certain",
    nearMiss = false,
    hintUsed = false,
    skills = [],
    skipped = false,
  }) => {
    const ids = wordCardIds ?? [];
    const union = (a: string[], b: string[]) => Array.from(new Set([...a, ...b]));
    if (skipped) {
      // A skip is not a verdict: no XP, no correct/wrong count, no SRS move,
      // no weak-word penalty — just neutral feedback and a tally for Perfect.
      set((s) => ({
        showFeedback: true,
        lastCorrect: null,
        lastSkipped: true,
        lastExplanation: explanation,
        lastCorrectAnswer: "",
        skippedCount: s.skippedCount + 1,
      }));
      return;
    }
    const outcome = correct ? (nearMiss || hintUsed ? 0.65 : 1) : 0;
    const nextSamples =
      skills.length > 0 ? [{ skills, outcome }] : [];
    set((s) => ({
      showFeedback: true,
      lastCorrect: correct,
      lastSkipped: false,
      lastExplanation: explanation,
      lastCorrectAnswer: correctAnswer ?? "",
      correctCount: s.correctCount + (correct ? 1 : 0),
      nearMissCount: s.nearMissCount + (correct && nearMiss ? 1 : 0),
      wrongCount: s.wrongCount + (correct ? 0 : 1),
      hintsUsed: s.hintsUsed + (hintUsed ? 1 : 0),
      earnedXp: s.earnedXp + (correct ? xp : Math.max(1, Math.floor(xp / 2))),
      weakWordIds: correct ? s.weakWordIds : union(s.weakWordIds, ids),
      reinforcedWordIds:
        correct && confidence === "certain"
          ? union(s.reinforcedWordIds, ids)
          : s.reinforcedWordIds,
      unsureWordIds:
        correct && confidence === "unsure"
          ? union(s.unsureWordIds, ids)
          : s.unsureWordIds,
      skillSamples: nextSamples.length
        ? [...s.skillSamples, ...nextSamples]
        : s.skillSamples,
    }));
  },
  continueTeach: (totalExercises) => {
    const { index } = get();
    const next = index + 1;
    if (next >= totalExercises) {
      set({ finished: true, index: next, showFeedback: false, lastSkipped: false });
    } else {
      set({
        index: next,
        showFeedback: false,
        lastCorrect: null,
        lastCorrectAnswer: "",
        lastSkipped: false,
      });
    }
  },
  continueAfterFeedback: (totalExercises) => {
    const { index } = get();
    const next = index + 1;
    if (next >= totalExercises) {
      set({ showFeedback: false, finished: true, index: next, lastSkipped: false });
    } else {
      set({
        showFeedback: false,
        index: next,
        lastCorrect: null,
        lastCorrectAnswer: "",
        lastSkipped: false,
      });
    }
  },
  injectExercise: (at, exercise) =>
    set((s) =>
      s.injected.some((i) => i.exercise.id === exercise.id)
        ? {}
        : { injected: [...s.injected, { at, exercise }] }
    ),
  reset: () => set({ ...initial }),
}));

export type { Exercise };
