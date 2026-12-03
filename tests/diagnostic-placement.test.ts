import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  DIAGNOSTIC_BANDS,
  DIAGNOSTIC_QUESTIONS,
  evaluateDiagnosticOutcome,
  questionsForBand,
} from "@/lib/diagnostic-placement";

describe("adaptive diagnostic placement", () => {
  test("has 3 valid questions in each of the 4 bands", () => {
    assert.equal(DIAGNOSTIC_BANDS.length, 4);
    assert.equal(DIAGNOSTIC_QUESTIONS.length, 12);
    for (const { band } of DIAGNOSTIC_BANDS) {
      const qs = questionsForBand(band);
      assert.equal(qs.length, 3);
      for (const q of qs) {
        assert.ok(q.options.length === 4);
        assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      }
    }
  });

  test("maps cleared bands to ascending recommended starting units", () => {
    assert.equal(evaluateDiagnosticOutcome(0).recommendedUnitId, "unit-1");
    assert.equal(evaluateDiagnosticOutcome(1).recommendedUnitId, "unit-2");
    assert.equal(evaluateDiagnosticOutcome(2).recommendedUnitId, "unit-4");
    assert.equal(evaluateDiagnosticOutcome(3).recommendedUnitId, "unit-9");
    assert.equal(evaluateDiagnosticOutcome(4).recommendedUnitId, "unit-12");
  });
});
