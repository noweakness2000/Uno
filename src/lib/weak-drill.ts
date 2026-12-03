import { LESSONS, UNITS } from "@/lib/mock-data";
import { getDueSrsCardIds } from "@/lib/srs";
import { skillsForExercise } from "@/lib/skills";
import type { Exercise, SkillKey, SrsCards } from "@/lib/types";

const DRILLABLE_TYPES = new Set<Exercise["type"]>([
  "select",
  "situational-choose",
  "listening-choose",
  "tap-chips",
  "translate",
  "fill-blank",
  "cloze",
  "conjugate",
  "dictation",
  "match-pairs",
  "spot-error",
]);

export interface WeakDrillOptions {
  weakWordIds: string[];
  srsCards?: SrsCards;
  weakestSkill?: SkillKey | null;
  completedLessonIds?: string[];
  limit?: number;
}

/**
 * Build a targeted 8-exercise mini-session prioritizing:
 * 1. Exercises covering weak or due SRS word cards
 * 2. Exercises training the learner's weakest active skill
 * 3. Reinforcers from completed lessons (or Unit 1 fallback)
 */
export function buildWeakSpotDrill(opts: WeakDrillOptions): Exercise[] {
  const limit = Math.max(1, Math.min(15, opts.limit ?? 8));
  const weakSet = new Set(opts.weakWordIds);
  const dueSet = new Set(getDueSrsCardIds(opts.srsCards));
  const completedSet = new Set(opts.completedLessonIds ?? []);

  type Candidate = { exercise: Exercise; priority: number };
  const candidates: Candidate[] = [];
  const seenPrompts = new Set<string>();

  for (const unit of UNITS) {
    for (const lessonId of unit.lessonIds) {
      const lesson = LESSONS[lessonId];
      if (!lesson) continue;
      const fromCompleted = completedSet.has(lessonId);
      for (const ex of lesson.exercises) {
        if (!DRILLABLE_TYPES.has(ex.type)) continue;
        const promptKey = `${ex.type}:${ex.prompt}`;
        if (seenPrompts.has(promptKey)) continue;

        const wordIds = ex.wordCardIds ?? [];
        const hitsWeak = wordIds.some((id) => weakSet.has(id));
        const hitsDue = wordIds.some((id) => dueSet.has(id));
        const skills = skillsForExercise(ex);
        const hitsSkill =
          opts.weakestSkill != null && skills.includes(opts.weakestSkill);

        let priority = 0;
        if (hitsWeak) priority += 100;
        if (hitsDue) priority += 60;
        if (hitsSkill) priority += 40;
        if (fromCompleted) priority += 15;
        if (priority === 0 && unit.number <= 2) priority = 5;

        if (priority > 0) {
          seenPrompts.add(promptKey);
          candidates.push({ exercise: ex, priority });
        }
      }
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);

  // Mix types lightly so a drill isn't 8 identical select prompts in a row.
  const picked: Exercise[] = [];
  const typeCounts = new Map<string, number>();
  for (const c of candidates) {
    if (picked.length >= limit) break;
    const count = typeCounts.get(c.exercise.type) ?? 0;
    if (count >= 3 && candidates.length > limit * 2) continue;
    picked.push(c.exercise);
    typeCounts.set(c.exercise.type, count + 1);
  }

  if (picked.length < limit) {
    const pickedIds = new Set(picked.map((e) => e.id));
    for (const c of candidates) {
      if (picked.length >= limit) break;
      if (!pickedIds.has(c.exercise.id)) {
        picked.push(c.exercise);
        pickedIds.add(c.exercise.id);
      }
    }
  }

  return picked;
}
