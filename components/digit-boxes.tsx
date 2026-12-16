"use client";

import { ClipboardEvent, KeyboardEvent, useRef } from "react";

export function DigitBoxes({
  length,
  value,
  onChange,
  label,
  autoComplete,
}: {
  length: number;
  value: string;
  onChange: (value: string) => void;
  label: string;
  autoComplete?: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = value.replace(/\D/g, "").slice(0, length).split("");

  function setDigit(index: number, digit: string) {
    const next = Array.from({ length }, (_, i) => digits[i] || "");
    next[index] = digit;
    onChange(next.join("").slice(0, length));
  }

  function onKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      event.preventDefault();
      if (digits[index]) {
        setDigit(index, "");
        return;
      }
      if (index > 0) {
        setDigit(index - 1, "");
        refs.current[index - 1]?.focus();
      }
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) {
      refs.current[index - 1]?.focus();
    }
    if (event.key === "ArrowRight" && index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    onChange(pasted);
    refs.current[Math.min(pasted.length, length - 1)]?.focus();
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}>
        {Array.from({ length }, (_, index) => (
          <input
            key={index}
            ref={(node) => {
              refs.current[index] = node;
            }}
            className="min-h-12 w-full rounded-2xl border border-line bg-bg text-center text-lg font-semibold text-ink outline-none ring-accent/40 focus:ring-2"
            inputMode="numeric"
            autoComplete={index === 0 ? autoComplete : "off"}
            maxLength={1}
            value={digits[index] || ""}
            aria-label={`${label} ${index + 1}`}
            onPaste={onPaste}
            onKeyDown={(event) => onKeyDown(index, event)}
            onChange={(event) => {
              const digit = event.target.value.replace(/\D/g, "").slice(-1);
              setDigit(index, digit);
              if (digit && index < length - 1) refs.current[index + 1]?.focus();
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}
