import type { StartingLevel } from "@/lib/types";

export interface DiagnosticQuestion {
  id: string;
  band: 0 | 1 | 2 | 3;
  bandLabel: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const DIAGNOSTIC_BANDS = [
  { band: 0 as const, label: "Band 1 · A1 Basics" },
  { band: 1 as const, label: "Band 2 · A2 Everyday" },
  { band: 2 as const, label: "Band 3 · A2 Past & Plans" },
  { band: 3 as const, label: "Band 4 · B1 Core Grammar" },
];

/** 12 Latin American Spanish diagnostic items (3 per band). */
export const DIAGNOSTIC_QUESTIONS: DiagnosticQuestion[] = [
  // Band 0: A1 Basics
  {
    id: "diag-0-1",
    band: 0,
    bandLabel: "Band 1 · A1 Basics",
    prompt: "How do you say “I am 25 years old” in Spanish?",
    options: [
      "Tengo veinticinco años.",
      "Soy veinticinco años.",
      "Estoy veinticinco años.",
      "Hago veinticinco años.",
    ],
    correctIndex: 0,
    explanation: "Spanish uses tener (to have) for age: Tengo veinticinco años.",
  },
  {
    id: "diag-0-2",
    band: 0,
    bandLabel: "Band 1 · A1 Basics",
    prompt: "Someone says “Mucho gusto.” What is the most natural reply?",
    options: [
      "Igualmente, mucho gusto.",
      "Buenas noches, por favor.",
      "Cuánto cuesta esto.",
      "Me llamo de México.",
    ],
    correctIndex: 0,
    explanation: "Igualmente ('Likewise') is the everyday reply to Mucho gusto.",
  },
  {
    id: "diag-0-3",
    band: 0,
    bandLabel: "Band 1 · A1 Basics",
    prompt: "Choose the sentence that means “Where do you live?”",
    options: [
      "¿Dónde vives?",
      "¿De dónde eres?",
      "¿Cómo te llamas?",
      "¿Qué hablas?",
    ],
    correctIndex: 0,
    explanation: "Vivir means 'to live' — ¿Dónde vives? asks where someone lives.",
  },

  // Band 1: A2 Everyday
  {
    id: "diag-1-1",
    band: 1,
    bandLabel: "Band 2 · A2 Everyday",
    prompt: "You want to order a coffee politely at a café. Which sounds best?",
    options: [
      "Quisiera un café, por favor.",
      "Me gusta un café, por favor.",
      "Soy un café, por favor.",
      "Gusto un café, por favor.",
    ],
    correctIndex: 0,
    explanation: "Quisiera / quiero un café orders politely; me gusta expresses general liking.",
  },
  {
    id: "diag-1-2",
    band: 1,
    bandLabel: "Band 2 · A2 Everyday",
    prompt: "Complete: “Todos los días ___ a las siete.” (I wake up at 7)",
    options: [
      "me despierto",
      "despierto me",
      "te despiertas",
      "se despierta",
    ],
    correctIndex: 0,
    explanation: "Despertarse is reflexive: for yo, put me before the verb (me despierto).",
  },
  {
    id: "diag-1-3",
    band: 1,
    bandLabel: "Band 2 · A2 Everyday",
    prompt: "What does “Sigue recto y gira a la izquierda” mean?",
    options: [
      "Go straight and turn left.",
      "Turn right and stop near the bank.",
      "Walk back and cross the street.",
      "Go straight and turn right.",
    ],
    correctIndex: 0,
    explanation: "Sigue recto = go straight; gira a la izquierda = turn left.",
  },

  // Band 2: A2 Past & Plans
  {
    id: "diag-2-1",
    band: 2,
    bandLabel: "Band 3 · A2 Past & Plans",
    prompt: "Complete: “Ayer ___ al supermercado con mi hermana.” (I went)",
    options: ["fui", "iba", "voy", "estaba"],
    correctIndex: 0,
    explanation: "A single completed trip yesterday uses the preterite of ir: fui.",
  },
  {
    id: "diag-2-2",
    band: 2,
    bandLabel: "Band 3 · A2 Past & Plans",
    prompt: "Which sentence describes a past habit (“When I was a kid, I lived in Oaxaca”)?",
    options: [
      "Cuando era niño, vivía en Oaxaca.",
      "Cuando fui niño, viví en Oaxaca.",
      "Cuando soy niño, vivo en Oaxaca.",
      "Cuando seré niño, viviré en Oaxaca.",
    ],
    correctIndex: 0,
    explanation: "Ongoing background and past habits use the imperfect: era and vivía.",
  },
  {
    id: "diag-2-3",
    band: 2,
    bandLabel: "Band 3 · A2 Past & Plans",
    prompt: "How do you gently decline an invitation in Latin American Spanish?",
    options: [
      "Me gustaría, pero hoy no puedo. ¿Tal vez mañana?",
      "No quiero verte hoy. Adiós.",
      "Puedo ir, pero no quiero nunca.",
      "Fui mañana a tu casa.",
    ],
    correctIndex: 0,
    explanation: "Me gustaría, pero no puedo softens a decline naturally.",
  },

  // Band 3: B1 Core Grammar
  {
    id: "diag-3-1",
    band: 3,
    bandLabel: "Band 4 · B1 Core Grammar",
    prompt: "Reply naturally using a pronoun: “¿Ya compraste los boletos?”",
    options: [
      "Sí, ya los compré.",
      "Sí, ya les compré.",
      "Sí, ya la compré.",
      "Sí, ya compré ellos.",
    ],
    correctIndex: 0,
    explanation: "Los boletos is masculine plural direct object → los before the verb.",
  },
  {
    id: "diag-3-2",
    band: 3,
    bandLabel: "Band 4 · B1 Core Grammar",
    prompt: "Complete: “Estudié ___ dos horas ___ el examen de mañana.”",
    options: [
      "por … para",
      "para … por",
      "por … por",
      "para … para",
    ],
    correctIndex: 0,
    explanation: "Use por for duration (por dos horas) and para for a goal/purpose (para el examen).",
  },
  {
    id: "diag-3-3",
    band: 3,
    bandLabel: "Band 4 · B1 Core Grammar",
    prompt: "Choose the natural B1 wish: “I hope you have a great trip!”",
    options: [
      "¡Espero que tengas un buen viaje!",
      "¡Espero que tienes un buen viaje!",
      "¡Espero que tuviste un buen viaje!",
      "¡Espero que tener un buen viaje!",
    ],
    correctIndex: 0,
    explanation: "Wishes after espero que trigger the present subjunctive: tengas.",
  },
];

export function questionsForBand(band: 0 | 1 | 2 | 3): DiagnosticQuestion[] {
  return DIAGNOSTIC_QUESTIONS.filter((q) => q.band === band);
}

/** Need at least 2/3 correct in a band to advance to the next band. */
export const BAND_PASS_COUNT = 2;

export interface DiagnosticOutcome {
  clearedBands: number;
  estimatedLabel: string;
  startingLevel: StartingLevel;
  recommendedUnitId: string;
  summary: string;
}

export function evaluateDiagnosticOutcome(clearedBands: number): DiagnosticOutcome {
  if (clearedBands >= 4) {
    return {
      clearedBands: 4,
      estimatedLabel: "Solid Intermediate (B1)",
      startingLevel: "past_tense",
      recommendedUnitId: "unit-12",
      summary:
        "You handled A1–B1 grammar with confidence. Start at Unit 12 (B1 core) — earlier units remain open anytime.",
    };
  }
  if (clearedBands === 3) {
    return {
      clearedBands: 3,
      estimatedLabel: "Intermediate (A2+)",
      startingLevel: "past_tense",
      recommendedUnitId: "unit-9",
      summary:
        "You're comfortable with present and past basics. Jump into Unit 9 (opinions, imperfect & B1 bridge).",
    };
  }
  if (clearedBands === 2) {
    return {
      clearedBands: 2,
      estimatedLabel: "Lower Intermediate (A2)",
      startingLevel: "conversational_basics",
      recommendedUnitId: "unit-4",
      summary:
        "You've got A1 foundations down. Start at Unit 4 (Daily life) — Units 1–3 stay open for quick review.",
    };
  }
  if (clearedBands === 1) {
    return {
      clearedBands: 1,
      estimatedLabel: "False Beginner (A1)",
      startingLevel: "some_words",
      recommendedUnitId: "unit-2",
      summary:
        "You already know basic greetings and essentials. Start at Unit 2 with Unit 1 as optional quick review.",
    };
  }
  return {
    clearedBands: 0,
    estimatedLabel: "Absolute Beginner (Pre-A1)",
    startingLevel: "absolute_beginner",
    recommendedUnitId: "unit-1",
    summary:
      "Start right at Unit 1 — explanations-first lessons will build your foundation step by step.",
  };
}
