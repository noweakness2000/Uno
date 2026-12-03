"use client";

import { useMemo, useState } from "react";
import { Award, CheckCircle2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ExerciseRenderer } from "@/components/lesson/exercise-views";
import { FeedbackPanel } from "@/components/wrong-answer-panel";
import { WordCardDrawer } from "@/components/word-card-drawer";
import { getCorrectAnswerDisplay } from "@/lib/correct-answer";
import { exerciseLabel } from "@/lib/exercise-labels";
import { enrichWrongExplanation } from "@/lib/feedback-coach";
import { getWordCard } from "@/lib/mock-data";
import { playCorrectChime, playPerfectFanfare, playWrongTone } from "@/lib/sfx";
import { skillsForExercise, type SkillAttemptSample } from "@/lib/skills";
import { useUserStore } from "@/store/user-store";
import type { Exercise, WordCard } from "@/lib/types";

interface WeakSpotDrillProps {
  title: string;
  exercises: Exercise[];
  onClose: () => void;
}

const DRILL_XP_PER_CORRECT = 4;

export function WeakSpotDrill({ title, exercises, onClose }: WeakSpotDrillProps) {
  const awardActivityXp = useUserStore((s) => s.awardActivityXp);
  const recordSkillAttempts = useUserStore((s) => s.recordSkillAttempts);
  const markWeak = useUserStore((s) => s.markWeak);
  const reinforceWords = useUserStore((s) => s.reinforceWords);
  const clearWeak = useUserStore((s) => s.clearWeak);

  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [earnedXp, setEarnedXp] = useState(0);
  const [samples, setSamples] = useState<SkillAttemptSample[]>([]);
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    skipped: boolean;
    explanation: string;
    correctAnswer: string;
  } | null>(null);
  const [activeCard, setActiveCard] = useState<WordCard | null>(null);
  const [cardOpen, setCardOpen] = useState(false);

  const done = index >= exercises.length;
  const exercise = exercises[index];
  const progress = useMemo(
    () => (exercises.length ? Math.round((index / exercises.length) * 100) : 0),
    [index, exercises.length]
  );

  if (done) {
    const total = correctCount + wrongCount;
    const accuracy = total ? Math.round((correctCount / total) * 100) : 0;
    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-lg flex-col items-center justify-center gap-5 px-4 py-10 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-600">
          {accuracy >= 85 ? (
            <Sparkles className="h-8 w-8" />
          ) : (
            <CheckCircle2 className="h-8 w-8" />
          )}
        </div>
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">Drill complete</h2>
          <p className="mt-1 text-sm text-slate-500">{title}</p>
        </div>
        <div className="grid w-full grid-cols-3 gap-3">
          <div className="rounded-2xl border-2 border-slate-200 bg-white p-3">
            <p className="text-xs font-bold uppercase text-slate-400">Accuracy</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{accuracy}%</p>
          </div>
          <div className="rounded-2xl border-2 border-slate-200 bg-white p-3">
            <p className="text-xs font-bold uppercase text-slate-400">Correct</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-700">
              {correctCount}/{total}
            </p>
          </div>
          <div className="rounded-2xl border-2 border-slate-200 bg-white p-3">
            <p className="text-xs font-bold uppercase text-slate-400">XP</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-600">+{earnedXp}</p>
          </div>
        </div>
        <Button size="lg" className="w-full" onClick={onClose}>
          <Award className="h-4 w-4" />
          Back to review
        </Button>
      </div>
    );
  }

  if (!exercise) return null;

  const openWord = () => {
    const id = exercise.wordCardIds?.[0];
    if (!id) return;
    const card = getWordCard(id);
    if (card) {
      setActiveCard(card);
      setCardOpen(true);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(11rem,calc(env(safe-area-inset-bottom)+9rem))] sm:px-4">
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          aria-label="Exit drill"
          onClick={onClose}
          className="flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>
        <Progress value={progress} className="flex-1" />
        <span className="text-xs font-bold tabular-nums text-slate-400">
          {index + 1}/{exercises.length}
        </span>
      </div>

      <p className="mb-4 rounded-2xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900">
        {title}
      </p>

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
          disabled={Boolean(feedback)}
          onSubmit={(correct, confidence, detail) => {
            if (detail?.skipped) {
              setFeedback({
                correct: false,
                skipped: true,
                explanation: "Skipped for now — no penalty.",
                correctAnswer: "",
              });
              return;
            }
            if (correct) playCorrectChime();
            else playWrongTone();

            const correctAnswer = getCorrectAnswerDisplay(exercise);
            const explanation = correct
              ? exercise.explanation
              : enrichWrongExplanation(exercise, exercise.explanation, correctAnswer);
            const skills = skillsForExercise(exercise);
            const outcome = correct
              ? detail?.nearMiss || detail?.hintUsed
                ? 0.65
                : 1
              : 0;
            const nextSamples =
              skills.length > 0 ? [...samples, { skills, outcome }] : samples;
            setSamples(nextSamples);

            const ids = exercise.wordCardIds ?? [];
            if (correct) {
              setCorrectCount((c) => c + 1);
              setEarnedXp((x) => x + DRILL_XP_PER_CORRECT);
              if (ids.length) {
                reinforceWords(ids, confidence ?? "certain");
                if (confidence !== "unsure" && !detail?.nearMiss) {
                  for (const id of ids) clearWeak(id);
                }
              }
            } else {
              setWrongCount((w) => w + 1);
              if (ids.length) markWeak(ids);
            }

            setFeedback({
              correct,
              skipped: false,
              explanation,
              correctAnswer,
            });
          }}
        />
      </div>

      {feedback && (
        <FeedbackPanel
          correct={feedback.correct}
          skipped={feedback.skipped}
          explanation={feedback.explanation}
          correctAnswer={feedback.correctAnswer}
          hasWordCard={Boolean(exercise.wordCardIds?.length)}
          onOpenWordCard={openWord}
          onContinue={() => {
            const nextIdx = index + 1;
            setFeedback(null);
            if (nextIdx >= exercises.length) {
              if (earnedXp > 0) awardActivityXp(earnedXp);
              if (samples.length) recordSkillAttempts(samples);
              if (wrongCount === 0 && correctCount > 0) playPerfectFanfare();
            }
            setIndex(nextIdx);
          }}
        />
      )}

      <WordCardDrawer card={activeCard} open={cardOpen} onOpenChange={setCardOpen} />
    </div>
  );
}
