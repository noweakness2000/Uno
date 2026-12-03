"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccentBar } from "@/components/lesson/accent-bar";
import { HintReveal } from "@/components/lesson/hint-reveal";
import { playBakedClip, playPhraseOrWords } from "@/lib/audio";
import { DialogueView } from "@/components/lesson/dialogue-view";
import { SpeakButton } from "@/components/speak-button";
import { StoryListenView } from "@/components/lesson/story-listen-view";
import { SpeedToggle } from "@/components/lesson/speed-toggle";
import { playMatchChime, playWrongTone } from "@/lib/sfx";
import { cn, stripTrailingPeriod } from "@/lib/utils";
import { hasSpanishVoice } from "@/lib/tts";
import {
  audioSrcFor,
  isSpanishAudioPlaying,
  looksSpanish,
  playSpanishAudio,
  stopSpanishAudio,
  type AudioVoice,
  type PlaybackRate,
} from "@/lib/audio";
import {
  answersMatch,
  chipSequencesMatch,
  describeConjugatePerson,
  isChipNearMiss,
  isConjugateNearMiss,
  isNearMiss,
  type ConjugateMiss,
} from "@/lib/grading";
import { hintFor } from "@/lib/hints";
import {
  isNearMissIgnoringSubjectPronouns,
  typedAnswerMatches,
} from "@/lib/subject-pronouns";
import { verbFormsFor } from "@/lib/verb-forms";
import { useLessonStore } from "@/store/lesson-store";
import { useUserStore } from "@/store/user-store";
import type {
  AnswerConfidence,
  ClozeExercise,
  ConjugateExercise,
  DictationExercise,
  Exercise,
  FillBlankExercise,
  ListeningChooseExercise,
  MatchPairsExercise,
  SelectExercise,
  SituationalChooseExercise,
  SpotErrorExercise,
  TapChipsExercise,
  TranslateExercise,
} from "@/lib/types";

/** Extra context some views attach to a submit. */
export interface SubmitDetail {
  /** Story lines the missed questions pointed at (by line index). */
  missedLineIndices?: number[];
  /** The learner skipped instead of answering — 0 XP, no penalty. */
  skipped?: boolean;
  /** True when the learner needed a soft near-miss retry before succeeding. */
  nearMiss?: boolean;
  /** True when the learner opened a hint before submitting. */
  hintUsed?: boolean;
}

interface CommonProps {
  disabled?: boolean;
  /** Hide hints during formal Unit Checkpoints. */
  hideHints?: boolean;
  onSubmit: (
    correct: boolean,
    confidence?: AnswerConfidence,
    detail?: SubmitDetail
  ) => void;
}

type AnswerResult = "correct" | "wrong" | null;

/** Option styling once Check has been pressed: pop + glow, or a soft shake. */
function resultOptionClass(result: AnswerResult): string | null {
  if (result === "correct")
    return "border-emerald-500 bg-emerald-50 text-emerald-900 animate-pop-glow";
  if (result === "wrong")
    return "border-rose-400 bg-rose-50 text-rose-900 animate-shake";
  return null;
}

