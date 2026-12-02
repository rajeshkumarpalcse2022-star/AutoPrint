"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Layers,
  Palette,
  Printer,
  ScrollText,
} from "lucide-react";
import { CopyStepper, SegmentedChoice } from "@/components/choice";
import { FilePreview } from "@/components/file-preview";
import { useLanguage } from "@/components/language-provider";
import { ErrorAlert, Spinner } from "@/components/ui";
import { formatINR } from "@/lib/pricing";
import type { Availability, PrintOptions, Quote } from "@/lib/print-types";
import type { UploadedFileInfo } from "@/lib/upload-client";

type OptionsScreenProps = {
  upload: UploadedFileInfo;
  previewUrl: string | null;
  availability: Availability;
  options: PrintOptions;
  onOptionsChange: (options: PrintOptions) => void;
  quote: Quote | null;
  quoteLoading: boolean;
  quoteError: string | null;
  rangeError: string | null;
  onBack: () => void;
  onContinue: () => void;
};

export function OptionsScreen({
  upload,
  previewUrl,
  availability,
  options,
  onOptionsChange,
  quote,
  quoteLoading,
  quoteError,
  rangeError,
  onBack,
  onContinue,
}: OptionsScreenProps) {
  const { t } = useLanguage();
  const hasPrinterChoice = availability.paperSizes.length > 0 && (availability.blackWhite || availability.color);
  const canContinue = Boolean(quote && !quoteLoading && !quoteError && !rangeError && quote.minPayable);

  function update(patch: Partial<PrintOptions>) {
    onOptionsChange({ ...options, ...patch });
  }

  const colorOptions: Array<{ value: boolean; label: string; hint?: string }> = [];
  if (availability.blackWhite) {
    colorOptions.push({ value: false, label: t("options.bw") });
  }
  if (availability.color) {
    colorOptions.push({ value: true, label: t("options.colorLabel") });
  }

  const totalDisplay = quote ? formatINR(quote.amount) : "—";
  const secondary = quote
    ? `${quote.pagesToPrint} ${quote.pagesToPrint === 1 ? t("common.page") : t("common.pages")} × ${options.copies} ${
        options.copies === 1 ? t("common.copy") : t("common.copies")
      }`
    : quoteLoading
      ? t("options.quoteLoading")
      : quoteError
        ? quoteError
        : rangeError
          ? rangeError
          : "";

  return (
    <>
      <main className="mx-auto w-full max-w-lg px-4 pb-36 pt-4 sm:px-6 sm:pt-6">
        <button
          type="button"
          onClick={onBack}
          className="mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-100"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {t("common.back")}
        </button>

        <div className="animate-fade-up">
          <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-600">
            <span>{t("common.step")} 2</span>
            <span className="h-1 w-1 rounded-full bg-brand-300" />
            <span>{t("common.of")} 4</span>
          </div>
          <h1 className="text-[28px] font-extrabold tracking-[-0.03em] text-slate-950">
            {t("options.title")}
          </h1>
          <p className="mt-1.5 text-sm font-medium leading-6 text-slate-500">{t("options.subtitle")}</p>
        </div>

        <div className="mt-5 animate-fade-up" style={{ animationDelay: "50ms" }}>
          <FilePreview
            previewUrl={previewUrl}
            fileFormat={upload.fileFormat}
            fileName={upload.fileName}
            totalPages={upload.totalPages}
            emptyLabel={t("options.previewUnavailable")}
          />
        </div>

        {!hasPrinterChoice && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm font-medium leading-6 text-amber-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            {t("options.noPrinters")}
          </div>
        )}

        <div className="mt-5 space-y-5">
          {availability.paperSizes.length > 0 && (
            <section className="animate-fade-up" style={{ animationDelay: "80ms" }}>
              <SectionTitle icon={<ScrollText className="h-4 w-4" />} title={t("options.paperSize")} />
              <SegmentedChoice
                ariaLabel={t("options.paperSize")}
                value={options.paperSize}
                onChange={(paperSize) => update({ paperSize })}
                options={availability.paperSizes.map((size) => ({
                  value: size,
                  label: size,
                  hint: size === "A4" ? "210 × 297 mm" : "297 × 420 mm",
                }))}
                columns={availability.paperSizes.length === 1 ? 1 : 2}
              />
            </section>
          )}

          {colorOptions.length > 0 && (
            <section className="animate-fade-up" style={{ animationDelay: "110ms" }}>
              <SectionTitle icon={<Palette className="h-4 w-4" />} title={t("options.color")} />
              <SegmentedChoice
                ariaLabel={t("options.color")}
                value={options.color}
                onChange={(color) => update({ color })}
                options={colorOptions}
                columns={colorOptions.length === 1 ? 1 : 2}
              />
            </section>
          )}

          <section className="animate-fade-up" style={{ animationDelay: "140ms" }}>
            <SectionTitle icon={<Layers className="h-4 w-4" />} title={t("options.pages")} />
            <SegmentedChoice
              ariaLabel={t("options.pages")}
              value={options.pagesMode}
              onChange={(pagesMode) => update({ pagesMode })}
              options={[
                { value: "all", label: t("options.allPages") },
                { value: "custom", label: t("options.customRange") },
              ]}
            />
          </section>

          <section className="animate-fade-up" style={{ animationDelay: "155ms" }}>
            <div className="mb-2.5 text-sm font-bold text-slate-800">{t("options.copies")}</div>
            <CopyStepper
              value={options.copies}
              onChange={(copies) => update({ copies })}
              decreaseLabel="Decrease copies"
              increaseLabel="Increase copies"
            />
          </section>

          {options.pagesMode === "custom" && (
            <section className="animate-fade-up rounded-2xl border border-slate-200 bg-white p-4">
              <label htmlFor="page-range" className="mb-2 block text-sm font-bold text-slate-800">
                {t("options.customRange")}
              </label>
              <input
                id="page-range"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={options.pageRange}
                onChange={(event) => update({ pageRange: event.target.value })}
                placeholder={t("options.rangePlaceholder")}
                aria-invalid={Boolean(rangeError)}
                aria-describedby="page-range-help"
                className={`h-12 w-full rounded-xl border bg-white px-4 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-300 focus:ring-4 ${
                  rangeError
                    ? "border-red-300 focus:border-red-400 focus:ring-red-100"
                    : "border-slate-200 focus:border-brand-500 focus:ring-brand-100"
                }`}
              />
              <p
                id="page-range-help"
                className={`mt-2 text-xs font-medium ${rangeError ? "text-red-600" : "text-slate-400"}`}
              >
                {rangeError ?? t("options.rangeHint", { total: upload.totalPages })}
              </p>
            </section>
          )}

          {availability.duplex && (
            <section className="animate-fade-up" style={{ animationDelay: "170ms" }}>
              <SectionTitle icon={<Printer className="h-4 w-4" />} title={t("options.sides")} />
              <SegmentedChoice
                ariaLabel={t("options.sides")}
                value={options.duplex}
                onChange={(duplex) => update({ duplex })}
                options={[
                  { value: false, label: t("options.singleSide") },
                  { value: true, label: t("options.bothSides"), hint: t("options.bothSidesHint") },
                ]}
              />
            </section>
          )}

          {quote && (
            <div className="flex items-center justify-between rounded-2xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800">
              <span>{t("options.printPages", { pages: quote.pagesToPrint })}</span>
              <span className="tabular-nums">{formatINR(quote.amount)}</span>
            </div>
          )}

          {quoteError && !quoteLoading && <ErrorAlert message={quoteError} />}
          {quote && !quote.minPayable && !quoteError && (
            <ErrorAlert message={t("options.minPayment")} />
          )}
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-100 bg-white/95 shadow-[0_-12px_40px_rgba(15,23,42,0.08)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-lg items-center gap-3 px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t("common.total")}
            </div>
            <div className="flex items-baseline gap-2">
              {quoteLoading ? (
                <span className="inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-slate-500">
                  <Spinner className="h-4 w-4" />
                  {t("options.quoteLoading")}
                </span>
              ) : (
                <span className="text-[22px] font-extrabold tracking-tight text-slate-950 tabular-nums">
                  {totalDisplay}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] font-medium text-slate-400">{secondary}</p>
          </div>
          <button
            type="button"
            onClick={onContinue}
            disabled={!canContinue}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-brand-600 px-4 text-sm font-extrabold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-200 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
          >
            {t("common.next")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    </>
  );
}

function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-slate-800">
      <span className="text-brand-600" aria-hidden>
        {icon}
      </span>
      {title}
    </div>
  );
}
