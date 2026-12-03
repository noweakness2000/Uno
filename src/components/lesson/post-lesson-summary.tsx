"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ConfettiBurst } from "@/components/confetti-burst";
import { Flashcard } from "@/components/flashcard";
import {
  Award,
  BookMarked,
  Clock,
  Flame,
  Layers,
  RotateCcw,
  Sparkles,
  Star,
  Target,
} from "lucide-react";
import { dailyGoalPercent, isDailyGoalMet } from "@/lib/daily-goal";
import { effectiveDailyXp, effectiveStreak } from "@/lib/streak";
import {
  formatDuration,
  tierLabel,
  type LessonScoreBreakdown,
} from "@/lib/scoring";
import { getWordCard } from "@/lib/mock-data";
import { useUserStore } from "@/store/user-store";
import { cn } from "@/lib/utils";
import type { WordCard } from "@/lib/types";

interface Props {
  lessonTitle: string;
  correctCount: number;
  wrongCount: number;
  /** Includes any grade / checkpoint bonus. */
  earnedXp: number;
  /** Part of earnedXp that came from grade / checkpoint bonus. */
  bonusXp?: number;
  perfect?: boolean;
  weakCount: number;
  /** Due SRS words to flip through before moving on; empty hides the block. */
  reviewCardIds?: string[];
  scoreBreakdown?: LessonScoreBreakdown;
  durationMs?: number;
  isCheckpoint?: boolean;
  onRetry?: () => void;
  onContinue: () => void;
  onReview: () => void;
}

function QuickReview({ cards }: { cards: WordCard[] }) {
  const srsAgain = useUserStore((s) => s.srsAgain);
  const srsGood = useUserStore((s) => s.srsGood);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = cards[index];
  const done = index >= cards.length;

  const grade = (know: boolean) => {
    if (!card) return;
    if (know) srsGood(card.id);
    else srsAgain(card.id);
    setFlipped(false);
    setIndex((i) => i + 1);
  };

  return (
    <div className="rounded-3xl border-2 border-teal-200 bg-gradient-to-br from-teal-50 to-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-700">
          <Layers className="h-4 w-4" /> Quick review
        </p>
        <span className="text-xs font-semibold tabular-nums text-slate-500">
          {done ? cards.length : index + 1} / {cards.length}
        </span>
      </div>
      {done ? (
        <p className="py-6 text-center text-sm text-slate-600">
          Nice — {cards.length === 1 ? "that word is" : "those words are"} back
          on schedule.
        </p>
      ) : (
        <Flashcard
          card={card}
          mode="es-en"
          flipped={flipped}
          onFlip={setFlipped}
          onGrade={grade}
        />
      )}
    </div>
  );
}

