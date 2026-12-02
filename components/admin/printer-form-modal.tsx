"use client";

import { useState } from "react";
import { SegmentedChoice } from "@/components/choice";
import { Modal } from "@/components/modal";
import { ErrorAlert, PrimaryButton, SecondaryButton, Spinner } from "@/components/ui";
import { apiRequest, ApiClientError } from "@/lib/client-api";
import type { AdminPrinter, DetectedPrinter } from "@/lib/admin-types";

type PrinterFormModalProps = {
  printer: AdminPrinter | null;
  printers: AdminPrinter[];
  detectedPrinters: DetectedPrinter[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-semibold text-slate-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100";

export function PrinterFormModal({
  printer,
  printers,
  detectedPrinters,
  onClose,
  onSaved,
}: PrinterFormModalProps) {
  const editing = Boolean(printer);
  const [systemName, setSystemName] = useState(printer?.systemName ?? "");
  const [name, setName] = useState(printer?.name ?? "");
  const [color, setColor] = useState(printer?.color ?? false);
  const [paperSize, setPaperSize] = useState<"A4" | "A3">(printer?.paperSize ?? "A4");
  const [duplex, setDuplex] = useState(printer?.duplex ?? true);
  const [rateBW, setRateBW] = useState(String(printer?.rateBW ?? 2));
  const [rateColor, setRateColor] = useState(String(printer?.rateColor ?? 5));
  const [rateDuplexExtra, setRateDuplexExtra] = useState(String(printer?.rateDuplexExtra ?? 0));
  const [paperRemaining, setPaperRemaining] = useState(String(printer?.paperRemaining ?? 500));
  const [alertLimit, setAlertLimit] = useState(String(printer?.alertLimit ?? 10));
  const [active, setActive] = useState(printer?.active ?? true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableDetected = detectedPrinters.filter(
    (detected) =>
      detected.systemName === systemName ||
      !printers.some((existing) => existing.systemName === detected.systemName),
  );
  const showManualSystemName = availableDetected.length === 0;

  function chooseDetected(value: string) {
    setSystemName(value);
    const match = detectedPrinters.find((detected) => detected.systemName === value);
    if (match && !name.trim()) setName(match.name);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError(null);

    const numericRates = [rateBW, rateColor, rateDuplexExtra].map(Number);
    if (
      !systemName.trim() ||
      !name.trim() ||
      numericRates.some((value) => !Number.isFinite(value) || value < 0) ||
      Number(paperRemaining) < 0 ||
      Number(alertLimit) < 0
    ) {
      setError("Saari details sahi bharo. Rates 0 ya zyada hone chahiye.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name: name.trim(),
        systemName: systemName.trim(),
        color,
        paperSize,
        duplex,
        rateBW: Number(rateBW),
        rateColor: Number(rateColor),
        rateDuplexExtra: Number(rateDuplexExtra),
        paperRemaining: Math.floor(Number(paperRemaining)),
        alertLimit: Math.floor(Number(alertLimit)),
        active,
      };

      if (printer) {
        await apiRequest(`/api/admin/printers/${printer.id}`, {
          method: "PATCH",
          json: payload,
        });
      } else {
        await apiRequest("/api/admin/printers", {
          method: "POST",
          json: payload,
        });
      }

      onSaved(editing ? "Printer update ho gaya." : "Printer add ho gaya.");
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof ApiClientError
          ? saveError.message
          : "Printer save nahi hua. Dobara try karo.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      title={editing ? "Printer Edit Karo" : "Naya Printer Add Karo"}
      subtitle="Windows printer jo Print Agent ne detect kiya ho."
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex gap-2.5">
          <SecondaryButton type="button" onClick={onClose} className="flex-1">
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit" form="printer-form" disabled={loading} className="flex-1">
            {loading && <Spinner className="h-5 w-5" />}
            {loading ? "Save ho raha..." : "Save Karo"}
          </PrimaryButton>
        </div>
      }
    >
      <form id="printer-form" onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

        <div>
          <label htmlFor="system-name" className="mb-2 block text-sm font-bold text-slate-800">
            Windows Printer
          </label>
          {showManualSystemName ? (
            <>
              <input
                id="system-name"
                type="text"
                value={systemName}
                onChange={(event) => setSystemName(event.target.value)}
                placeholder="Exact Windows printer name"
                className={inputClass}
                disabled={editing}
                required
              />
              <p className="mt-1.5 text-xs font-medium text-amber-700">
                Print Agent abhi online nahi hai. Printer ka exact system name dalo.
              </p>
            </>
          ) : (
            <select
              id="system-name"
              value={systemName}
              onChange={(event) => chooseDetected(event.target.value)}
              className={inputClass}
              disabled={editing}
              required
            >
              <option value="">Printer chuno</option>
              {availableDetected.map((detected) => (
                <option key={detected.systemName} value={detected.systemName}>
                  {detected.name} {detected.portName ? `(${detected.portName})` : ""}
                </option>
              ))}
              {editing &&
                !availableDetected.some((detected) => detected.systemName === systemName) &&
                systemName && <option value={systemName}>{systemName}</option>}
            </select>
          )}
        </div>

        <div>
          <label htmlFor="printer-name" className="mb-2 block text-sm font-bold text-slate-800">
            Display Name
          </label>
          <input
            id="printer-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Jaise: Counter Printer"
            className={inputClass}
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-2 text-sm font-bold text-slate-800">Printer Type</div>
            <SegmentedChoice
              ariaLabel="Printer type"
              value={color}
              onChange={setColor}
              options={[
                { value: false, label: "B&W" },
                { value: true, label: "Color" },
              ]}
            />
          </div>
          <div>
            <div className="mb-2 text-sm font-bold text-slate-800">Paper Size</div>
            <SegmentedChoice
              ariaLabel="Paper size"
              value={paperSize}
              onChange={setPaperSize}
              options={[
                { value: "A4", label: "A4" },
                { value: "A3", label: "A3" },
              ]}
            />
          </div>
        </div>

        <div>
          <div className="mb-2 text-sm font-bold text-slate-800">Duplex (Both sides)</div>
          <SegmentedChoice
            ariaLabel="Duplex capability"
            value={duplex}
            onChange={setDuplex}
            options={[
              { value: false, label: "Single side only" },
              { value: true, label: "Duplex supported" },
            ]}
          />
          <p className="mt-1.5 text-xs font-medium text-slate-400">
            Sirf duplex printers par customers ko &quot;Both sides&quot; dikhta hai.
          </p>
        </div>

        <div>
          <div className="mb-2 text-sm font-bold text-slate-800">Rate per Page (₹)</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <RateField
              id="rate-bw"
              label="B&W"
              value={rateBW}
              onChange={setRateBW}
            />
            <RateField
              id="rate-color"
              label="Color"
              value={rateColor}
              onChange={setRateColor}
            />
            <RateField
              id="rate-duplex"
              label="Duplex extra"
              value={rateDuplexExtra}
              onChange={setRateDuplexExtra}
            />
          </div>
          <p className="mt-1.5 text-xs font-medium text-slate-400">
            Duplex extra har printed page par add hota hai.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="paper-remaining" className="mb-2 block text-sm font-bold text-slate-800">
              Paper Remaining
            </label>
            <input
              id="paper-remaining"
              type="number"
              inputMode="numeric"
              min={0}
              value={paperRemaining}
              onChange={(event) => setPaperRemaining(event.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="alert-limit" className="mb-2 block text-sm font-bold text-slate-800">
              Alert Limit
            </label>
            <input
              id="alert-limit"
              type="number"
              inputMode="numeric"
              min={0}
              value={alertLimit}
              onChange={(event) => setAlertLimit(event.target.value)}
              className={inputClass}
              required
            />
          </div>
        </div>

        <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-2xl border border-slate-200 px-4">
          <span>
            <span className="block text-sm font-bold text-slate-800">Printer Active</span>
            <span className="block text-xs font-medium text-slate-400">
              Off rakho to naye orders is printer par nahi jayenge.
            </span>
          </span>
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="h-5 w-5 accent-brand-600"
          />
        </label>
      </form>
    </Modal>
  );
}

function RateField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-slate-500">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        step="0.5"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
        required
      />
    </div>
  );
}
