import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  answersMatch,
  chipSequencesMatch,
  describeConjugatePerson,
  isChipNearMiss,
  isConjugateNearMiss,
  isNearMiss,
  levenshtein,
  normalizeAnswer,
  type VerbForm,
} from "@/lib/grading";

describe("normalizeAnswer & answersMatch", () => {
  test("ignores case, diacritics, Spanish/English punctuation, and extra spaces", () => {
    assert.equal(normalizeAnswer("  ¡Buenos   días! "), "buenos dias");
    assert.equal(normalizeAnswer("¿Cómo te llamas?"), "como te llamas");
    assert.equal(normalizeAnswer("hablé"), "hable");
    assert.equal(normalizeAnswer("niño"), "nino");
  });

  test("matches accented and unaccented answers identically", () => {
    assert.equal(answersMatch("Adiós", "adios"), true);
    assert.equal(answersMatch("¿Dónde está el baño?", "donde esta el bano"), true);
    assert.equal(answersMatch("hola", "adios"), false);
  });
});

describe("levenshtein", () => {
  test("computes expected edit distances", () => {
    assert.equal(levenshtein("hola", "hola"), 0);
    assert.equal(levenshtein("", "abc"), 3);
    assert.equal(levenshtein("hablo", "habla"), 1);
    assert.equal(levenshtein("buenos", "bueno"), 1);
    assert.equal(levenshtein("quiero", "qiero"), 1);
  });
});

describe("isNearMiss", () => {
  test("flags single typo on short word as near-miss", () => {
    assert.equal(isNearMiss("holo", ["hola"]), true);
    assert.equal(isNearMiss("bueno dias", ["buenos dias"]), true);
  });

  test("returns false for exact matches (including accent-only differences)", () => {
    assert.equal(isNearMiss("adios", ["adiós"]), false);
    assert.equal(isNearMiss("¡Hola!", ["hola"]), false);
  });

  test("returns false for empty or completely unrelated answers", () => {
    assert.equal(isNearMiss("", ["hola"]), false);
    assert.equal(isNearMiss("   ", ["hola"]), false);
    assert.equal(isNearMiss("computadora", ["hola"]), false);
    assert.equal(isNearMiss("hola", []), false);
  });

  test("allows one token off by up to 2 edits in multi-word phrases", () => {
    assert.equal(isNearMiss("me llamo carls", ["me llamo carlos"]), true);
    // Two separate differing tokens in a long sentence with >3 total edits is not a near-miss.
    assert.equal(
      isNearMiss("yo qero un cafe por favr amigo", ["yo quiero un cafe por favor"]),
      false
    );
  });
});

describe("chipSequencesMatch & isChipNearMiss", () => {
  test("matches normalized chip order", () => {
    assert.equal(
      chipSequencesMatch(["¿Cómo", "estás?"], ["como", "estas"]),
      true
    );
    assert.equal(chipSequencesMatch(["hola"], ["hola", "amigo"]), false);
  });

  test("flags exactly one wrong chip position as near-miss", () => {
    assert.equal(
      isChipNearMiss(["yo", "vivo", "de", "México"], ["yo", "vivo", "en", "México"]),
      true
    );
  });

  test("rejects exact match, length mismatch, empty, or 2+ wrong chips", () => {
    assert.equal(isChipNearMiss([], ["hola"]), false);
    assert.equal(isChipNearMiss(["hola"], ["hola"]), false);
    assert.equal(isChipNearMiss(["yo", "vivo"], ["yo", "vivo", "aquí"]), false);
    assert.equal(
      isChipNearMiss(["en", "México", "vivo", "yo"], ["yo", "vivo", "en", "México"]),
      false
    );
  });
});

describe("isConjugateNearMiss & describeConjugatePerson", () => {
  const hablarForms: VerbForm[] = [
    { tense: "Present indicative", person: "yo", form: "hablo" },
    { tense: "Present indicative", person: "tú", form: "hablas" },
    { tense: "Present indicative", person: "ustedes", form: "hablan" },
    { tense: "Past tense", person: "yo", form: "hablé" },
    { tense: "Past tense", person: "tú", form: "hablaste" },
    { tense: "Past tense", person: "ustedes", form: "hablaron" },
  ];

  test("detects wrong person in the right tense", () => {
    const miss = isConjugateNearMiss(
      "hablas",
      { tense: "Present indicative", pronoun: "yo", acceptedAnswers: ["hablo"] },
      hablarForms
    );
    assert.deepEqual(miss, {
      kind: "person",
      tense: "Present indicative",
      person: "tú",
    });
  });

  test("detects wrong tense for the right person", () => {
    const miss = isConjugateNearMiss(
      "hable",
      { tense: "Present indicative", pronoun: "yo", acceptedAnswers: ["hablo"] },
      hablarForms
    );
    assert.deepEqual(miss, {
      kind: "tense",
      tense: "Past tense",
      person: "yo",
    });
  });

  test("detects both wrong tense and wrong person", () => {
    const miss = isConjugateNearMiss(
      "hablaron",
      { tense: "Present indicative", pronoun: "yo", acceptedAnswers: ["hablo"] },
      hablarForms
    );
    assert.deepEqual(miss, {
      kind: "both",
      tense: "Past tense",
      person: "ustedes",
    });
  });

  test("returns null for accepted answers or unknown forms", () => {
    assert.equal(
      isConjugateNearMiss(
        "hablo",
        { tense: "Present indicative", pronoun: "yo", acceptedAnswers: ["hablo"] },
        hablarForms
      ),
      null
    );
    assert.equal(
      isConjugateNearMiss(
        "hablx",
        { tense: "Present indicative", pronoun: "yo", acceptedAnswers: ["hablo"] },
        hablarForms
      ),
      null
    );
  });

  test("softens bare ustedes table label when target is another person", () => {
    assert.equal(describeConjugatePerson("ustedes", "yo"), "ellos/ustedes");
    assert.equal(describeConjugatePerson("ustedes", "ellos/ustedes"), "ellos/ustedes");
    assert.equal(describeConjugatePerson("tú", "yo"), "tú");
  });
});
