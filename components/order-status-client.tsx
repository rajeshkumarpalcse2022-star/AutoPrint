"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock3,
  FileCheck2,
  Printer,
  ReceiptText,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import {
  AppHeader,
  ErrorAlert,
  SecondaryButton,
  Spinner,
  SuccessTick,
  SuccessToast,
} from "@/components/ui";
import { apiRequest, ApiClientError } from "@/lib/client-api";
import { formatINR } from "@/lib/pricing";
import type { CustomerOrder } from "@/lib/print-types";

type OrderStatusClientProps = {
  orderId: string;
};

type OrderStatusResponse = {
  order: CustomerOrder;
};

const terminalPrintStates = new Set(["done", "failed"]);

export function OrderStatusClient({ orderId }: OrderStatusClientProps) {
  const { t } = useLanguage();
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const messageForError = useCallback(
    (unknownError: unknown): string => {
      if (unknownError instanceof ApiClientError) {
        if (unknownError.code === "NETWORK_ERROR") return t("error.network");
        const key = `error.${unknownError.code}`;
        const translated = t(key);
        if (translated !== key) return translated;
        return unknownError.message || t("error.generic");
      }
      return t("error.generic");
    },
    [t],
  );

  useEffect(() => {
    let cancelled = false;
    let timeout: number | undefined;

    async function loadStatus(initial = false) {
      try {
        const response = await apiRequest<OrderStatusResponse>(`/api/orders/${orderId}/status`);
        if (cancelled) return;
        setOrder(response.order);
        setFatalError(null);
        if (initial) setLoading(false);

        const isTerminal =
          response.order.paymentStatus === "failed" ||
          terminalPrintStates.has(response.order.printStatus);

        if (!isTerminal) {
          timeout = window.setTimeout(() => void loadStatus(false), 3000);
        }
      } catch (statusError) {
        if (cancelled) return;
        if (initial) {
          setFatalError(messageForError(statusError));
          setLoading(false);
        } else if (statusError instanceof ApiClientError && statusError.status === 401) {
          setFatalError(messageForError(statusError));
        } else {
          timeout = window.setTimeout(() => void loadStatus(false), 5000);
        }
      }
    }

    void loadStatus(true);

    return () => {
      cancelled = true;
      if (timeout) window.clearTimeout(timeout);
    };
  }, [orderId, messageForError]);

  async function deleteFile() {
    if (!order || deleting) return;
    setDeleting(true);
    setActionError(null);
    setNotice(null);

    try {
      await apiRequest(`/api/orders/${orderId}/file`, { method: "DELETE" });
      setOrder({
        ...order,
        fileDeleted: true,
        canDeleteFile: false,
      });
      setNotice(t("order.deleted"));
    } catch (deleteError) {
      setActionError(messageForError(deleteError));
    } finally {
      setDeleting(false);
    }
  }

  function refreshStatus() {
    setActionError(null);
    setLoading(true);
    apiRequest<OrderStatusResponse>(`/api/orders/${orderId}/status`)
      .then((response) => {
        setOrder(response.order);
        setFatalError(null);
      })
      .catch((statusError) => setFatalError(messageForError(statusError)))
      .finally(() => setLoading(false));
  }

  if (loading && !order) {
    return (
      <div className="min-h-dvh">
        <AppHeader />
        <div className="mx-auto flex min-h-[60dvh] max-w-lg flex-col items-center justify-center gap-3 px-4">
          <Spinner className="h-8 w-8 text-brand-600" />
          <p className="text-sm font-semibold text-slate-500">{t("common.loading")}</p>
        </div>
      </div>
    );
  }

  if (fatalError || !order) {
    return (
      <div className="min-h-dvh">
        <AppHeader />
        <main className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6">
          <div className="rounded-3xl border border-slate-100 bg-white p-6 text-center shadow-soft">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-500">
              <AlertTriangle className="h-7 w-7" aria-hidden />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-slate-900">{t("order.notFound")}</h1>
            <p className="mt-2 text-sm font-medium leading-6 text-slate-500">
              {fatalError ?? t("order.sessionExpired")}
            </p>
            <Link href="/" className="mt-5 inline-flex">
              <SecondaryButton>{t("order.newPrint")}</SecondaryButton>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const status = getStatusPresentation(order, t);
  const showTick = order.paymentStatus === "paid" && order.printStatus !== "failed";
  const showFailure = order.printStatus === "failed" || order.paymentStatus === "failed";

  return (
    <div className="min-h-dvh">
      <AppHeader />
      <main className="mx-auto w-full max-w-lg px-4 pb-14 pt-6 sm:px-6">
        <div className="animate-fade-up text-center">
          {showFailure ? (
            <div className="mx-auto grid h-[88px] w-[88px] place-items-center rounded-full bg-red-50 text-red-500">
              <AlertTriangle className="h-11 w-11" aria-hidden />
            </div>
          ) : showTick ? (
            <div className="mx-auto w-fit">
              <SuccessTick />
            </div>
          ) : (
            <div className="mx-auto grid h-[88px] w-[88px] place-items-center rounded-full bg-brand-50 text-brand-600">
              <Spinner className="h-9 w-9" />
            </div>
          )}

          <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            {order.paymentStatus === "paid" ? t("order.thankYou") : t("order.liveStatus")}
          </p>
          <h1 className="mt-2 text-[30px] font-extrabold leading-tight tracking-[-0.035em] text-slate-950">
            {status.title}
          </h1>
          <p className="mx-auto mt-2 max-w-[34ch] text-sm font-medium leading-6 text-slate-500">
            {status.hint}
          </p>
        </div>

        <div className="mt-6 rounded-3xl border border-slate-100 bg-white p-5 shadow-soft animate-fade-up">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <span className={`grid h-8 w-8 place-items-center rounded-xl ${status.iconClass}`}>
                <status.icon className="h-4 w-4" aria-hidden />
              </span>
              {t("order.liveStatus")}
            </div>
            <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${status.badgeClass}`}>
              {status.badge}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <StatusStep label={t("order.paymentPending")} done={order.paymentStatus === "paid"} active={order.paymentStatus === "pending"} />
            <StatusStep
              label={t("order.printing")}
              done={order.printStatus === "done"}
              active={order.paymentStatus === "paid" && order.printStatus !== "done" && order.printStatus !== "failed"}
            />
            <StatusStep label={t("order.done")} done={order.printStatus === "done"} active={false} />
          </div>

          {order.paymentStatus === "pending" && (
            <button
              type="button"
              onClick={refreshStatus}
              className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-brand-700 transition hover:bg-brand-50"
            >
              <ReceiptText className="h-4 w-4" aria-hidden />
              {t("payment.checkAgain")}
            </button>
          )}
        </div>

        {notice && (
          <div className="mt-4">
            <SuccessToast message={notice} />
          </div>
        )}
        {actionError && (
          <div className="mt-4">
            <ErrorAlert message={actionError} onDismiss={() => setActionError(null)} />
          </div>
        )}

        <div className="mt-4 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm animate-fade-up">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <FileCheck2 className="h-5 w-5 shrink-0 text-brand-600" aria-hidden />
              <h2 className="truncate text-sm font-extrabold text-slate-900">{order.fileName}</h2>
            </div>
            <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">
              {formatINR(order.amount)}
            </span>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            <DetailRow label={t("order.number")} value={order.orderId} mono />
            <DetailRow label={t("order.pages")} value={`${order.pagesToPrint} / ${order.totalPages}`} />
            <DetailRow label={t("order.copies")} value={String(order.copies)} />
            <DetailRow label={t("order.paper")} value={order.paperSize} />
            <DetailRow
              label={t("order.sides")}
              value={order.duplex ? t("order.bothSides") : t("order.singleSide")}
            />
            <DetailRow label={t("order.color")} value={order.color ? t("order.color") : t("order.bw")} />
          </div>

          {order.refundFlagged && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              {t("order.refund")}
            </p>
          )}
        </div>

        {!order.fileDeleted ? (
          <div className="mt-5 animate-fade-up">
            <button
              type="button"
              onClick={() => void deleteFile()}
              disabled={!order.canDeleteFile || deleting}
              className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-5 text-base font-extrabold text-red-700 transition hover:bg-red-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
            >
              {deleting ? <Spinner className="h-5 w-5" /> : <Trash2 className="h-5 w-5" aria-hidden />}
              {deleting ? t("order.deleting") : t("order.deleteFile")}
            </button>
            <p className="mt-2 text-center text-xs font-medium text-slate-400">
              {order.canDeleteFile ? t("order.deleteHint") : t("order.deleteAfterPrint")}
            </p>
          </div>
        ) : (
          <div className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-slate-100 px-4 py-3.5 text-sm font-bold text-slate-500">
            <Check className="h-5 w-5 text-brand-600" aria-hidden />
            {t("order.fileDeleted")}
          </div>
        )}

        <div className="mt-5 flex justify-center">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold text-brand-700 transition hover:bg-brand-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
          >
            {t("order.newPrint")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </main>
    </div>
  );
}

function getStatusPresentation(
  order: CustomerOrder,
  t: (key: string) => string,
): {
  title: string;
  hint: string;
  badge: string;
  icon: typeof Clock3;
  iconClass: string;
  badgeClass: string;
} {
  if (order.paymentStatus === "pending") {
    return {
      title: t("order.waiting"),
      hint: t("order.paymentPendingHint"),
      badge: t("order.paymentPending"),
      icon: Clock3,
      iconClass: "bg-amber-50 text-amber-600",
      badgeClass: "bg-amber-50 text-amber-700",
    };
  }

  if (order.paymentStatus === "failed") {
    return {
      title: t("order.paymentFailed"),
      hint: t("order.paymentFailedHint"),
      badge: t("order.paymentFailed"),
      icon: AlertTriangle,
      iconClass: "bg-red-50 text-red-600",
      badgeClass: "bg-red-50 text-red-700",
    };
  }

  if (order.printStatus === "done") {
    return {
      title: t("order.done"),
      hint: t("order.doneHint"),
      badge: t("order.done"),
      icon: Check,
      iconClass: "bg-brand-50 text-brand-700",
      badgeClass: "bg-brand-50 text-brand-700",
    };
  }

  if (order.printStatus === "failed") {
    return {
      title: t("order.failed"),
      hint: t("order.failedHint"),
      badge: t("order.failed"),
      icon: AlertTriangle,
      iconClass: "bg-red-50 text-red-600",
      badgeClass: "bg-red-50 text-red-700",
    };
  }

  if (order.printStatus === "printing") {
    return {
      title: t("order.printing"),
      hint: t("order.printingHint"),
      badge: t("order.printing"),
      icon: Printer,
      iconClass: "bg-brand-50 text-brand-700",
      badgeClass: "bg-brand-50 text-brand-700",
    };
  }

  return {
    title: t("order.waiting"),
    hint: t("order.waitingHint"),
    badge: t("order.waiting"),
    icon: Clock3,
    iconClass: "bg-amber-50 text-amber-600",
    badgeClass: "bg-amber-50 text-amber-700",
  };
}

function StatusStep({ label, done, active }: { label: string; done: boolean; active: boolean }) {
  return (
    <div
      className={`flex items-center gap-1.5 rounded-xl px-2 py-2 text-[10px] font-bold ${
        done ? "bg-brand-50 text-brand-700" : active ? "bg-slate-100 text-slate-700" : "bg-slate-50 text-slate-400"
      }`}
    >
      <span
        className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${
          done ? "bg-brand-600 text-white" : active ? "bg-slate-300 text-white" : "bg-slate-200 text-white"
        }`}
      >
        {done ? <Check className="h-2.5 w-2.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-white/80" />}
      </span>
      <span className="truncate">{label}</span>
    </div>
  );
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 text-sm">
      <span className="font-medium text-slate-400">{label}</span>
      <span className={`font-bold text-slate-800 ${mono ? "font-mono text-xs" : ""}`}>{value}</span>
    </div>
  );
}
