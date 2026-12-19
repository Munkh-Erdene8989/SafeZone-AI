"use client";

import { ClipboardEvent, KeyboardEvent, useRef } from "react";

function onlyDigits(value: string, length: number, stripCountryCode = false) {
  let digits = value.replace(/\D/g, "");
  if (stripCountryCode && digits.startsWith("976") && digits.length > length) {
    digits = digits.slice(3);
  }
  return digits.slice(0, length);
}

export function DigitBoxes({
  length,
  value,
  onChange,
  label,
  autoComplete,
  prefix,
  stripCountryCode = false,
}: {
  length: number;
  value: string;
  onChange: (value: string) => void;
  label: string;
  autoComplete?: string;
  prefix?: string;
  stripCountryCode?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const digits = onlyDigits(value, length, stripCountryCode);
  const activeIndex = Math.min(digits.length, length - 1);

  function commit(next: string) {
    onChange(onlyDigits(next, length, stripCountryCode));
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    commit(event.clipboardData.getData("text"));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits) {
      event.preventDefault();
    }
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex items-center gap-2">
        {prefix && (
          <span className="grid min-h-14 shrink-0 place-items-center rounded-2xl border border-line bg-soft px-3 text-sm font-semibold text-muted">
            {prefix}
          </span>
        )}
        <div
          className="relative min-h-14 flex-1 cursor-text"
          onClick={() => inputRef.current?.focus()}
        >
          <input
            ref={inputRef}
            className="absolute inset-0 z-10 h-full w-full cursor-text bg-transparent text-transparent caret-transparent outline-none"
            inputMode="numeric"
            autoComplete={autoComplete}
            maxLength={stripCountryCode ? 16 : length}
            value={digits}
            aria-label={label}
            onPaste={onPaste}
            onKeyDown={onKeyDown}
            onChange={(event) => commit(event.target.value)}
          />
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}
            aria-hidden
          >
            {Array.from({ length }, (_, index) => {
              const filled = Boolean(digits[index]);
              const active = index === activeIndex;
              return (
                <span
                  key={index}
                  className={`grid min-h-14 place-items-center rounded-2xl border text-lg font-semibold ${
                    active ? "border-accent bg-accent/10 text-ink ring-2 ring-accent/30" : "border-line bg-bg text-ink"
                  } ${filled ? "" : "text-muted"}`}
                >
                  {digits[index] || ""}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </fieldset>
  );
}