export function PostLessonSummary({
  lessonTitle,
  correctCount,
  wrongCount,
  earnedXp,
  bonusXp = 0,
  perfect = false,
  weakCount,
  reviewCardIds = [],
  scoreBreakdown,
  durationMs = 0,
  isCheckpoint = false,
  onRetry,
  onContinue,
  onReview,
}: Props) {
  const user = useUserStore((s) => s.user);
  const reviewCards = useMemo(
    () =>
      reviewCardIds
        .map((id) => getWordCard(id))
        .filter((c): c is WordCard => Boolean(c)),
    [reviewCardIds]
  );
  const streak = effectiveStreak(user);
  const todayXp = effectiveDailyXp(user);
  const total = correctCount + wrongCount;
  const accuracy =
    scoreBreakdown?.accuracyPct ??
    (total ? Math.round((correctCount / total) * 100) : 0);
  const finalScore = scoreBreakdown?.score ?? accuracy;
  const tier = scoreBreakdown?.tier ?? (perfect ? "gold" : "bronze");
  const passed = scoreBreakdown?.passed ?? true;
  const badgeText = tierLabel(tier, isCheckpoint);
  const goalPct = dailyGoalPercent(user);
  const goalMet = isDailyGoalMet(user);

  const heading = isCheckpoint
    ? scoreBreakdown?.distinction
      ? "Checkpoint mastered!"
      : passed
        ? "Checkpoint passed"
        : "Checkpoint complete"
    : perfect
      ? "Flawless lesson"
      : "Lesson complete";

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 px-4 py-10">
      <ConfettiBurst />
      {(perfect || scoreBreakdown?.distinction) && (
        <ConfettiBurst count={40} seed={23} />
      )}
      <div className="text-center">
        <div className="relative mx-auto mb-4 h-24 w-24 animate-bounce-in">
          <Image
            src="/images/mascot-square.png"
            alt=""
            width={96}
            height={96}
            priority
            className={cn(
              "h-24 w-24 rounded-full object-cover shadow-lg",
              tier === "gold"
                ? "shadow-amber-400/50 ring-4 ring-amber-300"
                : "shadow-emerald-500/30 ring-4 ring-emerald-100"
            )}
          />
          <span
            aria-hidden
            className="absolute -right-1 -bottom-1 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-lg shadow-md ring-2 ring-white"
          >
            {isCheckpoint && passed ? "🏆" : "🎉"}
          </span>
        </div>

        <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider shadow-sm",
              tier === "gold"
                ? "bg-gradient-to-r from-amber-400 to-yellow-300 text-amber-950 ring-2 ring-white"
                : tier === "silver"
                  ? "bg-sky-100 text-sky-900"
                  : tier === "bronze"
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-slate-100 text-slate-700"
            )}
          >
            {tier === "gold" ? (
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Award className="h-3.5 w-3.5" aria-hidden />
            )}
            {badgeText} · {finalScore}/100
          </span>
          {durationMs > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600 tabular-nums">
              <Clock className="h-3.5 w-3.5" aria-hidden />
              {formatDuration(durationMs)}
            </span>
          )}
        </div>

        <h1 className="text-3xl font-extrabold text-slate-900 animate-slide-up">
          {heading}
        </h1>
        <p className="mt-2 text-slate-500">{lessonTitle}</p>
        {!passed && (
          <p className="mx-auto mt-2 max-w-sm text-xs font-medium text-indigo-700">
            {isCheckpoint
              ? "Score 80%+ anytime to earn the Unit Mastery badge — nothing is locked."
              : "Score 70%+ to earn Bronze or higher — feel free to review weak words or keep moving."}
          </p>
        )}
      </div>

      <div className="rounded-3xl border-2 border-orange-200 bg-gradient-to-br from-orange-50 to-white p-4 text-center shadow-sm">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500 text-white">
          <Flame className="h-6 w-6" />
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
          Streak
        </p>
        <p className="text-3xl font-extrabold text-slate-900">
          {streak} day{streak === 1 ? "" : "s"}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          {goalMet
            ? "Daily goal met — nice work keeping the flame lit."
            : `Today ${todayXp}/${user.dailyGoal} XP — your streak is already safe for today. The goal is just a target.`}
        </p>
        <div className="mx-auto mt-3 max-w-xs">
          <Progress value={goalPct} fillIn />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-500">
              <Star className="h-4 w-4 text-amber-500" /> XP earned
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-extrabold text-slate-900">+{earnedXp}</p>
            {bonusXp > 0 && (
              <p className="mt-0.5 text-xs font-bold text-amber-600">
                includes +{bonusXp}{" "}
                {isCheckpoint ? "checkpoint bonus" : "grade bonus"}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-500">
              <Award className="h-4 w-4 text-indigo-500" /> Grade
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-extrabold tabular-nums text-slate-900">
              {finalScore}%
            </p>
            <p className="mt-0.5 text-xs font-semibold text-slate-500">
              {accuracy}% accuracy
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-500">
              <Target className="h-4 w-4 text-emerald-500" /> Correct
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-extrabold text-slate-900">
              {correctCount}/{total}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-500">
              <BookMarked className="h-4 w-4 text-rose-500" /> To review
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-extrabold text-slate-900">{weakCount}</p>
          </CardContent>
        </Card>
      </div>

      <p className="text-center text-sm text-slate-500">
        XP, streak, and grades are motivational only — no hearts or lockouts.
      </p>

      {reviewCards.length > 0 && <QuickReview cards={reviewCards} />}

      <div className="flex flex-col gap-2">
        {!passed && onRetry && (
          <Button variant="secondary" size="lg" onClick={onRetry}>
            <RotateCcw className="h-4 w-4" />
            Retake {isCheckpoint ? "checkpoint" : "lesson"}
          </Button>
        )}
        {weakCount > 0 && (
          <Button variant="outline" size="lg" onClick={onReview}>
            Review weak items
          </Button>
        )}
        <Button size="lg" onClick={onContinue}>
          Continue path
        </Button>
      </div>
    </div>
  );
}
