"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppHeader } from "@/components/ui";
import { useLanguage } from "@/components/language-provider";
import { OptionsScreen } from "@/components/options-screen";
import { PaymentScreen, type PaymentUiState } from "@/components/payment-screen";
import { StartScreen } from "@/components/start-screen";
import { apiRequest, ApiClientError } from "@/lib/client-api";
import { parsePageList } from "@/lib/pages";
import type {
  Availability,
  CheckoutConfig,
  CreatedOrder,
  CustomerOrder,
  PrintOptions,
  Quote,
} from "@/lib/print-types";
import { uploadFile, type UploadedFileInfo } from "@/lib/upload-client";

type Screen = "start" | "options" | "payment";

type CreatedPayment = {
  order: CreatedOrder;
  checkout: CheckoutConfig;
};

type OrderStatusResponse = {
  order: CustomerOrder;
};

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

export function PrintFlow() {
  const router = useRouter();
  const { t } = useLanguage();

  const [screen, setScreen] = useState<Screen>("start");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [upload, setUpload] = useState<UploadedFileInfo | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [processingFile, setProcessingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [options, setOptions] = useState<PrintOptions>({
    paperSize: "A4",
    color: false,
    copies: 1,
    duplex: false,
    pagesMode: "all",
    pageRange: "",
  });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedPayment | null>(null);
  const [paymentMode, setPaymentMode] = useState<"razorpay" | "mock">("razorpay");
  const [paymentState, setPaymentState] = useState<PaymentUiState>("idle");
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [pollActive, setPollActive] = useState(false);
  const handlerCalledRef = useRef(false);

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

  async function handleMockPay(payment: CreatedPayment) {
    setPaymentState("checking");
    setPaymentError(null);
    try {
      await apiRequest(`/api/orders/${payment.order.orderId}/mock-pay`, {
        method: "POST",
      });
      setPollActive(true);
    } catch (mockError) {
      setPaymentState("failed");
      setPaymentError(messageForError(mockError));
    }
  }

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const resetToStart = useCallback(() => {
    setScreen("start");
    setUpload(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setUploading(false);
    setUploadPercent(0);
    setProcessingFile(false);
    setError(null);
    setAvailability(null);
    setQuote(null);
    setQuoteError(null);
    setRangeError(null);
    setCreated(null);
    setPaymentState("idle");
    setPaymentError(null);
    setPollActive(false);
  }, []);

  async function handleFileSelect(file: File) {
    if (uploading || processingFile) return;
    setError(null);
    setQuote(null);
    setQuoteError(null);
    const nextPreviewUrl = URL.createObjectURL(file);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return nextPreviewUrl;
    });
    setUploadPercent(0);
    setUploading(true);
    setProcessingFile(false);

    try {
      const uploaded = await uploadFile(file, (percent) => {
        setUploadPercent(percent);
        if (percent >= 100) setProcessingFile(true);
      });

      const optionsResponse = await apiRequest<{
        availability: Availability;
        paymentMode?: "razorpay" | "mock";
      }>("/api/options");
      const nextAvailability = optionsResponse.availability;
      setPaymentMode(optionsResponse.paymentMode ?? "razorpay");
      const defaultPaper = nextAvailability.paperSizes.includes("A4")
        ? "A4"
        : nextAvailability.paperSizes[0] ?? "A4";
      const defaultColor = nextAvailability.blackWhite
        ? false
        : nextAvailability.color
          ? true
          : false;

      setUpload(uploaded);
      setAvailability(nextAvailability);
      setOptions({
        paperSize: defaultPaper,
        color: defaultColor,
        copies: 1,
        duplex: false,
        pagesMode: "all",
        pageRange: "",
      });
      setScreen("options");
      setCreated(null);
      setPaymentState("idle");
      setPaymentError(null);
    } catch (uploadError) {
      setError(messageForError(uploadError));
      setUpload(null);
      setPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
    } finally {
      setUploading(false);
      setProcessingFile(false);
    }
  }

  useEffect(() => {
    if (screen !== "options" || !upload) return;

    setRangeError(null);
    setQuoteError(null);

    if (options.pagesMode === "custom") {
      if (!options.pageRange.trim()) {
        setQuote(null);
        setRangeError(t("options.pageRangeInvalid"));
        setQuoteLoading(false);
        return;
      }
      const parsed = parsePageList(options.pageRange, upload.totalPages);
      if (!parsed.ok) {
        setQuote(null);
        setRangeError(
          parsed.reason === "out_of_range"
            ? t("options.pageRangeOut", { total: upload.totalPages })
            : t("options.pageRangeInvalid"),
        );
        setQuoteLoading(false);
        return;
      }
    }

    let cancelled = false;
    setQuoteLoading(true);
    setQuote(null);

    const timer = window.setTimeout(async () => {
      try {
        const response = await apiRequest<{ quote: Quote }>("/api/quote", {
          method: "POST",
          json: {
            uploadId: upload.uploadId,
            paperSize: options.paperSize,
            color: options.color,
            copies: options.copies,
            duplex: options.duplex,
            pagesMode: options.pagesMode,
            pageRange: options.pageRange,
          },
        });
        if (!cancelled) {
          setQuote(response.quote);
          setQuoteError(null);
        }
      } catch (quoteFailure) {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(messageForError(quoteFailure));
        }
      } finally {
        if (!cancelled) setQuoteLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [screen, upload, options, t, messageForError]);

  function openCheckout(payment: CreatedPayment) {
    if (!window.Razorpay) {
      setPaymentError(t("payment.sdkError"));
      setPaymentState("failed");
      return false;
    }

    handlerCalledRef.current = false;
    let didOpen = false;

    try {
      const checkout = new window.Razorpay({
        key: payment.checkout.key,
        amount: payment.checkout.amount,
        currency: payment.checkout.currency,
        name: payment.checkout.name,
        description: payment.checkout.description,
        order_id: payment.checkout.orderId,
        prefill: payment.checkout.prefill,
        theme: { color: payment.checkout.themeColor },
        method: {
          upi: true,
          card: false,
          netbanking: false,
          wallet: false,
          paylater: false,
          emi: false,
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            if (handlerCalledRef.current) return;
            setPollActive(false);
            setPaymentState("idle");
            setPaymentError(t("payment.notDone"));
          },
        },
        handler: () => {
          handlerCalledRef.current = true;
          setPaymentError(null);
          setPaymentState("checking");
          setPollActive(true);
        },
      });

      checkout.on("payment.failed", () => {
        setPollActive(false);
        setPaymentState("failed");
        setPaymentError(t("payment.failed"));
      });

      checkout.open();
      didOpen = true;
    } catch {
      setPaymentError(t("payment.sdkError"));
      setPaymentState("failed");
    }

    return didOpen;
  }

  async function handlePay() {
    if (["creating", "waiting", "checking"].includes(paymentState)) return;
    setPaymentError(null);

    let payment = created;
    if (!payment) {
      if (!upload || !quote || !availability) return;
      setPaymentState("creating");
      try {
        const response = await apiRequest<CreatedPayment>("/api/orders", {
          method: "POST",
          json: {
            uploadId: upload.uploadId,
            paperSize: options.paperSize,
            color: options.color,
            copies: options.copies,
            duplex: options.duplex,
            pagesMode: options.pagesMode,
            pageRange: options.pageRange,
          },
        });
        payment = response;
        setCreated(response);
      } catch (orderError) {
        setPaymentState("failed");
        setPaymentError(messageForError(orderError));
        return;
      }
    }

    if (quote && payment.order.amountPaise !== quote.amountPaise) {
      setQuote({
        ...quote,
        amount: payment.order.amount,
        amountPaise: payment.order.amountPaise,
        pagesToPrint: payment.order.pagesToPrint,
      });
      setPaymentState("idle");
      setPaymentError(t("payment.amountUpdated"));
      return;
    }

    if (payment.checkout.mode === "mock") {
      await handleMockPay(payment);
      return;
    }

    const sdkLoaded = await loadRazorpayScript();
    if (!sdkLoaded) {
      setPaymentState("failed");
      setPaymentError(t("payment.sdkError"));
      return;
    }

    const opened = openCheckout(payment);
    if (opened) {
      setPaymentState("waiting");
      setPollActive(true);
    }
  }

  useEffect(() => {
    if (!pollActive || !created) return;
    let cancelled = false;
    let timeout: number | undefined;

    async function checkStatus() {
      try {
        const response = await apiRequest<OrderStatusResponse>(
          `/api/orders/${created?.order.orderId}/status`,
        );
        if (cancelled) return;

        if (response.order.paymentStatus === "paid") {
          setPaymentState("confirmed");
          setPollActive(false);
          window.sessionStorage.setItem("autoprint_last_order", response.order.orderId);
          router.replace(`/order/${response.order.orderId}`);
          return;
        }

        if (response.order.paymentStatus === "failed") {
          setPollActive(false);
          setPaymentState("failed");
          setPaymentError(t("payment.failed"));
          return;
        }
      } catch (statusError) {
        if (!cancelled && statusError instanceof ApiClientError && statusError.status === 401) {
          setPollActive(false);
          setPaymentState("failed");
          setPaymentError(t("error.NO_SESSION"));
          return;
        }
      }

      if (!cancelled) {
        timeout = window.setTimeout(checkStatus, 2200);
      }
    }

    timeout = window.setTimeout(checkStatus, 900);

    return () => {
      cancelled = true;
      if (timeout) window.clearTimeout(timeout);
    };
  }, [pollActive, created, router, t]);

  function handleBackToOptions() {
    setScreen("options");
    setCreated(null);
    setPaymentState("idle");
    setPaymentError(null);
    setPollActive(false);
  }

  function handleCheckAgain() {
    if (!created) return;
    setPaymentState("checking");
    setPaymentError(null);
    setPollActive(true);
  }

  return (
    <div className="min-h-dvh">
      <AppHeader />
      {screen === "start" && (
        <StartScreen
          onSelectFile={(file) => void handleFileSelect(file)}
          uploading={uploading}
          uploadPercent={uploadPercent}
          processingFile={processingFile}
          error={error}
          onDismissError={() => setError(null)}
        />
      )}

      {screen === "options" && upload && availability && (
        <OptionsScreen
          upload={upload}
          previewUrl={previewUrl}
          availability={availability}
          options={options}
          onOptionsChange={setOptions}
          quote={quote}
          quoteLoading={quoteLoading}
          quoteError={quoteError}
          rangeError={rangeError}
          onBack={resetToStart}
          onContinue={() => {
            if (!quote || quoteError || rangeError) return;
            setScreen("payment");
            setCreated(null);
            setPaymentState("idle");
            setPaymentError(null);
            setPollActive(false);
          }}
        />
      )}

      {screen === "payment" && upload && quote && (
        <PaymentScreen
          upload={upload}
          options={options}
          quote={quote}
          paymentState={paymentState}
          paymentError={paymentError}
          mockMode={
            created?.checkout.mode === "mock" ||
            (!created && paymentMode === "mock")
          }
          onPay={() => void handlePay()}
          onCheckAgain={handleCheckAgain}
          onBack={handleBackToOptions}
        />
      )}
    </div>
  );
}
