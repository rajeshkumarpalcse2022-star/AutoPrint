"use client";

import { AlertCircle, Check, LoaderCircle, Printer, X } from "lucide-react";
import type { ReactNode } from "react";
import { LANGUAGE_OPTIONS } from "@/lib/i18n";
import { useLanguage } from "@/components/language-provider";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5" aria-label="AutoPrint">
      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-600 text-white shadow-sm shadow-brand-600/20">
        <Printer className="h-5 w-5" strokeWidth={2.2} />
      </span>
      {!compact && (
        <span className="text-[19px] font-extrabold tracking-tight text-slate-900">
          AutoPrint
        </span>
      )}
    </div>
  );
}

export function LanguageSwitcher() {
  const { language, setLanguage, t } = useLanguage();

  return (
    <label className="relative inline-flex h-11 items-center">
      <span className="sr-only">{t("language.label")}</span>
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value as typeof language)}
        className="h-11 appearance-none rounded-full border border-slate-200 bg-white py-0 pl-4 pr-9 text-sm font-semibold text-slate-700 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
      >
        {LANGUAGE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 text-slate-400" aria-hidden>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
          <path d="M5 7.5 10 12l5-4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
    </label>
  );
}

export function AppHeader({ right }: { right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] w-full max-w-5xl items-center justify-between px-4 sm:px-6">
        <BrandMark />
        <div className="flex items-center gap-2">
          {right}
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return <LoaderCircle className={`${className} animate-spin`} aria-hidden />;
}

export function ErrorAlert({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium leading-6 text-red-700"
      role="alert"
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <p className="flex-1">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-red-500 transition hover:bg-red-100"
          aria-label="Close error"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function SuccessToast({ message }: { message: string }) {
  return (
    <div
      className="flex items-center gap-2 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800"
      role="status"
    >
      <Check className="h-5 w-5" aria-hidden />
      {message}
    </div>
  );
}

export function StepPill({ step, label }: { step: number; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
      <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-[11px] text-white">
        {step}
      </span>
      {label}
    </div>
  );
}

export function PrimaryButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand-600 px-5 text-base font-bold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-200 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 text-base font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-100 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-slate-100 bg-white p-5 shadow-soft sm:p-6 ${className}`}>
      {children}
    </div>
  );
}

export function FieldLabel({
  htmlFor,
  children,
  hint,
}: {
  htmlFor?: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <label htmlFor={htmlFor} className="text-sm font-bold text-slate-800">
        {children}
      </label>
      {hint && <span className="text-xs font-medium text-slate-400">{hint}</span>}
    </div>
  );
}

export function SuccessTick({ size = 92 }: { size?: number }) {
  return (
    <div
      className="relative grid place-items-center rounded-full bg-brand-50 text-brand-600"
      style={{ width: size, height: size }}
      role="img"
      aria-label="Success"
    >
      <span className="absolute inset-0 animate-soft-pulse rounded-full bg-brand-100" aria-hidden />
      <svg
        viewBox="0 0 52 52"
        className="relative animate-tick-pop"
        width={size * 0.62}
        height={size * 0.62}
        fill="none"
        aria-hidden
      >
        <circle cx="26" cy="26" r="23" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
        <path
          d="M15 27l7.2 7L37 19"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-tick-draw"
          style={{ strokeDasharray: 60 }}
        />
      </svg>
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <div
        className="h-full rounded-full bg-brand-600 transition-all duration-500 ease-out"
        style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
      />
    </div>
  );
}