export function SelectView({
  exercise,
  disabled,
  hideHints,
  onSubmit,
}: CommonProps & { exercise: SelectExercise | SituationalChooseExercise }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<AnswerResult>(null);
  // Opened the hint this attempt → a correct answer counts as "unsure" for SRS.
  const [hintUsed, setHintUsed] = useState(false);
  const [displayOptions, setDisplayOptions] = useState<
    { text: string; originalIndex: number }[]
  >([]);
  const isSituational = exercise.type === "situational-choose";

  useEffect(() => {
    const items = exercise.options.map((text, originalIndex) => ({
      text,
      originalIndex,
    }));
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    setDisplayOptions(items);
    setSelected(null);
    setResult(null);
    setHintUsed(false);
  }, [exercise.id, exercise.options]);

  // Desktop keyboard shortcuts: 1–4 select option, Enter checks.
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key >= "1" && e.key <= "9") {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < displayOptions.length) {
          e.preventDefault();
          setSelected(idx);
        }
      } else if (e.key === "Enter" && selected !== null) {
        e.preventDefault();
        const correct =
          displayOptions[selected]?.originalIndex === exercise.correctIndex;
        setResult(correct ? "correct" : "wrong");
        onSubmit(correct, hintUsed ? "unsure" : "certain", { hintUsed });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, displayOptions, exercise.correctIndex, hintUsed, onSubmit, selected]);

  return (
    <div className="space-y-4">
      {isSituational && (
        <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <span className="font-bold">Situation: </span>
          {(exercise as SituationalChooseExercise).situation}
        </div>
      )}
      <div className="grid gap-3">
        {displayOptions.map((opt, i) => {
          const spanish = looksSpanish(opt.text);
          return (
            <div
              key={`${opt.text}-${opt.originalIndex}`}
              className={cn(
                "flex min-h-12 items-stretch gap-1 rounded-2xl border-2 transition-all motion-reduce:transition-none",
                selected === i
                  ? (resultOptionClass(result) ??
                    "border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm")
                  : "border-slate-200 bg-white text-slate-800"
              )}
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => setSelected(i)}
                className="min-h-12 min-w-0 flex-1 touch-manipulation rounded-2xl px-4 py-3.5 text-left text-base font-semibold"
              >
                <span className="break-words">{stripTrailingPeriod(opt.text)}</span>
              </button>
              {spanish && (
                <div className="flex items-center pr-2">
                  <SpeakButton text={opt.text} label={`Play: ${opt.text}`} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {!hideHints && (
        <HintReveal
          key={exercise.id}
          hint={exercise.hint}
          label="Not sure? Get a hint"
          onReveal={() => setHintUsed(true)}
        />
      )}
      <Button
        className="min-h-12 w-full touch-manipulation"
        size="lg"
        disabled={selected === null || disabled}
        onClick={() => {
          if (selected === null) return;
          const correct =
            displayOptions[selected]?.originalIndex === exercise.correctIndex;
          setResult(correct ? "correct" : "wrong");
          onSubmit(correct, hintUsed ? "unsure" : "certain", { hintUsed });
        }}
      >
        Check
      </Button>
    </div>
  );
}

export function TapChipsView({
  exercise,
  disabled,
  onSubmit,
}: CommonProps & { exercise: TapChipsExercise }) {
  const [built, setBuilt] = useState<string[]>([]);
  const [bank, setBank] = useState<string[]>([]);
  const [nearMissUsed, setNearMissUsed] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    from: number;
    startX: number;
    startY: number;
    dragging: boolean;
  } | null>(null);
  const remaining = useMemo(() => {
    const used = [...built];
    return bank.filter((chip) => {
      const idx = used.indexOf(chip);
      if (idx === -1) return true;
      used.splice(idx, 1);
      return false;
    });
  }, [built, bank]);

  useEffect(() => {
    // Content authors chips as correctOrder + distractors. Shuffle on every load.
    const items = [...exercise.chips];
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    setBank(items);
    setBuilt([]);
    setNearMissUsed(false);
    setDragIndex(null);
    dragRef.current = null;
  }, [exercise.id, exercise.chips]);

  const phrase = exercise.correctOrder.join(" ");
  const builtPhrase = built.join(" ");

  const nearestBuiltIndex = (clientX: number, clientY: number): number => {
    const row = rowRef.current;
    if (!row) return 0;
    const chips = [
      ...row.querySelectorAll("[data-chip-index]"),
    ] as HTMLElement[];
    let best = 0;
    let bestDist = Infinity;
    chips.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const dx = clientX - (r.left + r.width / 2);
      const dy = clientY - (r.top + r.height / 2);
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    return best;
  };

  const onBuiltPointerDown = (
    e: PointerEvent<HTMLButtonElement>,
    i: number
  ) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      from: i,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
    };
  };

  const onBuiltPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || disabled) return;
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (!d.dragging && dist > 10) {
      d.dragging = true;
      setDragIndex(d.from);
    }
    if (!d.dragging) return;
    const to = nearestBuiltIndex(e.clientX, e.clientY);
    if (to === d.from) return;
    setBuilt((b) => {
      const next = [...b];
      const [item] = next.splice(d.from, 1);
      next.splice(to, 0, item);
      d.from = to;
      return next;
    });
    setDragIndex(to);
  };

  const onBuiltPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDragIndex(null);
    if (!d || disabled) return;
    if (!d.dragging) {
      setBuilt((b) => b.filter((_, idx) => idx !== d.from));
    }
  };

  const check = () => {
    const ok = chipSequencesMatch(built, exercise.correctOrder);
    if (ok) {
      const usedNearMiss = nearMissUsed;
      setNearMissUsed(false);
      onSubmit(true, undefined, { nearMiss: usedNearMiss });
      return;
    }
    if (!nearMissUsed && isChipNearMiss(built, exercise.correctOrder)) {
      setNearMissUsed(true);
      return;
    }
    onSubmit(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2">
        <span className="text-xs font-medium text-slate-400">Hear target</span>
        <SpeakButton text={phrase} label={`Play: ${phrase}`} />
      </div>
      <div className="min-h-[64px] rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-3">
        <div ref={rowRef} className="flex flex-wrap gap-2">
          {built.length === 0 && (
            <span className="text-sm text-slate-400">
              Tap chips to build — drag to rearrange
            </span>
          )}
          {built.map((chip, i) => (
            <button
              key={`${chip}-${i}`}
              type="button"
              data-chip-index={i}
              disabled={disabled}
              onPointerDown={(e) => onBuiltPointerDown(e, i)}
              onPointerMove={onBuiltPointerMove}
              onPointerUp={onBuiltPointerUp}
              onPointerCancel={onBuiltPointerUp}
              className={cn(
                "min-h-11 touch-none select-none rounded-xl border-2 border-emerald-300 bg-white px-3 py-2.5 text-sm font-bold text-emerald-800",
                dragIndex === i && "opacity-60 ring-2 ring-emerald-400"
              )}
            >
              {chip}
            </button>
          ))}
        </div>
        {built.length > 0 ? (
          <p className="mt-2 text-[11px] text-slate-400">
            Drag to rearrange · tap to remove
          </p>
        ) : null}
        {built.length > 0 && (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              aria-label={`Play: ${builtPhrase}`}
              onClick={() => void playPhraseOrWords(built)}
              className="flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-emerald-700 hover:bg-emerald-50"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {remaining.map((chip, i) => (
          <button
            key={`${chip}-r-${i}`}
            type="button"
            disabled={disabled}
            onClick={() => {
              setBuilt((b) => [...b, chip]);
              // Hear each word as it lands. Baked clips only — never TTS.
              void playBakedClip(chip);
            }}
            className="min-h-11 touch-manipulation rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-800 hover:border-emerald-300"
          >
            {chip}
          </button>
        ))}
      </div>
      {nearMissUsed && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <p className="font-semibold">Close, but not quite.</p>
          <p className="mt-0.5 text-amber-800/90">
            Check your chips or try again.
          </p>
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="secondary"
          className="min-h-12 flex-1 touch-manipulation"
          disabled={disabled || built.length === 0}
          onClick={() => setBuilt([])}
        >
          Clear
        </Button>
        <Button
          className="min-h-12 flex-[2] touch-manipulation"
          size="lg"
          disabled={disabled || built.length === 0}
          onClick={check}
        >
          {nearMissUsed ? "Check again" : "Check"}
        </Button>
      </div>
    </div>
  );
}

export function TranslateView({
  exercise,
  disabled,
  hideHints,
  onSubmit,
}: CommonProps & { exercise: TranslateExercise }) {
  const [value, setValue] = useState("");
  const [nearMissUsed, setNearMissUsed] = useState(false);
  // Opened the hint this attempt → a correct answer counts as "unsure" for SRS.
  const [hintUsed, setHintUsed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const toEnglish = exercise.direction === "es-en";

  useEffect(() => {
    setValue("");
    setNearMissUsed(false);
    setHintUsed(false);
  }, [exercise.id]);

  const check = () => {
    const ok = exercise.acceptedAnswers.some((a) => typedAnswerMatches(a, value));
    if (ok) {
      const usedNearMiss = nearMissUsed;
      setNearMissUsed(false);
      onSubmit(true, hintUsed ? "unsure" : "certain", {
        nearMiss: usedNearMiss,
        hintUsed,
      });
      return;
    }
    if (!nearMissUsed && isNearMissIgnoringSubjectPronouns(value, exercise.acceptedAnswers)) {
      setNearMissUsed(true);
      return;
    }
    onSubmit(false, undefined, { hintUsed });
  };

  return (
    <div className="space-y-4">
      {!hideHints && (
        <HintReveal key={exercise.id} hint={exercise.hint} onReveal={() => setHintUsed(true)} />
      )}
      <input
        ref={inputRef}
        type="text"
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && value.trim() && !disabled) check();
        }}
        placeholder={toEnglish ? "Type in English…" : "Type in Spanish…"}
        className="h-14 w-full max-w-full rounded-2xl border-2 border-slate-200 px-4 text-lg font-medium outline-none focus:border-emerald-400"
        autoCapitalize="off"
        autoCorrect="off"
      />
      {!toEnglish && (
        <>
          <AccentBar
            inputRef={inputRef}
            value={value}
            onChange={setValue}
            disabled={disabled}
          />
          <p className="text-xs text-slate-500">
            Accents are optional (e.g. perdón = perdon).
          </p>
        </>
      )}
      {nearMissUsed && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <p className="font-semibold">Close, but not quite.</p>
          <p className="mt-0.5 text-amber-800/90">
            Check spelling or try again.
          </p>
        </div>
      )}
      <Button
        className="min-h-12 w-full touch-manipulation"
        size="lg"
        disabled={disabled || !value.trim()}
        onClick={check}
      >
        {nearMissUsed ? "Check again" : "Check"}
      </Button>
    </div>
  );
}

