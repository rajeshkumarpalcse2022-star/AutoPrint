"use client";

import { ChevronLeft, ChevronRight, FileText, ImageIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type FilePreviewProps = {
  previewUrl: string | null;
  fileFormat: string;
  fileName: string;
  totalPages: number;
  emptyLabel: string;
};

export function FilePreview({
  previewUrl,
  fileFormat,
  fileName,
  totalPages,
  emptyLabel,
}: FilePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pdfFailed, setPdfFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(totalPages);
  const isPdf = fileFormat === "pdf";

  useEffect(() => {
    setPage(1);
    setPageCount(totalPages);
  }, [previewUrl, totalPages]);

  useEffect(() => {
    if (!isPdf || !previewUrl) return;
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;
    let pdfDocument: { destroy: () => Promise<void> } | null = null;

    async function render() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const task = pdfjs.getDocument({ url: previewUrl as string });
        loadingTask = task;
        const document = await task.promise;
        pdfDocument = document;

        if (cancelled) return;
        const nextCount = document.numPages;
        setPageCount(nextCount);
        const pageNumber = Math.min(Math.max(1, page), nextCount);
        const pdfPage = await document.getPage(pageNumber);
        const baseViewport = pdfPage.getViewport({ scale: 1 });
        const scale = Math.min(2.1, Math.max(1, 620 / baseViewport.width));
        const viewport = pdfPage.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext("2d");
        if (!context) return;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        await pdfPage.render({ canvasContext: context, viewport }).promise;
        if (!cancelled) setPdfFailed(false);
      } catch {
        if (!cancelled) setPdfFailed(true);
      }
    }

    void render();

    return () => {
      cancelled = true;
      void loadingTask?.destroy().catch(() => undefined);
      void pdfDocument?.destroy().catch(() => undefined);
    };
  }, [isPdf, previewUrl, page]);

  const canPrev = isPdf && page > 1;
  const canNext = isPdf && page < pageCount;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
      <div className="flex min-h-[190px] max-h-[280px] items-center justify-center overflow-hidden">
        {!previewUrl ? (
          <div className="flex flex-col items-center gap-2 p-6 text-center text-slate-400">
            <FileText className="h-10 w-10" aria-hidden />
            <span className="text-sm font-medium">{emptyLabel}</span>
          </div>
        ) : isPdf ? (
          pdfFailed ? (
            <div className="flex flex-col items-center gap-2 p-6 text-center text-slate-400">
              <FileText className="h-10 w-10" aria-hidden />
              <span className="max-w-[220px] truncate text-sm font-medium">{fileName}</span>
            </div>
          ) : (
            <canvas ref={canvasRef} className="h-auto max-h-[280px] w-full object-contain" />
          )
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt={fileName}
            className="max-h-[280px] w-full object-contain"
          />
        )}
      </div>

      {isPdf && !pdfFailed && pageCount > 1 && (
        <div className="absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-1.5 py-1 shadow-sm backdrop-blur">
          <button
            type="button"
            aria-label="Previous page"
            disabled={!canPrev}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <span className="min-w-[52px] text-center text-[11px] font-bold tabular-nums text-slate-600">
            {page} / {pageCount}
          </span>
          <button
            type="button"
            aria-label="Next page"
            disabled={!canNext}
            onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur">
        <div className="flex min-w-0 items-center gap-2">
          {isPdf ? (
            <FileText className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          ) : (
            <ImageIcon className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          )}
          <span className="truncate text-xs font-semibold text-slate-600">{fileName}</span>
        </div>
        <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">
          {pageCount} {pageCount === 1 ? "page" : "pages"}
        </span>
      </div>
    </div>
  );
}
