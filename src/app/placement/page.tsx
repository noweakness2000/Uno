"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Compass, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  BAND_PASS_COUNT,
  DIAGNOSTIC_BANDS,
  evaluateDiagnosticOutcome,
  questionsForBand,
} from "@/lib/diagnostic-placement";
import { UNITS } from "@/lib/mock-data";
import { unitIdsBefore } from "@/lib/placement";
import { useUserStore } from "@/store/user-store";
import { cn } from "@/lib/utils";

export default function PlacementPage() {
  const router = useRouter();
  const setStartingLevel = useUserStore((s) => s.setStartingLevel);

  const [band, setBand] = useState<0 | 1 | 2 | 3>(0);
  const [qIndex, setQIndex] = useState(0);
  const [bandCorrect, setBandCorrect] = useState(0);
  const [clearedBands, setClearedBands] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [finished, setFinished] = useState(false);

  const bandQuestions = useMemo(() => questionsForBand(band), [band]);
  const question = bandQuestions[qIndex];

  const shuffledOptions = useMemo(() => {
    if (!question) return [];
    const items = question.options.map((text, originalIndex) => ({
      text,
      originalIndex,
    }));
    // Deterministic per question id so options aren't always index 0.
    let seed = 0;
    for (let i = 0; i < question.id.length; i++) {
      seed = (seed * 31 + question.id.charCodeAt(i)) >>> 0;
    }
    for (let i = items.length - 1; i > 0; i--) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const j = seed % (i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }, [question]);

  const outcome = useMemo(
    () => evaluateDiagnosticOutcome(clearedBands),
    [clearedBands]
  );

  const applyRecommendation = () => {
    setStartingLevel(outcome.startingLevel);
    // Point Continue directly at the diagnosed unit (fallback to highest available).
    const validUnit = UNITS.some((u) => u.id === outcome.recommendedUnitId)
      ? outcome.recommendedUnitId
      : UNITS[UNITS.length - 1]?.id ?? "unit-1";
    const skipped = outcome.clearedBands >= 2 ? unitIdsBefore(validUnit) : [];
    useUserStore.setState((s) => ({
      user: {
        ...s.user,
        onboardingComplete: true,
        recommendedUnitId: validUnit,
        skippedUnitIds: skipped,
        dirtyFields: Array.from(new Set([...(s.user.dirtyFields ?? []), "placement"])),
      },
    }));
    router.push("/home");
  };

  if (finished) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-5 px-4 py-10">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-600">
            <Sparkles className="h-8 w-8" />
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            Placement result
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">
            {outcome.estimatedLabel}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{outcome.summary}</p>
        </div>

        <Card>
          <CardContent className="grid grid-cols-2 gap-3 p-4 text-center">
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-xs font-bold uppercase text-slate-400">Bands cleared</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                {outcome.clearedBands} / {DIAGNOSTIC_BANDS.length}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-xs font-bold uppercase text-slate-400">Score</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {totalCorrect}/{totalAnswered}
              </p>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-500">
          Applying this never deletes completed lessons and never locks any unit.
        </p>

        <div className="flex flex-col gap-2">
          <Button size="lg" onClick={applyRecommendation}>
            Apply recommendation &amp; start
          </Button>
          <Link href="/home" className="w-full">
            <Button variant="secondary" size="lg" className="w-full">
              Keep current path
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!question) return null;

  const isCorrect =
    submitted &&
    selected !== null &&
    shuffledOptions[selected]?.originalIndex === question.correctIndex;

  const onCheck = () => {
    if (selected === null || submitted) return;
    const ok = shuffledOptions[selected]?.originalIndex === question.correctIndex;
    setSubmitted(true);
    setTotalAnswered((n) => n + 1);
    if (ok) {
      setTotalCorrect((n) => n + 1);
      setBandCorrect((n) => n + 1);
    }
  };

  const onNext = () => {
    const nextQ = qIndex + 1;
    if (nextQ < bandQuestions.length) {
      setQIndex(nextQ);
      setSelected(null);
      setSubmitted(false);
      return;
    }
    // End of current band — adaptive decision.
    const passedBand = bandCorrect >= BAND_PASS_COUNT;
    const nextCleared = passedBand ? band + 1 : clearedBands;
    setClearedBands(nextCleared);

    if (passedBand && band < 3) {
      setBand((band + 1) as 0 | 1 | 2 | 3);
      setQIndex(0);
      setBandCorrect(0);
      setSelected(null);
      setSubmitted(false);
    } else {
      setFinished(true);
    }
  };

  const progress = Math.round(((band * 3 + qIndex) / 12) * 100);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pb-16 pt-6">
      <div className="mb-4 flex items-center gap-3">
        <Link href="/home">
          <Button variant="ghost" size="icon" aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <Progress value={progress} className="flex-1" />
        <Compass className="h-5 w-5 text-emerald-600" />
      </div>

      <p className="mb-1 text-xs font-bold uppercase tracking-wider text-emerald-700">
        {question.bandLabel} · Question {qIndex + 1} of {bandQuestions.length}
      </p>
      <h1 className="mb-5 text-xl font-extrabold leading-snug text-slate-900 sm:text-2xl">
        {question.prompt}
      </h1>

      <div className="grid gap-3">
        {shuffledOptions.map((opt, i) => {
          const picked = selected === i;
          const isRightOption = opt.originalIndex === question.correctIndex;
          return (
            <button
              key={`${opt.text}-${opt.originalIndex}`}
              type="button"
              disabled={submitted}
              onClick={() => setSelected(i)}
              className={cn(
                "min-h-13 touch-manipulation rounded-2xl border-2 px-4 py-3.5 text-left text-base font-semibold transition-colors",
                submitted
                  ? isRightOption
                    ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                    : picked
                      ? "border-rose-400 bg-rose-50 text-rose-900"
                      : "border-slate-200 bg-white text-slate-400"
                  : picked
                    ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"
              )}
            >
              {opt.text}
            </button>
          );
        })}
      </div>

      {submitted && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "mt-5 rounded-2xl border p-4 text-sm",
            isCorrect
              ? "border-emerald-200 bg-emerald-50 text-emerald-950"
              : "border-rose-200 bg-rose-50 text-rose-950"
          )}
        >
          <p className="flex items-center gap-2 font-bold">
            {isCorrect ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Nice!
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4 text-rose-600" /> Good to know
              </>
            )}
          </p>
          <p className="mt-1 text-slate-700">{question.explanation}</p>
        </div>
      )}

      <div className="mt-6">
        {!submitted ? (
          <Button
            size="lg"
            className="min-h-12 w-full"
            disabled={selected === null}
            onClick={onCheck}
          >
            Check
          </Button>
        ) : (
          <Button size="lg" className="min-h-12 w-full" onClick={onNext}>
            Continue
          </Button>
        )}
      </div>
    </div>
  );
}
