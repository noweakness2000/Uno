"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Languages, ShieldCheck, X } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { FeedbackPanel } from "@/components/wrong-answer-panel";
import { WordCardDrawer } from "@/components/word-card-drawer";
import { WordTranslatorSheet } from "@/components/translator/word-translator-sheet";
import { PostLessonSummary } from "@/components/lesson/post-lesson-summary";
import { ExerciseRenderer } from "@/components/lesson/exercise-views";
import { TeachView } from "@/components/lesson/teach-view";
import { getLesson, getWordCard } from "@/lib/mock-data";
import { getCorrectAnswerDisplay } from "@/lib/correct-answer";
import { enrichWrongExplanation } from "@/lib/feedback-coach";
import {
  computeGradeBonusXp,
  computeLessonScore,
  isCheckpointLesson,
  lessonKindFor,
  type LessonScoreBreakdown,
} from "@/lib/scoring";
import { skillsForExercise } from "@/lib/skills";
import { useLessonStore, withInjected, isPerfectLesson } from "@/store/lesson-store";
import { useUserStore } from "@/store/user-store";
import { exerciseLabel } from "@/lib/exercise-labels";
import { playCorrectChime, playPerfectFanfare, playWrongTone } from "@/lib/sfx";
import { getDueSrsCardIds } from "@/lib/srs";
import { buildStoryReinforcement } from "@/lib/story-reinforcement";
import type { TeachExercise, WordCard } from "@/lib/types";

