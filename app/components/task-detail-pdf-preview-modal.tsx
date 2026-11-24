"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { LuExternalLink, LuX } from "react-icons/lu";
import {
  computePdfPreviewModalSize,
  getDefaultPdfPreviewModalSize,
  readPdfFirstPageDimensions,
  type PdfPageDimensions,
} from "@/lib/pdf-first-page-preview";

type TaskDetailPdfPreviewModalProps = {
  url: string;
  title: string;
  onClose: () => void;
};

/** Above calendar task modal (`z-[10050]`) and detail date menus (`z-[10060]`). */
const TASK_DETAIL_PDF_PREVIEW_Z_CLASS = "z-[10070]";

const PDF_CONTROL_BUTTON_CLASS =
  "task-detail-image-control-surface flex size-[calc(1.75rem-1.5px)] cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";

function withPdfFitWidthView(url: string) {
  if (url.includes("#")) return url;
  return `${url}#view=FitH`;
}

export function TaskDetailPdfPreviewModal({
  url,
  title,
  onClose,
}: TaskDetailPdfPreviewModalProps) {
  const [pageDimensions, setPageDimensions] = useState<PdfPageDimensions | null>(
    null,
  );
  const [viewportTick, setViewportTick] = useState(0);
  const modalSize = useMemo(() => {
    void viewportTick;
    if (!pageDimensions) return getDefaultPdfPreviewModalSize();
    return computePdfPreviewModalSize(pageDimensions);
  }, [pageDimensions, viewportTick]);
  const iframeSrc = useMemo(() => withPdfFitWidthView(url), [url]);

  const requestClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setPageDimensions(null);

    async function resolvePageDimensions() {
      try {
        const response = await fetch(url, { credentials: "include" });
        if (!response.ok) return;

        const data = await response.arrayBuffer();
        const dimensions = await readPdfFirstPageDimensions(data);
        if (!dimensions || cancelled) return;

        setPageDimensions(dimensions);
      } catch {
        if (!cancelled) {
          setPageDimensions(null);
        }
      }
    }

    void resolvePageDimensions();
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    function handleResize() {
      setViewportTick((tick) => tick + 1);
    }

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        requestClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [requestClose]);

  const displayTitle = title.trim() || "PDF";

  return createPortal(
    <div
      className={`task-detail-pdf-preview fixed inset-0 ${TASK_DETAIL_PDF_PREVIEW_Z_CLASS} flex cursor-auto flex-col`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-detail-pdf-preview-title"
    >
      <div
        className="absolute inset-0 z-0 cursor-auto"
        aria-hidden="true"
        onClick={requestClose}
      />
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-4 py-5 sm:px-6 sm:py-6 pointer-events-none">
        <div
          className="pointer-events-auto mx-auto flex min-h-0 flex-col overflow-hidden rounded-[26px] border border-white/10 bg-zinc-100 shadow-[0_24px_60px_rgba(15,23,42,0.28)] dark:bg-zinc-900 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
          style={{
            width: modalSize.width,
            height: modalSize.height,
            minWidth: "min(700px, 94vw)",
            maxWidth: "94vw",
            maxHeight: "86vh",
          }}
        >
          <header className="flex shrink-0 items-center gap-3 border-b border-zinc-200/80 bg-white/95 px-3 py-2.5 dark:border-zinc-700/80 dark:bg-zinc-950/95">
            <h2
              id="task-detail-pdf-preview-title"
              className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100"
              title={displayTitle}
            >
              {displayTitle}
            </h2>
            <div className="flex shrink-0 items-center gap-1.5">
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={PDF_CONTROL_BUTTON_CLASS}
                aria-label={`Open ${displayTitle} in a new tab`}
                title="Open in new tab"
                onClick={(event) => event.stopPropagation()}
              >
                <LuExternalLink className="size-[14px]" aria-hidden="true" />
              </a>
              <button
                type="button"
                className={PDF_CONTROL_BUTTON_CLASS}
                aria-label="Close PDF preview"
                title="Close"
                onClick={(event) => {
                  event.stopPropagation();
                  requestClose();
                }}
              >
                <LuX className="size-[14.5px]" aria-hidden="true" />
              </button>
            </div>
          </header>
          <iframe
            src={iframeSrc}
            title={displayTitle}
            className="min-h-0 w-full flex-1 border-0 bg-white"
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}