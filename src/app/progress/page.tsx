"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  BarChart3,
  Compass,
  Flame,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { UNITS } from "@/lib/mock-data";
import {
  estimateCefrLevel,
  tierLabel,
} from "@/lib/scoring";
import {
  ACTIVE_SKILL_KEYS,
  SKILL_META,
  effectiveSkillScore,
  findWeakestSkill,
  skillBandLabel,
} from "@/lib/skills";
import { effectiveDailyXp, effectiveStreak, localDateKey, shiftDateKey } from "@/lib/streak";
import { useUserStore } from "@/store/user-store";
import { cn } from "@/lib/utils";

function lastNDays(n: number): string[] {
  const today = localDateKey();
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(shiftDateKey(today, -i));
  }
  return out;
}

export default function ProgressPage() {
  const user = useUserStore((s) => s.user);
  const streak = effectiveStreak(user);
  const todayXp = effectiveDailyXp(user);
  const history = useMemo(
    () => user.dailyXpHistory ?? {},
    [user.dailyXpHistory]
  );
  const lessonResults = useMemo(
    () => user.lessonResults ?? {},
    [user.lessonResults]
  );
  const skillScores = useMemo(
    () => user.skillScores ?? {},
    [user.skillScores]
  );

  const cefr = useMemo(
    () =>
      estimateCefrLevel({
        units: UNITS,
        lessonResults,
        completedLessonIds: user.completedLessonIds,
        skillScores,
      }),
    [lessonResults, user.completedLessonIds, skillScores]
  );

  const weakestSkill = useMemo(
    () => findWeakestSkill(skillScores),
    [skillScores]
  );

  const days30 = useMemo(() => lastNDays(30), []);
  const days7 = days30.slice(-7);
  const weeklyXp = days7.reduce((sum, day) => sum + (history[day] ?? 0), 0);
  const activeDays30 = days30.filter((d) => (history[d] ?? 0) > 0).length;
  const totalLessons = UNITS.reduce((sum, u) => sum + u.lessonIds.length, 0);

  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl px-4 pb-16 pt-6">
      <div className="mb-6 flex items-center gap-3">
        <Link href="/home">
          <Button variant="ghost" size="icon" aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold text-slate-900">Progress</h1>
          <p className="text-sm text-slate-500">
            5-skill mastery, unit checkpoints, and CEFR estimate
          </p>
        </div>
        <BarChart3 className="h-5 w-5 text-emerald-600" />
      </div>

      {/* CEFR Level Estimate */}
      <Card className="mb-4 overflow-hidden border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50">
        <CardContent className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Estimated course level
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold text-slate-900">
                  {cefr.level}
                </span>
                {cefr.nextLevel && (
                  <span className="text-sm font-semibold text-slate-500">
                    {cefr.progressToNext}% toward {cefr.nextLevel}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Based on Unit Checkpoints ({cefr.checkpointsPassed}/{cefr.totalCheckpoints} passed)
                {cefr.averageScore !== null ? ` · ${cefr.averageScore}% avg lesson grade` : ""}
              </p>
            </div>
            <Link href="/placement">
              <Button variant="outline" size="sm" className="bg-white">
                <Compass className="h-4 w-4" />
                Placement check
              </Button>
            </Link>
          </div>
          {cefr.nextLevel && (
            <div className="mt-4">
              <Progress value={cefr.progressToNext} fillIn />
            </div>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-white/80 p-2.5">
              <p className="text-[11px] font-bold uppercase text-slate-400">Lessons</p>
              <p className="text-lg font-extrabold tabular-nums text-slate-900">
                {user.completedLessonIds.length}/{totalLessons}
              </p>
            </div>
            <div className="rounded-2xl bg-white/80 p-2.5">
              <p className="text-[11px] font-bold uppercase text-slate-400">Checkpoints</p>
              <p className="text-lg font-extrabold tabular-nums text-indigo-700">
                {cefr.checkpointsPassed}/{cefr.totalCheckpoints}
              </p>
            </div>
            <div className="rounded-2xl bg-white/80 p-2.5">
              <p className="text-[11px] font-bold uppercase text-slate-400">7-day XP</p>
              <p className="text-lg font-extrabold tabular-nums text-amber-600">
                {weeklyXp}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 5-Skill Mastery Breakdown */}
      <Card className="mb-4">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Target className="h-4 w-4 text-emerald-600" />
              5-Skill Mastery
            </CardTitle>
            {weakestSkill && (
              <Link href="/review?drill=1">
                <Button variant="soft" size="sm">
                  <Zap className="h-3.5 w-3.5" />
                  Drill {SKILL_META[weakestSkill].shortLabel}
                </Button>
              </Link>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {ACTIVE_SKILL_KEYS.map((key) => {
            const metric = skillScores[key];
            const score = effectiveSkillScore(metric);
            const band = skillBandLabel(score);
            const isWeakest = weakestSkill === key;
            return (
              <div key={key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">
                      {SKILL_META[key].label}
                    </span>
                    {isWeakest && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                        Focus next
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold tabular-nums text-slate-600">
                    {score !== null ? `${score}% · ${band}` : band}
                  </span>
                </div>
                <Progress value={score ?? 0} className="h-2.5" />
                <p className="text-xs text-slate-400">
                  {SKILL_META[key].description}
                </p>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* 30-Day Activity & Streak Freeze */}
      <Card className="mb-4">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Flame className="h-4 w-4 text-orange-500" />
              Last 30 days
            </CardTitle>
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="rounded-full bg-orange-50 px-2.5 py-1 text-orange-700">
                {streak}d streak
              </span>
              <span
                title="Earn 1 Streak Freeze per 7-day streak (max 2). Auto-protects 1 missed day."
                className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-sky-700"
              >
                <Shield className="h-3.5 w-3.5" />
                {user.streakFreezes ?? 0}/2 freezes
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-10 gap-1.5 sm:grid-cols-15">
            {days30.map((day) => {
              const xp = history[day] ?? 0;
              const metGoal = xp >= user.dailyGoal;
              const level =
                xp === 0 ? 0 : metGoal ? 3 : xp >= user.dailyGoal / 2 ? 2 : 1;
              return (
                <div
                  key={day}
                  title={`${day}: ${xp} XP`}
                  className={cn(
                    "aspect-square rounded-lg border transition-colors",
                    level === 0 && "border-slate-200 bg-slate-100",
                    level === 1 && "border-emerald-200 bg-emerald-100",
                    level === 2 && "border-emerald-300 bg-emerald-300",
                    level === 3 && "border-emerald-500 bg-emerald-500"
                  )}
                />
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {activeDays30} active day{activeDays30 === 1 ? "" : "s"} · Today{" "}
              <strong className="text-slate-700">{todayXp}/{user.dailyGoal} XP</strong>
            </span>
            <span>Earn 1 Streak Freeze every 7-day streak (max 2)</span>
          </div>
        </CardContent>
      </Card>

      {/* Unit Checkpoint Scorecard */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            Unit Checkpoints
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2.5 sm:grid-cols-2">
          {UNITS.map((unit) => {
            const cpId = unit.lessonIds[unit.lessonIds.length - 1];
            const res = cpId ? lessonResults[cpId] : undefined;
            const passed = Boolean(res?.passed);
            return (
              <Link
                key={unit.id}
                href={`/lesson/${cpId}`}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border-2 p-3 transition-all hover:-translate-y-0.5 hover:shadow-sm",
                  passed
                    ? "border-amber-200 bg-amber-50/40"
                    : "border-slate-200 bg-white hover:border-indigo-300"
                )}
              >
                <div
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white",
                    res?.distinction
                      ? "bg-amber-500"
                      : passed
                        ? "bg-emerald-500"
                        : "bg-slate-300"
                  )}
                >
                  {res?.distinction ? (
                    <Sparkles className="h-5 w-5" />
                  ) : passed ? (
                    <Award className="h-5 w-5" />
                  ) : (
                    <span className="text-sm font-extrabold">{unit.number}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">
                    U{unit.number}: {unit.title}
                  </p>
                  <p className="text-xs text-slate-500">
                    {unit.level} ·{" "}
                    {res
                      ? `${tierLabel(res.bestTier, true)} (${res.bestScore}%)`
                      : "Not graded yet"}
                  </p>
                </div>
              </Link>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