export function LessonPlayer({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const lesson = getLesson(lessonId);
  const {
    startedAt,
    index,
    showFeedback,
    lastCorrect,
    lastExplanation,
    lastCorrectAnswer,
    finished,
    correctCount,
    nearMissCount,
    wrongCount,
    hintsUsed,
    skippedCount,
    lastSkipped,
    earnedXp,
    weakWordIds,
    reinforcedWordIds,
    unsureWordIds,
    skillSamples,
    injected,
    startLesson,
    recordAnswer,
    continueTeach,
    continueAfterFeedback,
    injectExercise,
    reset,
  } = useLessonStore();
  const completeLesson = useUserStore((s) => s.completeLesson);
  const recordLessonResult = useUserStore((s) => s.recordLessonResult);
  const recordSkillAttempts = useUserStore((s) => s.recordSkillAttempts);
  const enrollLessonWords = useUserStore((s) => s.enrollLessonWords);
  const markWeak = useUserStore((s) => s.markWeak);
  const reinforceWords = useUserStore((s) => s.reinforceWords);

  const [wordOpen, setWordOpen] = useState(false);
  const [activeCard, setActiveCard] = useState<WordCard | null>(null);
  const [persisted, setPersisted] = useState(false);
  const [translatorOpen, setTranslatorOpen] = useState(false);
  const [reviewCardIds, setReviewCardIds] = useState<string[]>([]);
  const [finalScore, setFinalScore] = useState<LessonScoreBreakdown | null>(null);
  const [finalBonusXp, setFinalBonusXp] = useState(0);
  const [finalDurationMs, setFinalDurationMs] = useState(0);

  const checkpoint = isCheckpointLesson(lesson);

  useEffect(() => {
    setPersisted(false);
    setFinalScore(null);
    setFinalBonusXp(0);
    setFinalDurationMs(0);
    startLesson(lessonId);
    return () => reset();
  }, [lessonId, startLesson, reset]);

  const perfect = isPerfectLesson({
    finished,
    correctCount,
    wrongCount,
    skippedCount,
  });

  useEffect(() => {
    if (finished && !persisted && lesson) {
      const durationMs = startedAt > 0 ? Math.max(1000, Date.now() - startedAt) : 0;
      const breakdown = computeLessonScore({
        correctFirstTry: Math.max(0, correctCount - nearMissCount),
        correctAfterNearMiss: nearMissCount,
        wrongCount,
        skippedCount,
        hintsUsed,
        durationMs,
        isCheckpoint: checkpoint,
      });
      const previous = useUserStore.getState().user.lessonResults?.[lesson.id];
      const bonusXp = computeGradeBonusXp({
        score: breakdown.score,
        tier: breakdown.tier,
        passed: breakdown.passed,
        distinction: breakdown.distinction,
        isCheckpoint: checkpoint,
        isPerfect: perfect,
        previous,
      });
      const totalXp = earnedXp + bonusXp;

      completeLesson(lesson.id, totalXp);
      recordLessonResult(lesson.id, {
        score: breakdown.score,
        tier: breakdown.tier,
        passed: breakdown.passed,
        distinction: breakdown.distinction,
        durationMs,
      });
      if (skillSamples.length) recordSkillAttempts(skillSamples);
      if (perfect || breakdown.distinction) playPerfectFanfare();
      if (weakWordIds.length) markWeak(weakWordIds);
      if (reinforcedWordIds.length) reinforceWords(reinforcedWordIds, "certain");
      if (unsureWordIds.length) reinforceWords(unsureWordIds, "unsure");

      // Auto-enroll cleanly learned words from this lesson into 3-day SRS.
      const lessonWordIds = Array.from(
        new Set(
          lesson.exercises.flatMap((ex) => {
            if (ex.type === "teach") return [ex.wordCardId];
            return ex.wordCardIds ?? [];
          })
        )
      ).filter((id) => !weakWordIds.includes(id));
      if (lessonWordIds.length) enrollLessonWords(lessonWordIds);

      setReviewCardIds(
        getDueSrsCardIds(useUserStore.getState().user.srsCards).slice(0, 2)
      );
      setFinalScore(breakdown);
      setFinalBonusXp(bonusXp);
      setFinalDurationMs(durationMs);
      setPersisted(true);

      // Best-effort normalized attempt log (fails silently in demo/offline mode).
      void fetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonId: lesson.id,
          lessonKind: lessonKindFor(lesson),
          score: breakdown.score,
          tier: breakdown.tier,
          correctCount,
          nearMissCount,
          wrongCount,
          skippedCount,
          hintsUsed,
          durationMs,
          earnedXp: totalXp,
          passed: breakdown.passed,
        }),
      }).catch(() => {});
    }
  }, [
    finished,
    persisted,
    lesson,
    startedAt,
    correctCount,
    nearMissCount,
    wrongCount,
    skippedCount,
    hintsUsed,
    checkpoint,
    earnedXp,
    perfect,
    weakWordIds,
    reinforcedWordIds,
    unsureWordIds,
    skillSamples,
    completeLesson,
    recordLessonResult,
    recordSkillAttempts,
    enrollLessonWords,
    markWeak,
    reinforceWords,
  ]);

  const exercises = useMemo(
    () => withInjected(lesson?.exercises ?? [], injected),
    [lesson, injected]
  );
  const exercise = exercises[index];
  const progress = useMemo(() => {
    if (!exercises.length) return 0;
    return Math.min(100, (index / exercises.length) * 100);
  }, [index, exercises.length]);

  if (!lesson) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <p className="text-lg font-semibold">Lesson not found</p>
        <Button className="mt-4" onClick={() => router.push("/home")}>
          Back home
        </Button>
      </div>
    );
  }

  if (finished) {
    return (
      <PostLessonSummary
        lessonTitle={lesson.title}
        correctCount={correctCount}
        wrongCount={wrongCount}
        earnedXp={earnedXp + finalBonusXp}
        bonusXp={finalBonusXp}
        perfect={perfect}
        weakCount={weakWordIds.length}
        reviewCardIds={reviewCardIds}
        scoreBreakdown={finalScore ?? undefined}
        durationMs={finalDurationMs}
        isCheckpoint={checkpoint}
        onRetry={() => {
          setPersisted(false);
          setFinalScore(null);
          setFinalBonusXp(0);
          setFinalDurationMs(0);
          startLesson(lessonId);
        }}
        onContinue={() => router.push("/home")}
        onReview={() => router.push("/review")}
      />
    );
  }

  if (!exercise) return null;

  const isTeach = exercise.type === "teach";
  const teachCard = isTeach
    ? getWordCard((exercise as TeachExercise).wordCardId)
    : undefined;

  const openWord = () => {
    const id = exercise.wordCardIds?.[0];
    if (!id) return;
    const card = getWordCard(id);
    if (card) {
      setActiveCard(card);
      setWordOpen(true);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(11rem,calc(env(safe-area-inset-bottom)+9rem))] sm:px-4">
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          aria-label="Exit lesson"
          onClick={() => router.push("/home")}
          className="flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>
        <Progress value={progress} className="flex-1" />
        <span className="text-xs font-bold tabular-nums text-slate-400">
          {index + 1}/{exercises.length}
        </span>
        <button
          type="button"
          aria-label="Word Translator"
          title={showFeedback ? "Continue first, then look up words" : "Word Translator"}
          disabled={showFeedback}
          onClick={() => setTranslatorOpen(true)}
          className="flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Languages className="h-5 w-5" />
        </button>
      </div>

      {checkpoint && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900">
          <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-600" />
          <span>
            Unit Checkpoint — aim for <strong>80%</strong> to earn the mastery
            badge (hints off, unlimited retakes, no lockouts).
          </span>
        </div>
      )}

      {isTeach && teachCard ? (
        <div key={exercise.id} className="animate-slide-in">
          <TeachView
            exercise={exercise as TeachExercise}
            card={teachCard}
            onContinue={() => continueTeach(exercises.length)}
          />
        </div>
      ) : (
        <>
          <div key={exercise.id} className="animate-slide-in">
            <div className="mb-6">
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-emerald-600">
                {exerciseLabel(exercise.type)}
              </p>
              <h1 className="text-xl font-bold leading-snug text-slate-900 sm:text-2xl">
                {exercise.prompt}
              </h1>
            </div>

            <ExerciseRenderer
              exercise={exercise}
              disabled={showFeedback}
              hideHints={checkpoint}
              onSubmit={(correct, confidence, detail) => {
                if (detail?.skipped) {
                  recordAnswer({
                    correct: false,
                    skipped: true,
                    explanation:
                      "Skipped for now — no penalty. You can replay listening exercises anytime.",
                    xp: 0,
                  });
                  return;
                }
                if (exercise.type !== "story-listen") {
                  if (correct) playCorrectChime();
                  else playWrongTone();
                }
                if (!correct && exercise.type === "story-listen") {
                  const followUp = buildStoryReinforcement(
                    exercise,
                    detail?.missedLineIndices
                  );
                  if (followUp) injectExercise(index + 1, followUp);
                }
                const correctAnswer = getCorrectAnswerDisplay(exercise);
                const explanation = correct
                  ? exercise.explanation
                  : enrichWrongExplanation(
                      exercise,
                      exercise.explanation,
                      correctAnswer
                    );
                recordAnswer({
                  correct,
                  explanation,
                  xp: exercise.xp,
                  wordCardIds: exercise.wordCardIds,
                  correctAnswer,
                  confidence,
                  nearMiss: detail?.nearMiss,
                  hintUsed: detail?.hintUsed,
                  skills: skillsForExercise(exercise),
                });
              }}
            />
          </div>

          {showFeedback && (lastCorrect !== null || lastSkipped) && (
            <FeedbackPanel
              correct={Boolean(lastCorrect)}
              skipped={lastSkipped}
              explanation={lastExplanation}
              correctAnswer={lastCorrectAnswer}
              hasWordCard={Boolean(exercise.wordCardIds?.length)}
              onOpenWordCard={openWord}
              onContinue={() => continueAfterFeedback(exercises.length)}
            />
          )}
        </>
      )}

      <WordCardDrawer
        card={activeCard}
        open={wordOpen}
        onOpenChange={setWordOpen}
      />
      <WordTranslatorSheet open={translatorOpen} onOpenChange={setTranslatorOpen} />
    </div>
  );
}
