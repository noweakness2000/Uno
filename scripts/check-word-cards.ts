/**
 * Word-card lint: every exercise's `wordCardId` / `wordCardIds` must point at a
 * card that exists in WORD_CARDS. A dangling id silently drops the word from
 * review, flashcards and the lesson's word-card drawer, so it fails the build.
 *
 *   bun run scripts/check-word-cards.ts        # or via `bun run lint`
 *   npm run check:word-cards
 */
import { LESSONS, WORD_CARDS } from "../src/lib/mock-data";
import type { Exercise } from "../src/lib/types";

interface Dangling {
  lesson: string;
  exercise: string;
  type: string;
  cardId: string;
}

const cards = new Set(Object.keys(WORD_CARDS));
const dangling: Dangling[] = [];
let refs = 0;

function check(lessonId: string, exercise: Exercise) {
  const ids: string[] = [];
  if ("wordCardId" in exercise && exercise.wordCardId) ids.push(exercise.wordCardId);
  if ("wordCardIds" in exercise && exercise.wordCardIds) ids.push(...exercise.wordCardIds);
  for (const cardId of ids) {
    refs++;
    if (!cards.has(cardId)) {
      dangling.push({ lesson: lessonId, exercise: exercise.id, type: exercise.type, cardId });
    }
  }
}

for (const lesson of Object.values(LESSONS)) {
  for (const exercise of lesson.exercises) check(lesson.id, exercise);
}

console.log(
  `word-card-lint: ${refs} references checked across ${Object.keys(LESSONS).length} lessons, ${cards.size} cards`
);
for (const d of dangling) {
  console.error(`  ✖ ${d.lesson} ${d.exercise} (${d.type}): unknown word card "${d.cardId}"`);
}
if (dangling.length) {
  console.error(
    "word-card-lint: point the id at an existing card in WORD_CARDS, or drop the reference."
  );
  process.exit(1);
}
