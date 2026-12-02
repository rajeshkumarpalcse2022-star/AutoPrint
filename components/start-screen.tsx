"use client";

import { Camera, FileUp, Lock, ScanLine, ShieldCheck, UploadCloud } from "lucide-react";
import { useRef } from "react";
import { useLanguage } from "@/components/language-provider";
import { ErrorAlert, ProgressBar, Spinner } from "@/components/ui";

type StartScreenProps = {
  onSelectFile: (file: File) => void;
  uploading: boolean;
  uploadPercent: number;
  processingFile: boolean;
  error: string | null;
  onDismissError: () => void;
};

export function StartScreen({
  onSelectFile,
  uploading,
  uploadPercent,
  processingFile,
  error,
  onDismissError,
}: StartScreenProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  function handleFileInput(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onSelectFile(file);
  }

  const busy = uploading || processingFile;

  return (
    <main className="mx-auto w-full max-w-lg px-4 pb-14 pt-7 sm:px-6 sm:pt-10">
      <section className="animate-fade-up">
        <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700">
          <ScanLine className="h-3.5 w-3.5" aria-hidden />
          {t("start.eyebrow")}
        </p>
        <h1 className="text-[32px] font-extrabold leading-[1.12] tracking-[-0.035em] text-slate-950 sm:text-[38px]">
          {t("start.title")}
        </h1>
        <p className="mt-3 max-w-[34ch] text-[15px] font-medium leading-6 text-slate-500 sm:text-base">
          {t("start.subtitle")}
        </p>
      </section>

      {error && (
        <div className="mt-5 animate-fade-up">
          <ErrorAlert message={error} onDismiss={onDismissError} />
        </div>
      )}

      <section className="mt-6 animate-fade-up" style={{ animationDelay: "60ms" }}>
        <div className="relative overflow-hidden rounded-[30px] border-2 border-dashed border-brand-200 bg-gradient-to-b from-brand-50/80 via-white to-white p-5 shadow-soft sm:p-7">
          <div
            className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand-100/70 blur-2xl"
            aria-hidden
          />
          <div className="relative">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-brand-600 text-white shadow-lg shadow-brand-600/20">
              {busy ? <Spinner className="h-7 w-7" /> : <UploadCloud className="h-7 w-7" aria-hidden />}
            </div>

            <div className="mt-4 text-center">
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
                {t("start.uploadTitle")}
              </h2>
              <p className="mt-1.5 text-sm font-medium text-slate-500">{t("start.uploadHint")}</p>
            </div>

            {busy ? (
              <div className="mt-6 rounded-2xl border border-brand-100 bg-white p-4" aria-live="polite">
                <div className="mb-2.5 flex items-center justify-between gap-3 text-sm font-semibold text-slate-700">
                  <span>{processingFile ? t("start.checking") : t("start.uploading")}</span>
                  {uploading && <span className="tabular-nums text-brand-700">{uploadPercent}%</span>}
                </div>
                <ProgressBar value={processingFile ? 96 : uploadPercent} />
                <p className="mt-2 text-xs font-medium text-slate-400">
                  {processingFile ? t("common.loading") : t("start.uploadPercent", { percent: uploadPercent })}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-6 flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-brand-600 px-5 text-base font-extrabold text-white shadow-sm shadow-brand-600/25 transition hover:bg-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-200 active:scale-[0.99]"
              >
                <FileUp className="h-5 w-5" aria-hidden />
                {t("start.uploadButton")}
              </button>
            )}

            <div className="my-4 flex items-center gap-3 text-[11px] font-bold uppercase tracking-widest text-slate-300">
              <span className="h-px flex-1 bg-slate-200" />
              {t("start.or")}
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={busy}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:border-brand-200 hover:bg-brand-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-100 disabled:opacity-50"
            >
              <Camera className="h-5 w-5 text-brand-600" aria-hidden />
              {t("start.cameraButton")}
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          className="sr-only"
          onChange={handleFileInput}
          tabIndex={-1}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={handleFileInput}
          tabIndex={-1}
        />
      </section>

      <div className="mt-5 flex items-start gap-3 rounded-2xl bg-slate-50 px-4 py-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden />
        <p className="text-xs font-medium leading-5 text-slate-500">{t("start.privacy")}</p>
      </div>

      <section className="mt-8 animate-fade-up" style={{ animationDelay: "120ms" }}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-extrabold text-slate-900">{t("start.howTitle")}</h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-500">
            <Lock className="h-3 w-3" aria-hidden />
            {t("start.scanSoon")}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {[t("start.how1"), t("start.how2"), t("start.how3"), t("start.how4")].map((label, index) => (
            <div key={label} className="rounded-2xl border border-slate-100 bg-white p-3.5 shadow-sm">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-50 text-xs font-extrabold text-brand-700">
                {index + 1}
              </span>
              <p className="mt-2 text-[13px] font-bold leading-5 text-slate-700">{label}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
