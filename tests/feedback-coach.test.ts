import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { enrichWrongExplanation } from "@/lib/feedback-coach";
import type { ConjugateExercise, DictationExercise, TranslateExercise } from "@/lib/types";

describe("enrichWrongExplanation", () => {
  test("preserves already rich multi-sentence explanations verbatim", () => {
    const ex: TranslateExercise = {
      id: "t1",
      type: "translate",
      prompt: "Translate: I want coffee.",
      acceptedAnswers: ["quiero café"],
      explanation:
        "Use quiero for 'I want' when ordering directly. Pair it with un café for a single cup.",
      xp: 5,
    };
    assert.equal(
      enrichWrongExplanation(ex, ex.explanation, "quiero café"),
      ex.explanation
    );
  });

  test("replaces an explanation that merely repeats the answer", () => {
    const ex: TranslateExercise = {
      id: "t2",
      type: "translate",
      prompt: "Translate: Good morning.",
      acceptedAnswers: ["buenos días"],
      explanation: "Buenos días.",
      xp: 5,
    };
    const out = enrichWrongExplanation(ex, ex.explanation, "Buenos días.");
    assert.match(out, /expected answer is “Buenos días”/i);
    assert.ok(!out.includes(".."), "must not end with double periods");
  });

  test("includes pronoun, infinitive, and tense for thin conjugate explanations", () => {
    const ex: ConjugateExercise = {
      id: "c1",
      type: "conjugate",
      prompt: "Conjugate hablar",
      infinitive: "hablar",
      pronoun: "yo",
      tense: "Past tense",
      acceptedAnswers: ["hablé"],
      explanation: "",
      xp: 5,
    };
    const out = enrichWrongExplanation(ex, "", "hablé");
    assert.match(out, /yo \+ hablar/);
    assert.match(out, /Past tense/);
    assert.match(out, /hablé/);
  });

  test("adds accent-optional reassurance for dictation exercises", () => {
    const ex: DictationExercise = {
      id: "d1",
      type: "dictation",
      prompt: "Type what you hear",
      audioText: "Tengo hambre.",
      acceptedAnswers: ["tengo hambre"],
      explanation: "",
      xp: 5,
    };
    const out = enrichWrongExplanation(ex, "", "Tengo hambre.");
    assert.match(out, /Accents are optional/i);
    assert.match(out, /Tengo hambre/);
  });
});