export function ListeningChooseView({
  exercise,
  disabled,
  hideHints,
  onSubmit,
}: CommonProps & { exercise: ListeningChooseExercise }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<AnswerResult>(null);
  const [hintUsed, setHintUsed] = useState(false);
  const [showVoiceTip, setShowVoiceTip] = useState(false);
  const [displayOptions, setDisplayOptions] = useState<
    { text: string; originalIndex: number }[]
  >([]);
  const hasMp3 = Boolean(exercise.audioSrc);
  const rate = useLessonStore((s) => s.playbackRate);
  const setRate = useLessonStore((s) => s.setPlaybackRate);

  useEffect(() => {
    const items = exercise.options.map((text, originalIndex) => ({
      text,
      originalIndex,
    }));
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    setDisplayOptions(items);
    setSelected(null);
    setResult(null);
    setHintUsed(false);
  }, [exercise.id, exercise.options]);

  // Desktop keyboard shortcuts: 1–4 select option, Enter checks.
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key >= "1" && e.key <= "9") {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < displayOptions.length) {
          e.preventDefault();
          setSelected(idx);
        }
      } else if (e.key === "Enter" && selected !== null) {
        e.preventDefault();
        const correct =
          displayOptions[selected]?.originalIndex === exercise.correctIndex;
        setResult(correct ? "correct" : "wrong");
        onSubmit(correct, hintUsed ? "unsure" : "certain", { hintUsed });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, displayOptions, exercise.correctIndex, hintUsed, onSubmit, selected]);

  useEffect(() => {
    if (hasMp3) {
      setShowVoiceTip(false);
      return;
    }
    let cancelled = false;
    void hasSpanishVoice().then((ok) => {
      if (!cancelled) setShowVoiceTip(!ok);
    });
    return () => {
      cancelled = true;
    };
  }, [hasMp3]);

  const playAudio = (at: PlaybackRate = rate) => {
    // Always resolve baked Neural2 first (audioSrc / slug); browser TTS only if missing.
    playSpanishAudio(exercise.audioText, exercise.audioSrc, "f", at);
  };

  // Mid-clip change restarts from the top at the new speed (no mid-stream jump).
  const changeRate = (next: PlaybackRate) => {
    setRate(next);
    if (isSpanishAudioPlaying()) playAudio(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-2 rounded-3xl border border-violet-100 bg-violet-50 px-4 py-6">
        {exercise.audioSrc ? (
          <audio src={exercise.audioSrc} preload="auto" className="hidden" />
        ) : null}
        <Button
          type="button"
          variant="soft"
          size="lg"
          disabled={disabled}
          onClick={() => playAudio()}
          className="min-h-12 touch-manipulation bg-violet-100 text-violet-900 hover:bg-violet-200"
        >
          <Volume2 className="h-5 w-5" />
          Play practice audio
        </Button>
        <SpeedToggle rate={rate} onChange={changeRate} disabled={disabled} />
        <p className="text-xs text-violet-700/80">
          {hasMp3
            ? "Spanish practice audio"
            : "Browser TTS stub · practice audio (not studio quality)"}
        </p>
        {showVoiceTip && (
          <p className="max-w-sm text-center text-[11px] leading-snug text-violet-600/90">
            Tip: install a Spanish voice pack (Windows/macOS) for clearer
            Spanish practice audio.
          </p>
        )}
      </div>
      <div className="grid gap-3">
        {displayOptions.map((opt, i) => {
          const spanish = looksSpanish(opt.text);
          return (
            <div
              key={`${opt.text}-${opt.originalIndex}`}
              className={cn(
                "flex min-h-12 items-stretch gap-1 rounded-2xl border-2 transition-all motion-reduce:transition-none",
                selected === i
                  ? (resultOptionClass(result) ??
                    "border-violet-500 bg-violet-50 text-violet-900")
                  : "border-slate-200 bg-white text-slate-800"
              )}
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => setSelected(i)}
                className="min-h-12 min-w-0 flex-1 touch-manipulation rounded-2xl px-4 py-3.5 text-left text-base font-semibold"
              >
                <span className="break-words">{stripTrailingPeriod(opt.text)}</span>
              </button>
              {spanish && (
                <div className="flex items-center pr-2">
                  <SpeakButton text={opt.text} label={`Play: ${opt.text}`} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {!hideHints && (
        <HintReveal
          key={exercise.id}
          hint={exercise.hint}
          label="Not sure? Get a hint"
          onReveal={() => setHintUsed(true)}
        />
      )}
      <Button
        className="min-h-12 w-full touch-manipulation"
        size="lg"
        disabled={selected === null || disabled}
        onClick={() => {
          if (selected === null) return;
          const correct =
            displayOptions[selected]?.originalIndex === exercise.correctIndex;
          setResult(correct ? "correct" : "wrong");
          onSubmit(correct, hintUsed ? "unsure" : "certain", { hintUsed });
        }}
      >
        Check
      </Button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          stopSpanishAudio();
          onSubmit(false, undefined, { skipped: true });
        }}
        className="min-h-11 w-full touch-manipulation text-center text-sm font-semibold text-slate-500 hover:text-emerald-700 disabled:opacity-50"
      >
        Can&apos;t listen now? Skip
      </button>
    </div>
  );
}


export function MatchPairsView({
  exercise,
  disabled,
  onSubmit,
}: CommonProps & { exercise: MatchPairsExercise }) {
  const leftItems = useMemo(
    () => exercise.pairs.map((p, i) => ({ id: i, text: p.left })),
    [exercise.pairs]
  );
  const rightItems = useMemo(() => {
    const items = exercise.pairs.map((p, i) => ({ id: i, text: p.right }));
    // Stable shuffle by pairing text length hash so SSR/client match less critical — shuffle once on mount
    return items;
  }, [exercise.pairs]);
  const [leftOrder, setLeftOrder] = useState<number[]>([]);
  const [rightOrder, setRightOrder] = useState<number[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [wrongFlash, setWrongFlash] = useState<number | null>(null);
  // Which pair landed most recently, so only that pair pops (not every done tile).
  const [justMatched, setJustMatched] = useState<number | null>(null);
  // Emoji pairs put the picture on the left and the Spanish on the right, so
  // the speaker button follows the Spanish rather than the column.
  const emojiMode = exercise.pairMode === "emoji-es";
  // Replaying a finished lesson: the seeded layout below would come back
  // identical, so positions get a fresh shuffle instead of being memorable.
  const lessonId = useLessonStore((s) => s.lessonId);
  const replay = useUserStore((s) =>
    lessonId ? s.user.completedLessonIds.includes(lessonId) : false
  );

  useEffect(() => {
    const ids = exercise.pairs.map((_, i) => i);
    // Fisher–Yates with seeded-ish shuffle from pair texts for variety
    let seed = exercise.pairs.reduce((a, p) => a + p.left.length * 7 + p.right.length, exercise.id.length);
    const shuffle = (source: number[]) => {
      const arr = [...source];
      for (let i = arr.length - 1; i > 0; i--) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const j = replay ? Math.floor(Math.random() * (i + 1)) : seed % (i + 1);
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };
    setRightOrder(shuffle(ids));
    setLeftOrder(replay ? shuffle(ids) : ids);
    setMatched(new Set());
    setJustMatched(null);
    setSelectedLeft(null);
  }, [exercise.id, exercise.pairs, replay]);

  const tryMatch = (rightId: number) => {
    if (disabled || matched.has(rightId) || selectedLeft === null) return;
    if (selectedLeft === rightId) {
      const next = new Set(matched);
      next.add(rightId);
      setMatched(next);
      setJustMatched(rightId);
      setSelectedLeft(null);
      // The last pair stacks the pair tick with the lesson's correct chime.
      playMatchChime();
      if (next.size === exercise.pairs.length) {
        onSubmit(true);
      }
    } else {
      playWrongTone();
      setWrongFlash(rightId);
      setTimeout(() => setWrongFlash(null), 450);
      setSelectedLeft(null);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        {emojiMode
          ? "Tap a picture, then the Spanish word for it."
          : "Tap a Spanish word, then its English match."}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          {leftOrder.map((id) => {
            const item = leftItems.find((l) => l.id === id)!;
            const done = matched.has(item.id);
            return (
              <button
                key={`L-${item.id}`}
                type="button"
                disabled={disabled || done}
                onClick={() => !done && setSelectedLeft(item.id)}
                className={cn(
                  "flex min-h-12 w-full touch-manipulation items-center justify-between gap-2 rounded-2xl border-2 px-3 py-3 text-left text-sm font-semibold transition-colors motion-reduce:transition-none",
                  done
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : selectedLeft === item.id
                      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-white text-slate-800",
                  done && justMatched === item.id && "animate-pop"
                )}
              >
                <span
                  className={cn(
                    "min-w-0 break-words",
                    emojiMode && "w-full text-center text-3xl leading-none"
                  )}
                >
                  {item.text}
                </span>
                {!emojiMode && looksSpanish(item.text) && (
                  <SpeakButton text={item.text} label={`Play: ${item.text}`} />
                )}
              </button>
            );
          })}
        </div>
        <div className="space-y-2">
          {rightOrder.map((id) => {
            const item = rightItems.find((r) => r.id === id)!;
            const done = matched.has(id);
            return (
              <button
                key={`R-${id}`}
                type="button"
                disabled={disabled || done || selectedLeft === null}
                onClick={() => tryMatch(id)}
                className={cn(
                  "flex min-h-12 w-full touch-manipulation items-center justify-between gap-2 rounded-2xl border-2 px-3 py-3 text-left text-sm font-semibold transition-colors motion-reduce:transition-none",
                  done
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : wrongFlash === id
                      ? "border-rose-400 bg-rose-50 text-rose-800 animate-flash"
                      : "border-slate-200 bg-white text-slate-800",
                  done && justMatched === id && "animate-pop"
                )}
              >
                <span className="min-w-0 break-words">{item.text}</span>
                {emojiMode && looksSpanish(item.text) && (
                  <SpeakButton text={item.text} label={`Play: ${item.text}`} />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function FillBlankView({
  exercise,
  disabled,
  hideHints,
  onSubmit,
}: CommonProps & { exercise: FillBlankExercise | ClozeExercise }) {
  const [value, setValue] = useState("");
  const [nearMissUsed, setNearMissUsed] = useState(false);
  // Opened the hint this attempt → a correct answer counts as "unsure" for SRS.
  const [hintUsed, setHintUsed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const parts = exercise.template.split("___");
  const isCloze = exercise.type === "cloze";
  const cloze = isCloze ? (exercise as ClozeExercise) : null;
  const fill = !isCloze ? (exercise as FillBlankExercise) : null;
  const englishPrompt = fill?.englishPrompt ?? cloze?.englishPrompt;
  const audioText = fill?.audioText ?? cloze?.audioText;
  const audioSrc = fill?.audioSrc ?? cloze?.audioSrc;
  const rate = useLessonStore((s) => s.playbackRate);
  const setRate = useLessonStore((s) => s.setPlaybackRate);

  const playAudio = (at: PlaybackRate = rate) => {
    if (!audioText) return;
    playSpanishAudio(audioText, audioSrc ?? audioSrcFor(audioText, "f"), "f", at);
  };
  const changeRate = (next: PlaybackRate) => {
    setRate(next);
    if (isSpanishAudioPlaying()) playAudio(next);
  };

  useEffect(() => {
    setValue("");
    setNearMissUsed(false);
    setHintUsed(false);
  }, [exercise.id]);

  const check = () => {
    const ok = exercise.acceptedAnswers.some((a) => answersMatch(a, value));
    if (ok) {
      const usedNearMiss = nearMissUsed;
      setNearMissUsed(false);
      onSubmit(true, hintUsed ? "unsure" : "certain", {
        nearMiss: usedNearMiss,
        hintUsed,
      });
      return;
    }
    if (!nearMissUsed && isNearMiss(value, exercise.acceptedAnswers)) {
      setNearMissUsed(true);
      return;
    }
    onSubmit(false, undefined, { hintUsed });
  };

  return (
    <div className="space-y-4">
      {isCloze && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-violet-800">
            {cloze?.storyLabel ?? "From the story"}
          </span>
        </div>
      )}
      {englishPrompt ? (
        <p className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3 text-base font-semibold text-emerald-950">
          {englishPrompt}
        </p>
      ) : null}
      {audioText ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <SpeedToggle rate={rate} onChange={changeRate} disabled={disabled} className="min-h-10" />
          <Button
            type="button"
            variant="soft"
            size="sm"
            className="min-h-10 touch-manipulation"
            disabled={disabled}
            onClick={() => playAudio()}
          >
            <Volume2 className="h-4 w-4" />
            Play practice audio
          </Button>
        </div>
      ) : null}
      <div
        className={
          isCloze
            ? "rounded-2xl border border-violet-100 bg-violet-50/80 px-4 py-4 text-base font-medium leading-relaxed text-slate-800"
            : "rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-base font-medium leading-relaxed text-slate-800"
        }
      >
        {parts[0]}
        <span className="mx-1 inline-block min-w-[5rem] border-b-2 border-emerald-400 px-1 text-emerald-700">
          {value || "…"}
        </span>
        {parts.slice(1).join("___")}
      </div>
      {!hideHints && (
        <HintReveal key={exercise.id} hint={hintFor(exercise)} onReveal={() => setHintUsed(true)} />
      )}
      <input
        ref={inputRef}
        type="text"
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && value.trim() && !disabled) check();
        }}
        placeholder="Type the missing Spanish…"
        className="h-12 w-full rounded-2xl border-2 border-slate-200 px-4 text-base outline-none focus:border-emerald-400"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />
      <AccentBar
        inputRef={inputRef}
        value={value}
        onChange={setValue}
        disabled={disabled}
      />
      {nearMissUsed && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <p className="font-semibold">Close, but not quite.</p>
          <p className="mt-0.5 text-amber-800/90">
            Check spelling or try again.
          </p>
        </div>
      )}
      <Button
        className="min-h-12 w-full touch-manipulation"
        size="lg"
        disabled={!value.trim() || disabled}
        onClick={check}
      >
        {nearMissUsed ? "Check again" : "Check"}
      </Button>
    </div>
  );
}




export function DictationView({
  exercise,
  disabled,
  hideHints,
  onSubmit,
}: CommonProps & { exercise: DictationExercise }) {
  const [value, setValue] = useState("");
  const [nearMissUsed, setNearMissUsed] = useState(false);
  // Opened the hint this attempt → a correct answer counts as "unsure" for SRS.
  const [hintUsed, setHintUsed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const voice: AudioVoice = "f";
  const src = exercise.audioSrc ?? audioSrcFor(exercise.audioText, voice);
  const rate = useLessonStore((s) => s.playbackRate);
  const setRate = useLessonStore((s) => s.setPlaybackRate);

  useEffect(() => {
    setValue("");
    setNearMissUsed(false);
    setHintUsed(false);
  }, [exercise.id]);

  const play = (at: PlaybackRate = rate) => {
    if (disabled) return;
    playSpanishAudio(exercise.audioText, src, voice, at);
  };
  const changeRate = (next: PlaybackRate) => {
    setRate(next);
    if (isSpanishAudioPlaying()) play(next);
  };

  const check = () => {
    const ok = exercise.acceptedAnswers.some((a) => answersMatch(a, value));
    if (ok) {
      const usedNearMiss = nearMissUsed;
      setNearMissUsed(false);
      onSubmit(true, hintUsed ? "unsure" : "certain", {
        nearMiss: usedNearMiss,
        hintUsed,
      });
      return;
    }
    if (!nearMissUsed && isNearMiss(value, exercise.acceptedAnswers)) {
      setNearMissUsed(true);
      return;
    }
    onSubmit(false, undefined, { hintUsed });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-2 rounded-3xl border border-violet-100 bg-violet-50/80 px-4 py-5">
        <Button
          type="button"
          variant="soft"
          size="lg"
          disabled={disabled}
          onClick={() => play()}
          className="min-h-14 w-full max-w-xs touch-manipulation bg-violet-600 text-base font-bold text-white hover:bg-violet-700"
        >
          <Volume2 className="h-6 w-6" />
          Play line
        </Button>
        <SpeedToggle rate={rate} onChange={changeRate} disabled={disabled} />
        <p className="text-xs text-violet-700/80">Spanish practice audio — type exactly what you hear</p>
      </div>
      {!hideHints && (
        <HintReveal key={exercise.id} hint={exercise.hint} onReveal={() => setHintUsed(true)} />
      )}
      <input
        ref={inputRef}
        type="text"
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && value.trim() && !disabled) check();
        }}
        placeholder="Type what you heard…"
        className="h-14 w-full max-w-full rounded-2xl border-2 border-slate-200 px-4 text-lg font-medium outline-none focus:border-emerald-400"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
      />
      <AccentBar
        inputRef={inputRef}
        value={value}
        onChange={setValue}
        disabled={disabled}
      />
      <p className="text-xs text-slate-500">
        Accents are optional. Replay as many times as you need.
      </p>
      {nearMissUsed && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <p className="font-semibold">Close, but not quite.</p>
          <p className="mt-0.5 text-amber-800/90">
            Check a word or two, then try again.
          </p>
        </div>
      )}
      <Button
        className="min-h-12 w-full touch-manipulation"
        size="lg"
        disabled={disabled || !value.trim()}
        onClick={check}
      >
        {nearMissUsed ? "Check again" : "Check"}
      </Button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          stopSpanishAudio();
          onSubmit(false, undefined, { skipped: true });
        }}
        className="min-h-11 w-full touch-manipulation text-center text-sm font-semibold text-slate-500 hover:text-emerald-700 disabled:opacity-50"
      >
        Can&apos;t listen now? Skip
      </button>
    </div>
  );
}

export function ConjugateView({
  exercise,
  disabled,
  hideHints,
  onSubmit,
}: CommonProps & { exercise: ConjugateExercise }) {
  const [value, setValue] = useState("");
  const [nearMissUsed, setNearMissUsed] = useState(false);
  // Opened the hint this attempt → a correct answer counts as "unsure" for SRS.
  const [hintUsed, setHintUsed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Set when the soft retry was a real form of the verb (wrong tense/person)
  // rather than a typo, so the message can say which.
  const [conjugateMiss, setConjugateMiss] = useState<ConjugateMiss | null>(null);
  const forms = useMemo(
    () => verbFormsFor(exercise.infinitive, exercise.wordCardIds),
    [exercise.infinitive, exercise.wordCardIds]
  );

  useEffect(() => {
    setValue("");
    setNearMissUsed(false);
    setConjugateMiss(null);
    setHintUsed(false);
  }, [exercise.id]);

  const check = () => {
    const ok = exercise.acceptedAnswers.some((a) => typedAnswerMatches(a, value));
    if (ok) {
      const usedNearMiss = nearMissUsed;
      setNearMissUsed(false);
      onSubmit(true, hintUsed ? "unsure" : "certain", {
        nearMiss: usedNearMiss,
        hintUsed,
      });
      return;
    }
    if (!nearMissUsed) {
      const miss = isConjugateNearMiss(value, exercise, forms);
      if (miss) {
        setConjugateMiss(miss);
        setNearMissUsed(true);
        return;
      }
      if (isNearMissIgnoringSubjectPronouns(value, exercise.acceptedAnswers)) {
        setNearMissUsed(true);
        return;
      }
    }
    onSubmit(false, undefined, { hintUsed });
  };

  const missTitle = conjugateMiss
    ? conjugateMiss.kind === "tense"
      ? "Close — right verb, wrong tense."
      : conjugateMiss.kind === "person"
        ? "Close — right verb and tense, wrong person."
        : "Close — right verb, but a different tense and person."
    : "Close, but not quite.";
  const missDetail = conjugateMiss
    ? conjugateMiss.kind === "tense"
      ? `That's the ${conjugateMiss.tense.toLowerCase()} form — try the ${exercise.tense.toLowerCase()}.`
      : conjugateMiss.kind === "person"
        ? `That's the ${describeConjugatePerson(conjugateMiss.person, exercise.pronoun)} form — try ${exercise.pronoun}.`
        : `That's ${describeConjugatePerson(conjugateMiss.person, exercise.pronoun)} in the ${conjugateMiss.tense.toLowerCase()} — try ${exercise.pronoun} in the ${exercise.tense.toLowerCase()}.`
    : "Check the ending, then try again.";

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-emerald-100 bg-emerald-50/70 px-4 py-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
          {exercise.tense}
        </p>
        <p className="mt-1 text-lg font-extrabold text-slate-900">
          <span className="text-emerald-700">{exercise.pronoun}</span>
          <span className="mx-2 text-slate-300">+</span>
          <span>{exercise.infinitive}</span>
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Type the conjugated form for this person.
        </p>
      </div>
      {!hideHints && (
        <HintReveal key={exercise.id} hint={hintFor(exercise)} onReveal={() => setHintUsed(true)} />
      )}
      <input
        ref={inputRef}
        type="text"
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && value.trim() && !disabled) check();
        }}
        placeholder="Type the form…"
        className="h-14 w-full max-w-full rounded-2xl border-2 border-slate-200 px-4 text-lg font-medium outline-none focus:border-emerald-400"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
      />
      <AccentBar
        inputRef={inputRef}
        value={value}
        onChange={setValue}
        disabled={disabled}
      />
      <p className="text-xs text-slate-500">Accents are optional.</p>
      {nearMissUsed && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <p className="font-semibold">{missTitle}</p>
          <p className="mt-0.5 text-amber-800/90">{missDetail}</p>
        </div>
      )}
      <Button
        className="min-h-12 w-full touch-manipulation"
        size="lg"
        disabled={disabled || !value.trim()}
        onClick={check}
      >
        {nearMissUsed ? "Check again" : "Check"}
      </Button>
    </div>
  );
}

