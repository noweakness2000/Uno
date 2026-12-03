import type {
  ClozeExercise,
  ConjugationGroup,
  DictationExercise,
  ListeningChooseExercise,
  SpotErrorExercise,
  StoryListenExercise,
  TeachExercise,
} from "../types";
import { audioSrcFor, voiceForIndex, type AudioVoice } from "../audio";

export const LATAM_PRESENT = (
  forms: [string, string, string, string, string]
): ConjugationGroup[] => [
  {
    label: "Present indicative",
    forms: [
      { person: "yo", form: forms[0] },
      { person: "tú", form: forms[1] },
      { person: "él/ella/usted", form: forms[2] },
      { person: "nosotros/as", form: forms[3] },
      { person: "ustedes", form: forms[4] },
    ],
  },
];

export const LATAM_PRETERITE = (
  forms: [string, string, string, string, string]
): ConjugationGroup[] => [
  {
    label: "Past tense",
    forms: [
      { person: "yo", form: forms[0] },
      { person: "tú", form: forms[1] },
      { person: "él/ella/usted", form: forms[2] },
      { person: "nosotros/as", form: forms[3] },
      { person: "ustedes", form: forms[4] },
    ],
  },
];

export const LATAM_CONDITIONAL = (
  forms: [string, string, string, string, string]
): ConjugationGroup[] => [
  {
    label: "Conditional",
    forms: [
      { person: "yo", form: forms[0] },
      { person: "tú", form: forms[1] },
      { person: "él/ella/usted", form: forms[2] },
      { person: "nosotros/as", form: forms[3] },
      { person: "ustedes", form: forms[4] },
    ],
  },
];

export const LATAM_SUBJUNCTIVE = (
  forms: [string, string, string, string, string]
): ConjugationGroup[] => [
  {
    label: "Present subjunctive",
    forms: [
      { person: "yo", form: forms[0] },
      { person: "tú", form: forms[1] },
      { person: "él/ella/usted", form: forms[2] },
      { person: "nosotros/as", form: forms[3] },
      { person: "ustedes", form: forms[4] },
    ],
  },
];

export function teach(id: string, wordCardId: string): TeachExercise {
  return {
    id,
    type: "teach",
    prompt: "New word — learn it, then practice.",
    explanation: "",
    wordCardId,
    wordCardIds: [wordCardId],
    xp: 0,
  };
}

export function makeListenHelper(startVoiceIndex: number) {
  let idx = startVoiceIndex;
  return function listen(
    id: string,
    audioText: string,
    options: string[],
    correctIndex: number,
    explanation: string,
    wordCardIds: string[],
    xp = 3,
    hint?: string
  ): ListeningChooseExercise {
    const voice = voiceForIndex(idx);
    idx += 1;
    return {
      id,
      type: "listening-choose",
      prompt: "What did you hear?",
      audioText,
      audioSrc: audioSrcFor(audioText, voice),
      options,
      correctIndex,
      explanation,
      wordCardIds,
      hint,
      xp,
    };
  };
}

export function cloze(
  id: string,
  template: string,
  acceptedAnswers: string[],
  explanation: string,
  wordCardIds: string[],
  opts: {
    englishPrompt?: string;
    hint?: string;
    audioText: string;
    voice?: AudioVoice;
    storyLabel?: string;
    xp?: number;
  }
): ClozeExercise {
  const voice = opts.voice ?? "f";
  return {
    id,
    type: "cloze",
    prompt: "Fill the blank from the story",
    template,
    acceptedAnswers,
    englishPrompt: opts.englishPrompt,
    hint: opts.hint,
    explanation,
    wordCardIds,
    audioText: opts.audioText,
    audioSrc: audioSrcFor(opts.audioText, voice),
    storyLabel: opts.storyLabel ?? "From the story",
    xp: opts.xp ?? 3,
  };
}

export function storyListen(
  id: string,
  title: string,
  lines: { text: string; en?: string; voice?: AudioVoice }[],
  questions: {
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation?: string;
  }[],
  wordCardIds: string[],
  explanation = "Story comprehension — replay anytime.",
  xp = 10
): StoryListenExercise {
  return {
    id,
    type: "story-listen",
    prompt: "Listen to the story, then answer",
    title,
    lines,
    questions,
    explanation,
    wordCardIds,
    xp,
  };
}

export function dictation(
  id: string,
  audioText: string,
  acceptedAnswers: string[],
  explanation: string,
  wordCardIds: string[],
  opts: { hint?: string; voice?: AudioVoice; xp?: number } = {}
): DictationExercise {
  const voice = opts.voice ?? "f";
  return {
    id,
    type: "dictation",
    prompt: "Listen and type what you hear",
    audioText,
    audioSrc: audioSrcFor(audioText, voice),
    acceptedAnswers,
    hint: opts.hint,
    explanation,
    wordCardIds,
    xp: opts.xp ?? 4,
  };
}

export function spotError(
  id: string,
  prompt: string,
  tokens: string[],
  errorIndex: number,
  options: string[],
  correctOptionIndex: number,
  correctedSentence: string,
  explanation: string,
  wordCardIds: string[],
  opts: { hint?: string; xp?: number } = {}
): SpotErrorExercise {
  return {
    id,
    type: "spot-error",
    prompt,
    tokens,
    errorIndex,
    options,
    correctOptionIndex,
    correctedSentence,
    explanation,
    wordCardIds,
    hint: opts.hint,
    xp: opts.xp ?? 4,
  };
}
