"use client";

import {
  ArrowLeft,
  CheckCircle2,
  LockKeyhole,
  QrCode,
  ReceiptText,
  Smartphone,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { ErrorAlert, Spinner } from "@/components/ui";
import { formatINR } from "@/lib/pricing";
import type { PrintOptions, Quote } from "@/lib/print-types";
import type { UploadedFileInfo } from "@/lib/upload-client";

export type PaymentUiState = "idle" | "creating" | "waiting" | "checking" | "failed" | "confirmed";

type PaymentScreenProps = {
  upload: UploadedFileInfo;
  options: PrintOptions;
  quote: Quote;
  paymentState: PaymentUiState;
  paymentError: string | null;
  mockMode?: boolean;
  onPay: () => void;
  onCheckAgain: () => void;
  onBack: () => void;
};

export function PaymentScreen({
  upload,
  options,
  quote,
  paymentState,
  paymentError,
  mockMode = false,
  onPay,
  onCheckAgain,
  onBack,
}: PaymentScreenProps) {
  const { t } = useLanguage();
  const busy = paymentState === "creating" || paymentState === "waiting" || paymentState === "checking";
  const payLabel =
    paymentState === "creating"
      ? t("common.loading")
      : paymentState === "waiting"
        ? t("payment.opening")
        : paymentState === "checking"
          ? t("payment.checking")
          : mockMode
            ? t("payment.testPayButton", { amount: formatINR(quote.amount) })
            : t("payment.payButton", { amount: formatINR(quote.amount) });

  return (
    <>
      <main className="mx-auto w-full max-w-lg px-4 pb-36 pt-4 sm:px-6 sm:pt-6">
        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          className="mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-100 disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {t("common.back")}
        </button>

        <div className="animate-fade-up">
          <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-600">
            <span>{t("common.step")} 3</span>
            <span className="h-1 w-1 rounded-full bg-brand-300" />
            <span>{t("common.of")} 4</span>
          </div>
          <h1 className="text-[28px] font-extrabold tracking-[-0.03em] text-slate-950">
            {t("payment.title")}
          </h1>
          <p className="mt-1.5 text-sm font-medium leading-6 text-slate-500">{t("payment.subtitle")}</p>
        </div>

        <div className="mt-5 overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-soft animate-fade-up">
          <div className="bg-gradient-to-br from-brand-600 to-brand-700 px-5 py-6 text-white">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-brand-100">
                {t("common.total")}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
                <LockKeyhole className="h-3 w-3" aria-hidden />
                {mockMode ? t("payment.testMode") : "UPI"}
              </span>
            </div>
            <div className="mt-1 text-[42px] font-extrabold leading-none tracking-tight tabular-nums">
              {formatINR(quote.amount)}
            </div>
            <p className="mt-2 text-sm font-medium text-brand-100">
              {quote.pagesToPrint} {quote.pagesToPrint === 1 ? t("common.page") : t("common.pages")} ×{" "}
              {options.copies} {options.copies === 1 ? t("common.copy") : t("common.copies")}
            </p>
          </div>

          <div className="divide-y divide-slate-100 px-5 py-2">
            <SummaryRow label={t("order.filename")} value={upload.fileName} truncate />
            <SummaryRow
              label={t("order.pages")}
              value={`${quote.pagesToPrint}`}
            />
            <SummaryRow label={t("options.paperSize")} value={options.paperSize} />
            <SummaryRow
              label={t("options.color")}
              value={options.color ? t("order.color") : t("order.bw")}
            />
            <SummaryRow
              label={t("order.sides")}
              value={options.duplex ? t("order.bothSides") : t("order.singleSide")}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {["GPay", "PhonePe", "Paytm"].map((app) => (
            <div
              key={app}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-100 bg-white px-2 text-[11px] font-bold text-slate-500"
            >
              <Smartphone className="h-3.5 w-3.5 text-brand-600" aria-hidden />
              {app}
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-start gap-3 rounded-2xl bg-slate-50 px-4 py-3">
          <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden />
          <div className="space-y-1">
            <p className="text-xs font-medium leading-5 text-slate-500">
              {mockMode ? t("payment.testNote") : t("payment.secure")}
            </p>
            {!mockMode && (
              <p className="text-xs font-medium leading-5 text-slate-400">{t("payment.qrNote")}</p>
            )}
          </div>
        </div>

        {paymentError && (
          <div className="mt-4">
            <ErrorAlert message={paymentError} />
          </div>
        )}

        {paymentState === "failed" && (
          <button
            type="button"
            onClick={onCheckAgain}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-brand-700 transition hover:bg-brand-50"
          >
            <ReceiptText className="h-4 w-4" aria-hidden />
            {t("payment.checkAgain")}
          </button>
        )}

        {paymentState === "waiting" && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            {t("payment.pending")}
          </div>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-100 bg-white/95 shadow-[0_-12px_40px_rgba(15,23,42,0.08)] backdrop-blur-xl">
        <div className="mx-auto w-full max-w-lg px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
          <button
            type="button"
            onClick={onPay}
            disabled={busy}
            aria-live="polite"
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-5 text-base font-extrabold text-white shadow-sm shadow-brand-600/25 transition hover:bg-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-200 active:scale-[0.99] disabled:bg-brand-500 disabled:text-white"
          >
            {busy && <Spinner className="h-5 w-5" />}
            {payLabel}
          </button>
          <p className="mt-2 text-center text-[11px] font-medium text-slate-400">
            {mockMode ? t("payment.testNote") : t("payment.upiNote")}
          </p>
        </div>
      </div>
    </>
  );
}

function SummaryRow({
  label,
  value,
  truncate = false,
}: {
  label: string;
  value: string;
  truncate?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 text-sm">
      <span className="shrink-0 font-medium text-slate-400">{label}</span>
      <span className={`font-bold text-slate-800 ${truncate ? "max-w-[62%] truncate" : ""}`}>{value}</span>
    </div>
  );
}
