"use client";

import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";

type SegmentedChoiceProps<T extends string | boolean> = {
  value: T;
  options: Array<{ value: T; label: string; hint?: string; icon?: ReactNode }>;
  onChange: (value: T) => void;
  columns?: 1 | 2;
  ariaLabel: string;
};

export function SegmentedChoice<T extends string | boolean>({
  value,
  options,
  onChange,
  columns = 2,
  ariaLabel,
}: SegmentedChoiceProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`grid gap-2.5 ${columns === 1 ? "grid-cols-1" : "grid-cols-2"}`}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`flex min-h-[58px] items-center gap-3 rounded-2xl border px-4 py-3 text-left transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-100 ${
              selected
                ? "border-brand-600 bg-brand-600 text-white shadow-sm shadow-brand-600/20"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            {option.icon && (
              <span className={selected ? "text-white" : "text-slate-500"} aria-hidden>
                {option.icon}
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-[15px] font-bold leading-5">{option.label}</span>
              {option.hint && (
                <span
                  className={`mt-0.5 block text-xs font-medium ${
                    selected ? "text-brand-100" : "text-slate-400"
                  }`}
                >
                  {option.hint}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

type CopyStepperProps = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  decreaseLabel: string;
  increaseLabel: string;
};

export function CopyStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  decreaseLabel,
  increaseLabel,
}: CopyStepperProps) {
  return (
    <div className="flex h-[52px] items-center justify-between rounded-2xl border border-slate-200 bg-white px-1.5">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={decreaseLabel}
        className="grid h-11 w-11 place-items-center rounded-xl text-slate-700 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-100 disabled:text-slate-300"
      >
        <Minus className="h-5 w-5" />
      </button>
      <span className="min-w-12 text-center text-lg font-extrabold tabular-nums text-slate-900" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={increaseLabel}
        className="grid h-11 w-11 place-items-center rounded-xl text-slate-700 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-100 disabled:text-slate-300"
      >
        <Plus className="h-5 w-5" />
      </button>
    </div>
  );
}
