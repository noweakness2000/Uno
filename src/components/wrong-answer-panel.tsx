"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { SpeakButton } from "@/components/speak-button";
import { CheckCircle2, XCircle, BookOpen, SkipForward } from "lucide-react";
import { cn, stripTrailingPeriod } from "@/lib/utils";
import { looksSpanish } from "@/lib/audio";

interface WrongAnswerPanelProps {
  correct: boolean;
  explanation: string;
  correctAnswer?: string;
  /** The learner skipped: neutral sheet, no verdict, no review marking. */
  skipped?: boolean;
  onContinue: () => void;
  onOpenWordCard?: () => void;
  hasWordCard?: boolean;
}

export function FeedbackPanel({
  correct,
  explanation,
  correctAnswer,
  skipped = false,
  onContinue,
  onOpenWordCard,
  hasWordCard,
}: WrongAnswerPanelProps) {
  const answerIsSpanish = Boolean(correctAnswer && looksSpanish(correctAnswer));

  // Desktop ergonomics: press Enter to advance once feedback is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      e.preventDefault();
      onContinue();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onContinue]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t px-4 pt-4 shadow-[0_-8px_30px_rgba(0,0,0,0.08)]",
        "pb-[max(1.5rem,env(safe-area-inset-bottom))] animate-slide-up",
        skipped
          ? "border-slate-200 bg-slate-50"
          : correct
            ? "border-emerald-200 bg-emerald-50"
            : "border-rose-200 bg-rose-50"
      )}
    >
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
        <div
          className={cn(
            "flex items-start gap-3",
            // Wrong: a soft wobble on the header only, so the tip stays readable.
            !correct && !skipped && "animate-shake"
          )}
        >
          {skipped ? (
            <SkipForward className="mt-0.5 h-7 w-7 shrink-0 text-slate-500" />
          ) : correct ? (
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full animate-pop-glow">
              <CheckCircle2 className="h-7 w-7 text-emerald-600" />
            </span>
          ) : (
            <XCircle className="mt-0.5 h-7 w-7 shrink-0 text-rose-600" />
          )}
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-lg font-bold",
                skipped
                  ? "text-slate-800"
                  : correct
                    ? "text-emerald-800"
                    : "text-rose-800"
              )}
            >
              {skipped ? "Skipped" : correct ? "Nice!" : "Not quite"}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-slate-700">
              {explanation}
            </p>
            {!skipped && !correct && correctAnswer && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-800">
                <span>
                  Correct answer:{" "}
                  <strong className="font-extrabold break-words">{stripTrailingPeriod(correctAnswer)}</strong>
                </span>
                {answerIsSpanish && (
                  <SpeakButton text={correctAnswer} label={`Play: ${correctAnswer}`} />
                )}
              </div>
            )}
            {!skipped && !correct && (
              <p className="mt-2 text-xs font-medium text-rose-700/80">
                Marked for review — read the tip above, then keep going.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {hasWordCard && onOpenWordCard && (
            <Button
              variant="outline"
              className="min-h-12 flex-1 touch-manipulation border-slate-300 bg-white"
              onClick={onOpenWordCard}
            >
              <BookOpen className="h-4 w-4" />
              Word card
            </Button>
          )}
          <Button
            className="min-h-12 flex-[2] touch-manipulation"
            variant={skipped ? "secondary" : correct ? "correct" : "wrong"}
            onClick={onContinue}
          >
            Continue
          </Button>
        </div>
      </div>
    </div>
  );
}
