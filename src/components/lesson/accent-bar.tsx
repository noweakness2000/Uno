"use client";

import type { RefObject } from "react";

const SPANISH_CHARS = ["á", "é", "í", "ó", "ú", "ü", "ñ", "¿", "¡"] as const;

interface AccentBarProps {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}

/**
 * Compact Spanish character helper bar. Accents remain optional in grading,
 * but learners can tap these anytime to practice real Spanish spelling.
 */
export function AccentBar({
  inputRef,
  value,
  onChange,
  disabled,
}: AccentBarProps) {
  const insert = (ch: string) => {
    if (disabled) return;
    const el = inputRef.current;
    if (el && el.selectionStart !== null && el.selectionEnd !== null) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = value.slice(0, start) + ch + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + ch.length, start + ch.length);
      });
      return;
    }
    onChange(value + ch);
    el?.focus();
  };

  return (
    <div
      role="group"
      aria-label="Spanish accent characters"
      className="flex flex-wrap gap-1.5"
    >
      {SPANISH_CHARS.map((ch) => (
        <button
          key={ch}
          type="button"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insert(ch)}
          className="flex h-9 min-w-9 touch-manipulation items-center justify-center rounded-xl border border-slate-200 bg-white px-2 text-sm font-bold text-slate-700 shadow-2xs transition-colors hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 active:scale-95 disabled:opacity-40"
        >
          {ch}
        </button>
      ))}
    </div>
  );
}
