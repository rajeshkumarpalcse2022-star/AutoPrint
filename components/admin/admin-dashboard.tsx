"use client";

import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CircleDot,
  Clock3,
  CreditCard,
  Droplets,
  FileText,
  LogOut,
  Pencil,
  Plus,
  Printer as PrinterIcon,
  RefreshCw,
  RotateCw,
  ScanLine,
  ShieldCheck,
  Trash2,
  TrendingUp,
  WalletCards,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PrinterFormModal } from "@/components/admin/printer-form-modal";
import { Modal } from "@/components/modal";
import {
  AppHeader,
  BrandMark,
  ErrorAlert,
  PrimaryButton,
  SecondaryButton,
  Spinner,
} from "@/components/ui";
import { apiRequest, ApiClientError } from "@/lib/client-api";
import type {
  AdminPrinter,
  AdminRecentOrder,
  AdminSettings,
  AdminSummary,
  DetectedPrinter,
} from "@/lib/admin-types";
import { formatINR } from "@/lib/pricing";

type PaperAction = "refill" | "correct";
type PaperDialogState = {
  printer: AdminPrinter;
  action: PaperAction;
};

function normalizePrinter(raw: Record<string, unknown>): AdminPrinter {
  return {
    id: String(raw._id ?? ""),
    name: String(raw.name ?? ""),
    systemName: String(raw.systemName ?? ""),
    color: Boolean(raw.color),
    paperSize: raw.paperSize === "A3" ? "A3" : "A4",
    duplex: raw.duplex !== false,
    rateBW: Number(raw.rateBW ?? 0),
    rateColor: Number(raw.rateColor ?? 0),
    rateDuplexExtra: Number(raw.rateDuplexExtra ?? 0),
    paperRemaining: Number(raw.paperRemaining ?? 0),
    reservedPages: Number(raw.reservedPages ?? 0),
    alertLimit: Number(raw.alertLimit ?? 10),
    active: Boolean(raw.active),
    totalPrinted: Number(raw.totalPrinted ?? 0),
    lastSeen: raw.lastSeen ? String(raw.lastSeen) : null,
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
  };
}

function messageFor(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  return "Kuch problem hui. Dobara try karo.";
}

