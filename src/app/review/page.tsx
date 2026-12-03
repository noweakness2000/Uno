"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  Layers,
  RotateCcw,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { WordCardDrawer } from "@/components/word-card-drawer";
import { WeakSpotDrill } from "@/components/review/weak-spot-drill";
import { XpToast, type XpToastEvent } from "@/components/xp-toast";
import { getWordCard } from "@/lib/mock-data";
import {
  SKILL_META,
  findWeakestSkill,
  sortWordsByStrength,
} from "@/lib/skills";
import { countDue } from "@/lib/srs";
import { buildWeakSpotDrill } from "@/lib/weak-drill";
import { useUserStore } from "@/store/user-store";
import type { Exercise, WordCard } from "@/lib/types";

/** XP per "Got it" — small next to a ~30 XP lesson; "Review again" earns nothing. */
const GOT_IT_XP = 2;

export default function ReviewPage() {
  const weakWordIds = useUserStore((s) => s.user.weakWordIds);
  const archivedWordIds = useUserStore((s) => s.user.archivedWordIds);
  const gotItAt = useUserStore((s) => s.user.gotItAt);
  const srsCards = useUserStore((s) => s.user.srsCards);
  const skillScores = useUserStore((s) => s.user.skillScores);
  const completedLessonIds = useUserStore((s) => s.user.completedLessonIds);
  const archiveWeak = useUserStore((s) => s.archiveWeak);
  const markWeak = useUserStore((s) => s.markWeak);
  const awardActivityXp = useUserStore((s) => s.awardActivityXp);

  const [xpToast, setXpToast] = useState<XpToastEvent | null>(null);
  const dueCount = countDue(srsCards);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<WordCard | null>(null);
  const [drillExercises, setDrillExercises] = useState<Exercise[] | null>(null);
  const [drillTitle, setDrillTitle] = useState("Weak-spot drill");

  const weakestSkill = useMemo(() => findWeakestSkill(skillScores), [skillScores]);

  const rankedCards = useMemo(() => {
    const list = weakWordIds
      .map((id) => getWordCard(id))
      .filter((c): c is WordCard => Boolean(c));
    return sortWordsByStrength(list, {
      srsCards,
      weakWordIds,
      archivedWordIds: archivedWordIds ?? [],
    });
  }, [weakWordIds, srsCards, archivedWordIds]);

  const mastered = useMemo(
    () =>
      (archivedWordIds ?? [])
        .map((id) => getWordCard(id))
        .filter((c): c is WordCard => Boolean(c)),
    [archivedWordIds]
  );

  const startDrill = () => {
    const items = buildWeakSpotDrill({
      weakWordIds,
      srsCards,
      weakestSkill,
      completedLessonIds,
      limit: 8,
    });
    if (!items.length) return;
    const focus = weakestSkill
      ? `Targeted drill · Weak words + ${SKILL_META[weakestSkill].label}`
      : "Targeted weak-spot drill";
    setDrillTitle(focus);
    setDrillExercises(items);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("drill") === "1") {
      const u = useUserStore.getState().user;
      const skill = findWeakestSkill(u.skillScores);
      const items = buildWeakSpotDrill({
        weakWordIds: u.weakWordIds,
        srsCards: u.srsCards,
        weakestSkill: skill,
        completedLessonIds: u.completedLessonIds,
        limit: 8,
      });
      if (items.length) {
        setDrillTitle(
          skill
            ? `Targeted drill · Weak words + ${SKILL_META[skill].label}`
            : "Targeted weak-spot drill"
        );
        setDrillExercises(items);
      }
    }
  }, []);

  if (drillExercises) {
    return (
      <WeakSpotDrill
        title={drillTitle}
        exercises={drillExercises}
        onClose={() => setDrillExercises(null)}
      />
    );
  }

  /** Second "Got it" within a week graduates the word. */
  const willGraduate = (id: string) => {
    const last = gotItAt?.[id];
    return (
      last !== undefined &&
      Date.now() - new Date(last).getTime() <= 7 * 24 * 60 * 60 * 1000
    );
  };

  return (
    <div className="mx-auto min-h-dvh max-w-lg px-4 pb-16 pt-6">
      <div className="mb-6 flex items-center gap-3">
        <Link href="/home">
          <Button variant="ghost" size="icon" aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Review</h1>
          <p className="text-sm text-slate-500">
            Weak words, targeted drills, and optional SRS — never locks lessons
          </p>
        </div>
      </div>

      {/* Launchable smart drill */}
      <div className="mb-4 rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Smart practice
            </p>
            <h2 className="mt-0.5 text-base font-extrabold text-slate-900">
              Weak-spot drill (8 exercises)
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Pulls exercises for your weakest words
              {weakestSkill
                ? ` and ${SKILL_META[weakestSkill].label.toLowerCase()} skill.`
                : " and recent lessons."}
            </p>
          </div>
          <Button size="sm" onClick={startDrill} className="shrink-0">
            <Zap className="h-4 w-4" />
            Start drill
          </Button>
        </div>
      </div>

      {dueCount > 0 && (
        <Link href="/flashcards" className="mb-4 block">
          <div className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
            <span className="font-bold">
              {dueCount} {dueCount === 1 ? "word" : "words"} due in SRS
            </span>
            {" — "}optional flashcard practice. Lessons stay open.
          </div>
        </Link>
      )}

      {rankedCards.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <Check className="h-7 w-7" />
            </div>
            <p className="font-bold text-slate-800">All clear</p>
            <p className="max-w-xs text-sm text-slate-500">
              Miss an exercise and we&apos;ll park the related word here — no
              lockouts, just a chance to revisit.
            </p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <Link href="/flashcards">
                <Button variant="secondary">
                  <Layers className="h-4 w-4" />
                  Practice flashcards
                </Button>
              </Link>
              <Link href="/home">
                <Button>Back to path</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Link href="/flashcards" className="mb-4 block">
            <Button variant="secondary" className="min-h-11 w-full" size="lg">
              <Layers className="h-4 w-4" />
              Practice with flashcards
            </Button>
          </Link>
          <ul className="space-y-3">
            {rankedCards.map(({ card, strength }) => (
              <li key={card.id}>
                <Card className="overflow-hidden">
                  <CardContent className="flex items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-lg font-bold text-emerald-700">
                        {card.lemma}
                      </p>
                      <p className="text-sm text-slate-600">{card.gloss}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <Progress value={strength} className="h-1.5 flex-1" />
                        <span className="text-[11px] font-bold tabular-nums text-slate-400">
                          {strength}%
                        </span>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setActive(card);
                        setOpen(true);
                      }}
                    >
                      <BookOpen className="h-4 w-4" />
                      Card
                    </Button>
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => {
                        archiveWeak(card.id);
                        awardActivityXp(GOT_IT_XP);
                        setXpToast({ amount: GOT_IT_XP, nonce: Date.now() });
                      }}
                      title={
                        willGraduate(card.id)
                          ? "Got it again this week — moves to Mastered"
                          : "Clear from review"
                      }
                    >
                      {willGraduate(card.id) ? (
                        <Award className="h-4 w-4" />
                      ) : null}
                      Got it
                    </Button>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      {mastered.length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
              Mastered
            </h2>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
              {mastered.length}
            </span>
          </div>
          <p className="mb-3 text-xs text-slate-400">
            Got it twice in one week. Missing one in a lesson brings it back.
          </p>
          <ul className="space-y-2">
            {mastered.map((card) => (
              <li key={card.id}>
                <div className="flex items-center gap-3 rounded-2xl border border-amber-100 bg-amber-50/50 px-4 py-3">
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      setActive(card);
                      setOpen(true);
                    }}
                  >
                    <p className="font-bold text-slate-800">{card.lemma}</p>
                    <p className="text-xs text-slate-500">{card.gloss}</p>
                  </button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-slate-500"
                    onClick={() => markWeak([card.id])}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Review again
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <WordCardDrawer card={active} open={open} onOpenChange={setOpen} />
      <XpToast event={xpToast} />
    </div>
  );
}