export function SpotErrorView({
  exercise,
  disabled,
  hideHints,
  onSubmit,
}: CommonProps & { exercise: SpotErrorExercise }) {
  const [pickedToken, setPickedToken] = useState<number | null>(null);
  const [pickedOption, setPickedOption] = useState<number | null>(null);
  const [hintUsed, setHintUsed] = useState(false);
  const [displayOptions, setDisplayOptions] = useState<
    { text: string; originalIndex: number }[]
  >([]);

  useEffect(() => {
    const items = exercise.options.map((text, originalIndex) => ({
      text,
      originalIndex,
    }));
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    setDisplayOptions(items);
    setPickedToken(null);
    setPickedOption(null);
    setHintUsed(false);
  }, [exercise.id, exercise.options]);

  const check = () => {
    if (pickedToken === null || pickedOption === null) return;
    const tokenOk = pickedToken === exercise.errorIndex;
    const optionOk =
      displayOptions[pickedOption]?.originalIndex === exercise.correctOptionIndex;
    onSubmit(tokenOk && optionOk, hintUsed ? "unsure" : "certain", { hintUsed });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border-2 border-slate-200 bg-slate-50 p-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          1. Tap the word that doesn&apos;t fit
        </p>
        <div className="flex flex-wrap gap-2">
          {exercise.tokens.map((tok, i) => (
            <button
              key={`${tok}-${i}`}
              type="button"
              disabled={disabled}
              onClick={() => setPickedToken(i)}
              className={cn(
                "min-h-11 touch-manipulation rounded-xl border-2 px-3 py-2 text-base font-bold transition-colors",
                pickedToken === i
                  ? "border-amber-500 bg-amber-50 text-amber-900 shadow-xs"
                  : "border-slate-200 bg-white text-slate-800 hover:border-emerald-300"
              )}
            >
              {tok}
            </button>
          ))}
        </div>
      </div>

      {pickedToken !== null && (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            2. Replace “{exercise.tokens[pickedToken]}” with:
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {displayOptions.map((opt, i) => (
              <button
                key={`${opt.text}-${opt.originalIndex}`}
                type="button"
                disabled={disabled}
                onClick={() => setPickedOption(i)}
                className={cn(
                  "min-h-12 touch-manipulation rounded-2xl border-2 px-3 py-2.5 text-center text-base font-bold transition-colors",
                  pickedOption === i
                    ? "border-emerald-500 bg-emerald-50 text-emerald-900 shadow-xs"
                    : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"
                )}
              >
                {opt.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {!hideHints && (
        <HintReveal
          key={exercise.id}
          hint={exercise.hint}
          label="Not sure? Get a hint"
          onReveal={() => setHintUsed(true)}
        />
      )}

      <Button
        className="min-h-12 w-full touch-manipulation"
        size="lg"
        disabled={disabled || pickedToken === null || pickedOption === null}
        onClick={check}
      >
        Check
      </Button>
    </div>
  );
}

export function ExerciseRenderer({
  exercise,
  disabled,
  hideHints,
  onSubmit,
}: {
  exercise: Exercise;
  disabled?: boolean;
  hideHints?: boolean;
  onSubmit: (
    correct: boolean,
    confidence?: AnswerConfidence,
    detail?: SubmitDetail
  ) => void;
}) {
  switch (exercise.type) {
    case "teach":
      return null;
    case "select":
      return (
        <SelectView
          exercise={exercise}
          disabled={disabled}
          hideHints={hideHints}
          onSubmit={onSubmit}
        />
      );
    case "situational-choose":
      return (
        <SelectView
          exercise={exercise}
          disabled={disabled}
          hideHints={hideHints}
          onSubmit={onSubmit}
        />
      );
    case "tap-chips":
      return (
        <TapChipsView
          exercise={exercise}
          disabled={disabled}
          onSubmit={onSubmit}
        />
      );
    case "translate":
      return (
        <TranslateView
          exercise={exercise}
          disabled={disabled}
          hideHints={hideHints}
          onSubmit={onSubmit}
        />
      );
    case "listening-choose":
      return (
        <ListeningChooseView
          exercise={exercise}
          disabled={disabled}
          hideHints={hideHints}
          onSubmit={onSubmit}
        />
      );
    case "match-pairs":
      return (
        <MatchPairsView
          exercise={exercise}
          disabled={disabled}
          onSubmit={onSubmit}
        />
      );
    case "fill-blank":
    case "cloze":
      return (
        <FillBlankView
          exercise={exercise}
          disabled={disabled}
          hideHints={hideHints}
          onSubmit={onSubmit}
        />
      );
    case "story-listen":
      return (
        <StoryListenView
          exercise={exercise}
          disabled={disabled}
          onSubmit={onSubmit}
        />
      );
    case "dictation":
      return (
        <DictationView
          exercise={exercise}
          disabled={disabled}
          hideHints={hideHints}
          onSubmit={onSubmit}
        />
      );
    case "dialogue":
      return (
        <DialogueView
          exercise={exercise}
          disabled={disabled}
          onSubmit={onSubmit}
        />
      );
    case "conjugate":
      return (
        <ConjugateView
          exercise={exercise}
          disabled={disabled}
          hideHints={hideHints}
          onSubmit={onSubmit}
        />
      );
    case "spot-error":
      return (
        <SpotErrorView
          exercise={exercise}
          disabled={disabled}
          hideHints={hideHints}
          onSubmit={onSubmit}
        />
      );
    default:
      return null;
  }
}