export function AdminDashboard() {
  const router = useRouter();
  const [printers, setPrinters] = useState<AdminPrinter[]>([]);
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [printerFormOpen, setPrinterFormOpen] = useState(false);
  const [editingPrinter, setEditingPrinter] = useState<AdminPrinter | null>(null);
  const [paperDialog, setPaperDialog] = useState<PaperDialogState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminPrinter | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [autoDeleteHours, setAutoDeleteHours] = useState(24);
  const [refundBusyId, setRefundBusyId] = useState<string | null>(null);
  const [orders, setOrders] = useState<AdminRecentOrder[]>([]);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersTotalPages, setOrdersTotalPages] = useState(1);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [orderFilter, setOrderFilter] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderActionBusyId, setOrderActionBusyId] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [printersResponse, settingsResponse, summaryResponse] = await Promise.all([
          apiRequest<{ printers: Array<Record<string, unknown>> }>("/api/admin/printers"),
          apiRequest<{ settings: AdminSettings }>("/api/admin/settings"),
          apiRequest<{ summary: AdminSummary }>("/api/admin/summary"),
        ]);

        setPrinters(printersResponse.printers.map(normalizePrinter));
        setSettings(settingsResponse.settings);
        setSummary(summaryResponse.summary);
        setAutoDeleteHours(settingsResponse.settings.autoDeleteHours);
        setError(null);
      } catch (loadError) {
        if (loadError instanceof ApiClientError && loadError.status === 401) {
          router.replace("/admin/login");
          return;
        }
        setError(messageFor(loadError));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router],
  );

  useEffect(() => {
    void loadDashboard(true);
    const timer = window.setInterval(() => void loadDashboard(true), 15_000);
    return () => window.clearInterval(timer);
  }, [loadDashboard]);

  const loadOrders = useCallback(
    async (page: number, search: string, filter: string) => {
      setOrdersLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "25",
        });
        if (search.trim()) params.set("search", search.trim());
        if (filter === "paid" || filter === "pending" || filter === "failed") {
          params.set("paymentStatus", filter);
        }
        if (filter === "queued" || filter === "printing" || filter === "done") {
          params.set("printStatus", filter);
        }
        const response = await apiRequest<{
          orders: AdminRecentOrder[];
          pagination: { page: number; totalPages: number; total: number };
        }>(`/api/admin/orders?${params.toString()}`);
        setOrders(response.orders);
        setOrdersPage(response.pagination.page);
        setOrdersTotalPages(response.pagination.totalPages);
        setOrdersTotal(response.pagination.total);
      } catch (ordersError) {
        if (ordersError instanceof ApiClientError && ordersError.status === 401) {
          router.replace("/admin/login");
          return;
        }
        setError(messageFor(ordersError));
      } finally {
        setOrdersLoading(false);
      }
    },
    [router],
  );

  useEffect(() => {
    void loadOrders(1, "", "");
  }, [loadOrders]);

  async function requeueOrder(orderId: string) {
    setOrderActionBusyId(orderId);
    try {
      await apiRequest(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        json: { action: "requeue" },
      });
      showToast("Order queue me wapas bhej diya.");
      await Promise.all([loadDashboard(true), loadOrders(ordersPage, orderSearch, orderFilter)]);
    } catch (requeueError) {
      setError(messageFor(requeueError));
    } finally {
      setOrderActionBusyId(null);
    }
  }

  async function executeRefund(orderId: string) {
    setOrderActionBusyId(orderId);
    try {
      await apiRequest(`/api/admin/orders/${orderId}/refund`, { method: "POST" });
      showToast("Razorpay refund request bhej di.");
      await Promise.all([loadDashboard(true), loadOrders(ordersPage, orderSearch, orderFilter)]);
    } catch (refundExecError) {
      setError(messageFor(refundExecError));
      if (
        refundExecError instanceof ApiClientError &&
        refundExecError.code === "PAYMENT_NOT_CONFIGURED"
      ) {
        await toggleRefund(orderId, false);
      }
    } finally {
      setOrderActionBusyId(null);
    }
  }

  async function togglePrinter(printer: AdminPrinter) {
    try {
      await apiRequest(`/api/admin/printers/${printer.id}`, {
        method: "PATCH",
        json: { active: !printer.active },
      });
      showToast(printer.active ? "Printer disable ho gaya." : "Printer enable ho gaya.");
      await loadDashboard(true);
    } catch (toggleError) {
      setError(messageFor(toggleError));
    }
  }

  async function saveAutoDelete() {
    setSavingSettings(true);
    try {
      await apiRequest("/api/admin/settings", {
        method: "PATCH",
        json: { autoDeleteHours },
      });
      showToast("Auto-delete setting save ho gayi.");
      await loadDashboard(true);
    } catch (saveError) {
      setError(messageFor(saveError));
    } finally {
      setSavingSettings(false);
    }
  }

  async function toggleRefund(orderId: string, current: boolean) {
    setRefundBusyId(orderId);
    try {
      await apiRequest(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        json: { refundFlagged: !current },
      });
      showToast(!current ? "Refund ke liye flag kar diya." : "Refund flag hata diya.");
      await loadDashboard(true);
    } catch (refundError) {
      setError(messageFor(refundError));
    } finally {
      setRefundBusyId(null);
    }
  }

  async function logout() {
    await apiRequest("/api/admin/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/admin/login");
  }

  const agentOnline = settings?.agentOnline ?? summary?.agentOnline ?? false;
  const detectedPrinters: DetectedPrinter[] = settings?.detectedPrinters ?? [];
  const lowPaperPrinters = printers.filter((printer) => {
    const free = Math.max(0, printer.paperRemaining - printer.reservedPages);
    return printer.active && free <= printer.alertLimit;
  });

  if (loading) {
    return (
      <div className="min-h-dvh">
        <AppHeader />
        <div className="mx-auto flex min-h-[60dvh] max-w-6xl items-center justify-center">
          <div className="flex items-center gap-3 text-sm font-semibold text-slate-500">
            <Spinner className="h-6 w-6 text-brand-600" />
            Dashboard load ho raha hai...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandMark />
            <span className="rounded-full bg-slate-900 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
              Admin
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold sm:inline-flex ${
                agentOnline ? "bg-brand-50 text-brand-700" : "bg-red-50 text-red-700"
              }`}
            >
              {agentOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {agentOnline ? "Agent online" : "Agent offline"}
            </span>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="grid h-11 w-11 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-100"
              aria-label="Refresh dashboard"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-slate-500 transition hover:bg-red-50 hover:text-red-600 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-100"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">AutoPrint control</p>
            <h1 className="mt-1 text-[28px] font-extrabold tracking-[-0.035em] text-slate-950">
              Aaj ka shop dashboard
            </h1>
            <p className="mt-1 text-sm font-medium text-slate-500">
              Printer, paper aur payments ek hi jagah.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
            <span className={`grid h-2.5 w-2.5 place-items-center rounded-full ${agentOnline ? "bg-brand-500" : "bg-red-500"}`} />
            {agentOnline
              ? `Agent online${settings?.agentLastSeen ? ` · ${relativeTime(settings.agentLastSeen)}` : ""}`
              : "Print Agent offline hai"}
          </div>
        </div>

        {error && (
          <div className="mt-4">
            <ErrorAlert message={error} onDismiss={() => setError(null)} />
          </div>
        )}
        {toast && (
          <div className="mt-4 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800">
            {toast}
          </div>
        )}

        {lowPaperPrinters.length > 0 && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <span>
              {lowPaperPrinters.length} printer me paper low hai:{" "}
              {lowPaperPrinters.map((printer) => printer.name).join(", ")}. Refill karo.
            </span>
          </div>
        )}

        <nav className="mt-5 flex flex-wrap gap-2 pb-1" aria-label="Dashboard sections">
          <AnchorChip href="#printers" label="Printers" />
          <AnchorChip href="#setup" label="Setup" />
          <AnchorChip href="#summary" label="Aaj ka summary" />
        </nav>

        <section id="printers" className="scroll-mt-24 pt-6">
          <SectionHeading
            eyebrow="1 · Printer status"
            title="Printer status"
            action={
              <button
                type="button"
                onClick={() => {
                  setEditingPrinter(null);
                  setPrinterFormOpen(true);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-extrabold text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-200"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Add Printer
              </button>
            }
          />

          {printers.length === 0 ? (
            <EmptyCard
              icon={<PrinterIcon className="h-7 w-7" />}
              title="Abhi koi printer add nahi hai"
              text="Print Agent online karo, phir detected Windows printer ko setup me add karo."
            />
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {printers.map((printer) => (
                <PrinterCard
                  key={printer.id}
                  printer={printer}
                  onRefill={() => setPaperDialog({ printer, action: "refill" })}
                  onCorrect={() => setPaperDialog({ printer, action: "correct" })}
                  onEdit={() => {
                    setEditingPrinter(printer);
                    setPrinterFormOpen(true);
                  }}
                  onToggle={() => void togglePrinter(printer)}
                  onDelete={() => setDeleteTarget(printer)}
                  agentOnline={agentOnline}
                />
              ))}
            </div>
          )}
        </section>

        <section id="setup" className="scroll-mt-24 pt-10">
          <SectionHeading eyebrow="2 · One-time setup" title="Shop setup" />
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Print Agent</h3>
                  <p className="mt-1 text-sm font-medium leading-5 text-slate-500">
                    Shop PC par chalta hai aur paid jobs silently print karta hai.
                  </p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-extrabold ${
                    agentOnline ? "bg-brand-50 text-brand-700" : "bg-red-50 text-red-700"
                  }`}
                >
                  {agentOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  {agentOnline ? "Online" : "Offline"}
                </span>
              </div>

              <div className="mt-4 rounded-2xl bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Detected printers
                  </span>
                  <span className="text-xs font-extrabold text-slate-600">
                    {detectedPrinters.length}
                  </span>
                </div>
                {detectedPrinters.length === 0 ? (
                  <p className="mt-2 text-sm font-medium text-slate-400">
                    Agent online hone par Windows printers yahan dikhenge.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {detectedPrinters.map((detected) => (
                      <li
                        key={detected.systemName}
                        className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-slate-700"
                      >
                        <PrinterIcon className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{detected.name}</span>
                        <span className="shrink-0 text-[10px] font-bold text-slate-400">
                          {detected.portName || detected.systemName}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {settings?.agentLastSeen && (
                <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Clock3 className="h-3.5 w-3.5" aria-hidden />
                  Last heartbeat: {relativeTime(settings.agentLastSeen)}
                </p>
              )}
            </div>

            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft">
              <h3 className="text-base font-extrabold text-slate-900">Privacy & payments</h3>
              <p className="mt-1 text-sm font-medium leading-5 text-slate-500">
                Secrets sirf server ke .env me rehte hain. Yahan status dikhta hai.
              </p>

              <div className="mt-4 space-y-2">
                <StatusLine
                  icon={<CreditCard className="h-4 w-4" />}
                  label="Razorpay"
                  ok={Boolean(settings?.razorpayConfigured)}
                  okText="Configured"
                  badText="Missing .env"
                />
                <StatusLine
                  icon={<ShieldCheck className="h-4 w-4" />}
                  label="Cloudinary"
                  ok={Boolean(settings?.cloudinaryConfigured)}
                  okText="Private upload ready"
                  badText="Missing .env"
                />
                <StatusLine
                  icon={<WalletCards className="h-4 w-4" />}
                  label="Payment"
                  ok={Boolean(settings?.razorpayConfigured)}
                  okText="Razorpay checkout"
                  badText="Test/mock mode ON"
                />
              </div>

              <div className="mt-4">
                <label htmlFor="auto-delete" className="mb-2 block text-sm font-bold text-slate-800">
                  Auto-delete files
                </label>
                <div className="flex gap-2">
                  <select
                    id="auto-delete"
                    value={autoDeleteHours}
                    onChange={(event) => setAutoDeleteHours(Number(event.target.value))}
                    className="h-12 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-base font-semibold text-slate-900 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                  >
                    <option value={1}>1 hour</option>
                    <option value={6}>6 hours</option>
                    <option value={24}>24 hours</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void saveAutoDelete()}
                    disabled={savingSettings}
                    className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-extrabold text-white transition hover:bg-brand-700 disabled:opacity-60"
                  >
                    {savingSettings ? <Spinner className="h-4 w-4" /> : "Save"}
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-start gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3">
                <ScanLine className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden />
                <div>
                  <p className="text-sm font-bold text-slate-500">Scanner integration</p>
                  <p className="text-xs font-medium leading-5 text-slate-400">
                    Placeholder ready. Scanner support jald add hoga.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="summary" className="scroll-mt-24 pt-10">
          <SectionHeading eyebrow="3 · Today's summary" title="Aaj ka hisaab" />
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric
              icon={<CheckCircle2 className="h-5 w-5" />}
              label="Prints done"
              value={String(summary?.ordersDone ?? 0)}
              hint={`${summary?.pagesPrinted ?? 0} pages`}
              tone="green"
            />
            <Metric
              icon={<Banknote className="h-5 w-5" />}
              label="Income"
              value={formatINR((summary?.incomePaise ?? 0) / 100)}
              hint="Paid orders"
              tone="green"
            />
            <Metric
              icon={<AlertTriangle className="h-5 w-5" />}
              label="Failed jobs"
              value={String(summary?.failedJobs ?? 0)}
              hint="Refund check karo"
              tone={summary?.failedJobs ? "red" : "gray"}
            />
            <Metric
              icon={<RotateCw className="h-5 w-5" />}
              label="In queue"
              value={String(summary?.pendingJobs ?? 0)}
              hint="Paid, printing pending"
              tone="amber"
            />
          </div>

          <div className="mt-4 overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-soft">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-extrabold text-slate-900">Recent orders</h3>
              <span className="text-xs font-semibold text-slate-400">Last 15</span>
            </div>

            {!summary?.recentOrders.length ? (
              <p className="px-5 py-10 text-center text-sm font-medium text-slate-400">
                Aaj abhi koi order nahi aaya.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.recentOrders.map((order) => {
                  const failed =
                    order.printStatus === "failed" || order.paymentStatus === "failed";
                  return (
                    <div key={order.id} className={`px-4 py-3.5 sm:px-5 ${failed ? "bg-red-50/40" : ""}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                            <p className="truncate text-sm font-extrabold text-slate-800">
                              {order.fileName}
                            </p>
                          </div>
                          <p className="mt-1 truncate pl-6 text-[11px] font-semibold text-slate-400">
                            {order.orderId} · {order.pagesToPrint} pages × {order.copies} ·{" "}
                            {order.paperSize} · {order.duplex ? "Both sides" : "Single side"}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-extrabold text-slate-900">
                          {formatINR(order.amount)}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pl-6">
                        <Badge tone={order.paymentStatus === "paid" ? "green" : order.paymentStatus === "failed" ? "red" : "amber"}>
                          Payment: {order.paymentStatus}
                        </Badge>
                        <Badge
                          tone={
                            order.printStatus === "done"
                              ? "green"
                              : order.printStatus === "failed"
                                ? "red"
                                : order.printStatus === "printing"
                                  ? "blue"
                                  : "amber"
                          }
                        >
                          Print: {order.printStatus}
                        </Badge>
                        {order.fileDeleted && <Badge tone="gray">File deleted</Badge>}
                        {order.refundFlagged && <Badge tone="amber">Refund flag</Badge>}
                        <span className="ml-auto text-[10px] font-semibold text-slate-400">
                          {formatDateTime(order.createdAt)}
                        </span>
                      </div>

                      {failed && (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pl-6">
                          <p className="text-[11px] font-semibold text-red-600">
                            {order.failureReason ?? "Print fail hua. Refund check karo."}
                          </p>
                          <button
                            type="button"
                            onClick={() => void toggleRefund(order.id, order.refundFlagged)}
                            disabled={refundBusyId === order.id}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-[11px] font-extrabold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                          >
                            {refundBusyId === order.id ? (
                              <Spinner className="h-3.5 w-3.5" />
                            ) : (
                              <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                            )}
                            {order.refundFlagged ? "Unflag refund" : "Flag refund"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section id="orders" className="scroll-mt-24 pt-10">
          <SectionHeading
            eyebrow="4 · Orders"
            title="Sabhi orders"
            action={
              <span className="text-xs font-semibold text-slate-400">{ordersTotal} total</span>
            }
          />
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="search"
              value={orderSearch}
              onChange={(event) => setOrderSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void loadOrders(1, orderSearch, orderFilter);
              }}
              placeholder="Order ID ya file name..."
              className="h-12 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
            />
            <select
              value={orderFilter}
              onChange={(event) => {
                setOrderFilter(event.target.value);
                void loadOrders(1, orderSearch, event.target.value);
              }}
              className="h-12 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-bold text-slate-700 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
            >
              <option value="">All status</option>
              <option value="paid">Payment paid</option>
              <option value="pending">Payment pending</option>
              <option value="failed">Payment failed</option>
              <option value="queued">Print queued</option>
              <option value="printing">Printing</option>
              <option value="done">Print done</option>
            </select>
            <button
              type="button"
              onClick={() => void loadOrders(1, orderSearch, orderFilter)}
              disabled={ordersLoading}
              className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-extrabold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {ordersLoading ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
              Refresh
            </button>
          </div>

          <div className="mt-3 overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-soft">
            {ordersLoading && orders.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm font-medium text-slate-400">
                Orders load ho rahe hain...
              </p>
            ) : orders.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm font-medium text-slate-400">
                Koi order nahi mila.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {orders.map((order) => {
                  const failed =
                    order.printStatus === "failed" || order.paymentStatus === "failed";
                  const canRequeue =
                    order.paymentStatus === "paid" &&
                    order.printStatus === "failed" &&
                    !order.fileDeleted;
                  return (
                    <div key={order.id} className={`px-4 py-3.5 sm:px-5 ${failed ? "bg-red-50/40" : ""}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                            <p className="truncate text-sm font-extrabold text-slate-800">
                              {order.fileName}
                            </p>
                          </div>
                          <p className="mt-1 truncate pl-6 text-[11px] font-semibold text-slate-400">
                            {order.orderId} · {order.pagesToPrint} pages × {order.copies} ·{" "}
                            {order.paperSize} · {order.duplex ? "Both sides" : "Single side"}
                            {order.printerSystemName ? ` · ${order.printerSystemName}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-extrabold text-slate-900">
                          {formatINR(order.amount)}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pl-6">
                        <Badge
                          tone={
                            order.paymentStatus === "paid"
                              ? "green"
                              : order.paymentStatus === "failed"
                                ? "red"
                                : "amber"
                          }
                        >
                          Payment: {order.paymentStatus}
                        </Badge>
                        <Badge
                          tone={
                            order.printStatus === "done"
                              ? "green"
                              : order.printStatus === "failed"
                                ? "red"
                                : order.printStatus === "printing"
                                  ? "blue"
                                  : "amber"
                          }
                        >
                          Print: {order.printStatus}
                        </Badge>
                        {order.fileDeleted && <Badge tone="gray">File deleted</Badge>}
                        {order.refundFlagged && <Badge tone="amber">Refund flag</Badge>}
                        <span className="ml-auto text-[10px] font-semibold text-slate-400">
                          {formatDateTime(order.createdAt)}
                        </span>
                      </div>

                      {(failed || canRequeue || order.refundFlagged) && (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pl-6">
                          <p className="text-[11px] font-semibold text-red-600">
                            {order.failureReason ?? (failed ? "Issue hai. Check karo." : "")}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {canRequeue && (
                              <button
                                type="button"
                                onClick={() => void requeueOrder(order.id)}
                                disabled={orderActionBusyId === order.id}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-2.5 text-[11px] font-extrabold text-brand-700 transition hover:bg-brand-50 disabled:opacity-50"
                              >
                                {orderActionBusyId === order.id ? (
                                  <Spinner className="h-3.5 w-3.5" />
                                ) : (
                                  <RotateCw className="h-3.5 w-3.5" aria-hidden />
                                )}
                                Requeue print
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (order.refundFlagged) {
                                  void toggleRefund(order.id, true);
                                } else {
                                  void executeRefund(order.id);
                                }
                              }}
                              disabled={refundBusyId === order.id || orderActionBusyId === order.id}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-[11px] font-extrabold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                            >
                              {refundBusyId === order.id || orderActionBusyId === order.id ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : (
                                <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                              )}
                              {order.refundFlagged ? "Unflag refund" : "Flag refund"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {ordersTotalPages > 1 && (
            <div className="mt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void loadOrders(Math.max(1, ordersPage - 1), orderSearch, orderFilter)}
                disabled={ordersPage <= 1 || ordersLoading}
                className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-extrabold text-slate-600 disabled:opacity-40"
              >
                Prev
              </button>
              <span className="text-xs font-bold text-slate-400">
                Page {ordersPage} / {ordersTotalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  void loadOrders(Math.min(ordersTotalPages, ordersPage + 1), orderSearch, orderFilter)
                }
                disabled={ordersPage >= ordersTotalPages || ordersLoading}
                className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-extrabold text-slate-600 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </section>

        <p className="mt-10 text-center text-[11px] font-medium text-slate-300">
          AutoPrint · Paper warnings sirf is dashboard par dikhte hain.
        </p>
      </main>

      {printerFormOpen && (
        <PrinterFormModal
          printer={editingPrinter}
          printers={printers}
          detectedPrinters={detectedPrinters}
          onClose={() => {
            setPrinterFormOpen(false);
            setEditingPrinter(null);
          }}
          onSaved={(message) => {
            showToast(message);
            void loadDashboard(true);
          }}
        />
      )}

      {paperDialog && (
        <PaperDialog
          state={paperDialog}
          onClose={() => setPaperDialog(null)}
          onSaved={(message) => {
            showToast(message);
            setPaperDialog(null);
            void loadDashboard(true);
          }}
        />
      )}

      {deleteTarget && (
        <DeletePrinterDialog
          printer={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={() => {
            showToast("Printer delete ho gaya.");
            setDeleteTarget(null);
            void loadDashboard(true);
          }}
        />
      )}
    </div>
  );
}

function AnchorChip({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-600 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
    >
      {label}
    </a>
  );
}

function SectionHeading({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-brand-600">{eyebrow}</p>
        <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-slate-950">{title}</h2>
      </div>
      {action}
    </div>
  );
}

function PrinterCard({
  printer,
  onRefill,
  onCorrect,
  onEdit,
  onToggle,
  onDelete,
  agentOnline,
}: {
  printer: AdminPrinter;
  onRefill: () => void;
  onCorrect: () => void;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  agentOnline: boolean;
}) {
  const free = Math.max(0, printer.paperRemaining - printer.reservedPages);
  const low = printer.active && free <= printer.alertLimit;

  return (
    <div
      className={`rounded-3xl border bg-white p-4 shadow-sm ${
        printer.active ? "border-slate-100" : "border-slate-200 opacity-70"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                printer.active ? (low ? "bg-red-500" : "bg-brand-500") : "bg-slate-300"
              }`}
            />
            <h3 className="truncate text-base font-extrabold text-slate-900">{printer.name}</h3>
          </div>
          <p className="mt-0.5 truncate pl-4 text-[11px] font-semibold text-slate-400">
            {printer.systemName}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
            printer.color ? "bg-fuchsia-50 text-fuchsia-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          {printer.color ? "COLOR" : "B&W"} · {printer.paperSize}
        </span>
      </div>

      <div className="mt-4 flex items-end justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Paper left</p>
          <p className={`text-[28px] font-extrabold leading-none tabular-nums ${low ? "text-red-600" : "text-slate-900"}`}>
            {printer.paperRemaining}
          </p>
          <p className="mt-1 text-[10px] font-semibold text-slate-400">
            {printer.reservedPages > 0 ? `${printer.reservedPages} reserved · ` : ""}
            {free} available
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Rate/page</p>
          <p className="mt-0.5 text-sm font-extrabold text-slate-700">
            {formatINR(printer.color ? printer.rateColor : printer.rateBW)}
          </p>
          <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
            total {printer.totalPrinted}
          </p>
        </div>
      </div>

      {low ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Sirf {free} page bache hain. Refill karo.
        </p>
      ) : (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
          Paper theek hai
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onRefill}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-2 text-xs font-extrabold text-white transition hover:bg-brand-700"
        >
          <Droplets className="h-3.5 w-3.5" aria-hidden />
          Paper Refilled
        </button>
        <button
          type="button"
          onClick={onCorrect}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-extrabold text-slate-700 transition hover:bg-slate-50"
        >
          <RotateCw className="h-3.5 w-3.5" aria-hidden />
          Sahi Karo
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">
          <CircleDot className="h-3 w-3" aria-hidden />
          {printer.lastSeen ? relativeTime(printer.lastSeen) : agentOnline ? "Agent ready" : "Not seen"}
        </span>
        <div className="flex items-center gap-0.5">
          <IconButton label="Edit printer" onClick={onEdit}>
            <Pencil className="h-4 w-4" />
          </IconButton>
          <button
            type="button"
            onClick={onToggle}
            className="min-h-9 rounded-lg px-2 text-[10px] font-extrabold text-slate-500 transition hover:bg-slate-100"
          >
            {printer.active ? "Disable" : "Enable"}
          </button>
          <IconButton label="Delete printer" onClick={onDelete} danger>
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  danger = false,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`grid h-9 w-9 place-items-center rounded-lg transition ${
        danger
          ? "text-slate-400 hover:bg-red-50 hover:text-red-600"
          : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      }`}
    >
      {children}
    </button>
  );
}

function StatusLine({
  icon,
  label,
  ok,
  okText,
  badText,
}: {
  icon: React.ReactNode;
  label: string;
  ok: boolean;
  okText: string;
  badText: string;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-slate-100 px-3 py-2.5">
      <span className={`${ok ? "text-brand-600" : "text-red-500"}`} aria-hidden>
        {icon}
      </span>
      <span className="text-sm font-bold text-slate-700">{label}</span>
      <span
        className={`ml-auto inline-flex items-center gap-1 text-[10px] font-extrabold ${
          ok ? "text-brand-700" : "text-red-600"
        }`}
      >
        {ok ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
        {ok ? okText : badText}
      </span>
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone: "green" | "red" | "amber" | "gray";
}) {
  const tones = {
    green: "bg-brand-50 text-brand-700",
    red: "bg-red-50 text-red-600",
    amber: "bg-amber-50 text-amber-700",
    gray: "bg-slate-100 text-slate-600",
  };
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${tones[tone]}`} aria-hidden>
        {icon}
      </span>
      <p className="mt-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 truncate text-xl font-extrabold tabular-nums text-slate-950">{value}</p>
      <p className="mt-0.5 text-[10px] font-semibold text-slate-400">{hint}</p>
    </div>
  );
}

function Badge({ tone, children }: { tone: "green" | "red" | "amber" | "blue" | "gray"; children: React.ReactNode }) {
  const tones = {
    green: "bg-brand-50 text-brand-700",
    red: "bg-red-50 text-red-700",
    amber: "bg-amber-50 text-amber-700",
    blue: "bg-blue-50 text-blue-700",
    gray: "bg-slate-100 text-slate-500",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold capitalize ${tones[tone]}`}>
      {children}
    </span>
  );
}

function EmptyCard({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="mt-3 rounded-3xl border border-dashed border-slate-200 bg-white p-8 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
        {icon}
      </div>
      <h3 className="mt-3 text-base font-extrabold text-slate-800">{title}</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm font-medium leading-6 text-slate-400">{text}</p>
    </div>
  );
}

function PaperDialog({
  state,
  onClose,
  onSaved,
}: {
  state: PaperDialogState;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const initial = state.action === "correct" ? String(state.printer.paperRemaining) : "";
  const [count, setCount] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    const value = Number(count);
    if (!count.trim() || !Number.isInteger(value) || value < 0) {
      setError("Sahi paper count dalo.");
      return;
    }
    setLoading(true);
    try {
      const response = await apiRequest<{ message?: string }>(
        `/api/admin/printers/${state.printer.id}/paper`,
        {
          method: "POST",
          json: { action: state.action, count: value },
        },
      );
      onSaved(response.message ?? "Paper count update ho gaya.");
    } catch (saveError) {
      setError(messageFor(saveError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      title={state.action === "refill" ? "Paper Refilled" : "Paper Count Sahi Karo"}
      subtitle={`${state.printer.name} · ${state.printer.paperSize} · ${state.printer.color ? "Color" : "B&W"}`}
      onClose={onClose}
      size="sm"
      footer={
        <div className="flex gap-2.5">
          <SecondaryButton type="button" onClick={onClose} className="flex-1">
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit" form="paper-form" disabled={loading} className="flex-1">
            {loading && <Spinner className="h-4 w-4" />}
            Save
          </PrimaryButton>
        </div>
      }
    >
      <form id="paper-form" onSubmit={submit}>
        {error && (
          <div className="mb-3">
            <ErrorAlert message={error} onDismiss={() => setError(null)} />
          </div>
        )}
        <label htmlFor="paper-count" className="mb-2 block text-sm font-bold text-slate-800">
          Naya paper count
        </label>
        <input
          id="paper-count"
          type="number"
          inputMode="numeric"
          min={0}
          value={count}
          onChange={(event) => setCount(event.target.value)}
          className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-base font-semibold text-slate-900 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
          placeholder="Jaise: 500"
          autoFocus
          required
        />
        <p className="mt-2 text-xs font-medium leading-5 text-slate-400">
          {state.printer.reservedPages > 0
            ? `${state.printer.reservedPages} page active jobs ke liye reserved hain. Count isse kam nahi ho sakta.`
            : "Yeh total remaining paper count set karega."}
        </p>
      </form>
    </Modal>
  );
}

function DeletePrinterDialog({
  printer,
  onClose,
  onDeleted,
}: {
  printer: AdminPrinter;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setLoading(true);
    setError(null);
    try {
      await apiRequest(`/api/admin/printers/${printer.id}`, { method: "DELETE" });
      onDeleted();
    } catch (deleteError) {
      setError(messageFor(deleteError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      title="Printer delete karo?"
      subtitle={printer.name}
      onClose={onClose}
      size="sm"
      footer={
        <div className="flex gap-2.5">
          <SecondaryButton type="button" onClick={onClose} className="flex-1">
            Cancel
          </SecondaryButton>
          <button
            type="button"
            onClick={() => void remove()}
            disabled={loading}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 text-sm font-extrabold text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            {loading && <Spinner className="h-4 w-4" />}
            Delete
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-3">
          <ErrorAlert message={error} onDismiss={() => setError(null)} />
        </div>
      )}
      <p className="text-sm font-medium leading-6 text-slate-500">
        Printer setup delete ho jayega. Purane orders ka record safe rahega. Active jobs ho to delete
        block ho jayega.
      </p>
    </Modal>
  );
}

function relativeTime(iso: string): string {
  const diffSeconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSeconds < 20) return "abhi";
  if (diffSeconds < 60) return `${diffSeconds}s pehle`;
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)} min pehle`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)} ghante pehle`;
  return `${Math.floor(diffSeconds / 86400)} din pehle`;
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}
