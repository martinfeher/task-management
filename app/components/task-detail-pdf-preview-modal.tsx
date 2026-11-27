"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { LuExternalLink, LuMinus, LuPlus, LuX } from "react-icons/lu";
import {
  computePdfPreviewModalSize,
  getDefaultPdfPreviewModalSize,
  loadPdfDocumentFromUrl,
  PDF_PREVIEW_MODAL_MIN_WIDTH,
  readPdfFirstPageDimensions,
  renderPdfPageThumbnailDataUrl,
  renderPdfPageToCanvas,
  type PdfJsDocument,
  type PdfPageDimensions,
} from "@/lib/pdf-first-page-preview";
import {
  DIALOG_RESIZE_HANDLES,
  type DialogRect,
  type DialogResizeHandle,
} from "@/lib/task-detail-image-dialog-layout";

type TaskDetailPdfPreviewModalProps = {
  url: string;
  title: string;
  onClose: () => void;
  /** Later modals stack above earlier ones. */
  stackLevel?: number;
  /** Only the topmost modal handles Escape and focus trap side effects. */
  isTopmost?: boolean;
};

/** Above calendar task modal (`z-[10050]`) and detail date menus (`z-[10060]`). */
const TASK_DETAIL_PDF_PREVIEW_Z_BASE = 10070;

let pdfPreviewModalOpenCount = 0;
let pdfPreviewModalSavedBodyOverflow = "";

function lockPdfPreviewModalBodyScroll() {
  if (pdfPreviewModalOpenCount === 0) {
    pdfPreviewModalSavedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  pdfPreviewModalOpenCount += 1;
}

function unlockPdfPreviewModalBodyScroll() {
  pdfPreviewModalOpenCount = Math.max(0, pdfPreviewModalOpenCount - 1);
  if (pdfPreviewModalOpenCount === 0) {
    document.body.style.overflow = pdfPreviewModalSavedBodyOverflow;
  }
}

const PDF_CONTROL_BUTTON_CLASS =
  "task-detail-image-control-surface flex size-[calc(1.75rem-1.5px)] cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";

const PDF_MODAL_SIDEBAR_WIDTH_PX = 188;
const PDF_MAIN_VIEW_PADDING_PX = 20;
const PDF_PREVIEW_MIN_ZOOM = 0.35;
const PDF_PREVIEW_MAX_ZOOM = 4;
const PDF_PREVIEW_ZOOM_STEP = 0.15;
const PDF_PREVIEW_MAX_RENDER_SCALE = 6;
const PDF_MODAL_MIN_HEIGHT_PX = 380;
const PDF_MODAL_VIEWPORT_INSET_PX = 16;

type DialogResizeDrag = {
  handle: DialogResizeHandle;
  pointerId: number;
  startX: number;
  startY: number;
  startRect: DialogRect;
};

type DialogMoveDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  startRect: DialogRect;
};

type PdfContentPanDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  startScrollLeft: number;
  startScrollTop: number;
};

function clampPdfPreviewDialogRect(rect: DialogRect): DialogRect {
  if (typeof window === "undefined") return rect;

  const maxWidth = window.innerWidth - PDF_MODAL_VIEWPORT_INSET_PX * 2;
  const maxHeight = window.innerHeight - PDF_MODAL_VIEWPORT_INSET_PX * 2;
  const minWidth = Math.min(PDF_PREVIEW_MODAL_MIN_WIDTH, maxWidth);
  const width = Math.min(Math.max(rect.width, minWidth), maxWidth);
  const height = Math.min(
    Math.max(rect.height, PDF_MODAL_MIN_HEIGHT_PX),
    maxHeight,
  );
  const left = Math.min(
    Math.max(rect.left, PDF_MODAL_VIEWPORT_INSET_PX),
    window.innerWidth - PDF_MODAL_VIEWPORT_INSET_PX - width,
  );
  const top = Math.min(
    Math.max(rect.top, PDF_MODAL_VIEWPORT_INSET_PX),
    window.innerHeight - PDF_MODAL_VIEWPORT_INSET_PX - height,
  );

  return { left, top, width, height };
}

function centeredPdfDialogRect(width: number, height: number): DialogRect {
  if (typeof window === "undefined") {
    return { left: 0, top: 0, width, height };
  }

  return clampPdfPreviewDialogRect({
    width,
    height,
    left: Math.round((window.innerWidth - width) / 2),
    top: Math.round((window.innerHeight - height) / 2),
  });
}

function movePdfDialogRect(
  start: DialogRect,
  dx: number,
  dy: number,
): DialogRect {
  return clampPdfPreviewDialogRect({
    ...start,
    left: start.left + dx,
    top: start.top + dy,
  });
}

function resizePdfDialogRect(
  start: DialogRect,
  handle: DialogResizeHandle,
  dx: number,
  dy: number,
): DialogRect {
  let { left, top, width, height } = start;

  const touchesWest = handle === "w" || handle === "nw" || handle === "sw";
  const touchesEast = handle === "e" || handle === "ne" || handle === "se";
  const touchesNorth = handle === "n" || handle === "nw" || handle === "ne";
  const touchesSouth = handle === "s" || handle === "sw" || handle === "se";

  if (touchesEast) width = start.width + dx;
  if (touchesWest) {
    width = start.width - dx;
    left = start.left + dx;
  }
  if (touchesSouth) height = start.height + dy;
  if (touchesNorth) {
    height = start.height - dy;
    top = start.top + dy;
  }

  return clampPdfPreviewDialogRect({ left, top, width, height });
}

function clampPdfPreviewZoom(value: number) {
  return Math.min(
    PDF_PREVIEW_MAX_ZOOM,
    Math.max(PDF_PREVIEW_MIN_ZOOM, Math.round(value * 100) / 100),
  );
}

export function TaskDetailPdfPreviewModal({
  url,
  title,
  onClose,
  stackLevel = 0,
  isTopmost = true,
}: TaskDetailPdfPreviewModalProps) {
  const titleElementId = useId();
  const [pdfDocument, setPdfDocument] = useState<PdfJsDocument | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPage, setSelectedPage] = useState(1);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [pageDimensions, setPageDimensions] = useState<PdfPageDimensions | null>(
    null,
  );
  const [viewportTick, setViewportTick] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const [mainViewSize, setMainViewSize] = useState({ width: 0, height: 0 });
  const mainViewRef = useRef<HTMLDivElement>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement>(null);
  const dialogUserAdjustedRef = useRef(false);
  const [dialogRect, setDialogRect] = useState<DialogRect>(() =>
    centeredPdfDialogRect(900, 640),
  );
  const [dialogResizeDrag, setDialogResizeDrag] =
    useState<DialogResizeDrag | null>(null);
  const [dialogMoveDrag, setDialogMoveDrag] = useState<DialogMoveDrag | null>(
    null,
  );
  const [pdfContentPanDrag, setPdfContentPanDrag] =
    useState<PdfContentPanDrag | null>(null);
  const [canPanPdfContent, setCanPanPdfContent] = useState(false);

  const changeZoom = useCallback((delta: number) => {
    setZoom((current) => clampPdfPreviewZoom(current + delta));
  }, []);

  const displayZoomPercent = Math.round(fitScale * zoom * 100);

  const modalSize = useMemo(() => {
    void viewportTick;
    if (!pageDimensions) return getDefaultPdfPreviewModalSize();
    return computePdfPreviewModalSize(pageDimensions);
  }, [pageDimensions, viewportTick]);

  useLayoutEffect(() => {
    if (dialogUserAdjustedRef.current) return;
    setDialogRect(
      centeredPdfDialogRect(modalSize.width, modalSize.height),
    );
  }, [modalSize.width, modalSize.height]);

  useEffect(() => {
    if (!dialogResizeDrag) return;

    const { handle, startX, startY, startRect, pointerId } = dialogResizeDrag;

    function onPointerMove(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      dialogUserAdjustedRef.current = true;
      setDialogRect(resizePdfDialogRect(startRect, handle, dx, dy));
    }

    function endDrag(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      setDialogResizeDrag(null);
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
    };
  }, [dialogResizeDrag]);

  useEffect(() => {
    if (!dialogMoveDrag) return;

    const { startX, startY, startRect, pointerId } = dialogMoveDrag;

    function onPointerMove(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      dialogUserAdjustedRef.current = true;
      setDialogRect(
        movePdfDialogRect(
          startRect,
          event.clientX - startX,
          event.clientY - startY,
        ),
      );
    }

    function endDrag(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      setDialogMoveDrag(null);
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
    };
  }, [dialogMoveDrag]);

  const syncPdfMainViewScrollability = useCallback(() => {
    const mainView = mainViewRef.current;
    if (!mainView) return;
    const overflows =
      mainView.scrollHeight > mainView.clientHeight + 1 ||
      mainView.scrollWidth > mainView.clientWidth + 1;
    setCanPanPdfContent(overflows);
  }, []);

  useEffect(() => {
    if (!pdfContentPanDrag) return;

    const { pointerId, startX, startY, startScrollLeft, startScrollTop } =
      pdfContentPanDrag;
    const mainView = mainViewRef.current;

    function onPointerMove(event: PointerEvent) {
      if (event.pointerId !== pointerId || !mainView) return;
      mainView.scrollLeft = startScrollLeft - (event.clientX - startX);
      mainView.scrollTop = startScrollTop - (event.clientY - startY);
    }

    function endPan(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      mainView?.releasePointerCapture(pointerId);
      setPdfContentPanDrag(null);
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endPan);
    window.addEventListener("pointercancel", endPan);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", endPan);
      window.removeEventListener("pointercancel", endPan);
    };
  }, [pdfContentPanDrag]);

  function startPdfContentPan(event: React.PointerEvent<HTMLElement>) {
    if (pdfContentPanDrag || event.button !== 0) return;
    const mainView = mainViewRef.current;
    if (!mainView) return;

    syncPdfMainViewScrollability();
    const overflows =
      mainView.scrollHeight > mainView.clientHeight + 1 ||
      mainView.scrollWidth > mainView.clientWidth + 1;
    if (!overflows) return;

    event.preventDefault();
    event.stopPropagation();
    mainView.setPointerCapture(event.pointerId);
    setPdfContentPanDrag({
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: mainView.scrollLeft,
      startScrollTop: mainView.scrollTop,
    });
  }

  function startDialogMove(event: React.PointerEvent<HTMLElement>) {
    if (dialogResizeDrag) return;
    if (event.button !== 0) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("button, input, select, textarea, a")
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    setDialogMoveDrag({
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRect: dialogRect,
    });
  }

  function startDialogResize(
    handle: DialogResizeHandle,
    event: React.PointerEvent<HTMLDivElement>,
  ) {
    event.preventDefault();
    event.stopPropagation();
    setDialogResizeDrag({
      handle,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRect: dialogRect,
    });
  }

  const requestClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setPdfDocument(null);
    setLoadError(null);
    setSelectedPage(1);
    setZoom(1);
    setFitScale(1);
    setThumbnails({});
    setPageDimensions(null);

    async function loadPdf() {
      const pdf = await loadPdfDocumentFromUrl(url);
      if (cancelled) return;

      if (!pdf) {
        setLoadError("Could not open this PDF.");
        return;
      }

      setPdfDocument(pdf);

      try {
        const response = await fetch(url, { credentials: "include" });
        if (response.ok) {
          const dimensions = await readPdfFirstPageDimensions(
            await response.arrayBuffer(),
          );
          if (!cancelled && dimensions) {
            setPageDimensions(dimensions);
          }
        }
      } catch {
        // Modal still opens; sizing falls back to defaults.
      }
    }

    void loadPdf();
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    if (!pdfDocument) return;
    const activePdf = pdfDocument;

    let cancelled = false;

    async function renderThumbnails() {
      for (let page = 1; page <= activePdf.numPages; page++) {
        if (cancelled) return;
        const dataUrl = await renderPdfPageThumbnailDataUrl(activePdf, page);
        if (!dataUrl) continue;
        setThumbnails((current) =>
          current[page] === dataUrl ? current : { ...current, [page]: dataUrl },
        );
      }
    }

    void renderThumbnails();
    return () => {
      cancelled = true;
    };
  }, [pdfDocument]);

  useLayoutEffect(() => {
    const mainView = mainViewRef.current;
    if (!mainView) return;

    function measureMainView() {
      if (!mainView) return;
      const rect = mainView.getBoundingClientRect();
      setMainViewSize({
        width: Math.max(0, rect.width - PDF_MAIN_VIEW_PADDING_PX * 2),
        height: Math.max(0, rect.height - PDF_MAIN_VIEW_PADDING_PX * 2),
      });
    }

    measureMainView();

    const observer = new ResizeObserver(() => {
      measureMainView();
    });
    observer.observe(mainView);
    return () => observer.disconnect();
  }, [dialogRect.height, dialogRect.width]);

  useEffect(() => {
    if (!pdfDocument || !mainCanvasRef.current) return;
    if (mainViewSize.width <= 0 || mainViewSize.height <= 0) return;

    let cancelled = false;

    async function renderMainPage() {
      const canvas = mainCanvasRef.current;
      if (!canvas || !pdfDocument) return;

      try {
        const page = await pdfDocument.getPage(selectedPage);
        const baseViewport = page.getViewport({ scale: 1 });
        const nextFitScale = Math.min(
          mainViewSize.width / Math.max(baseViewport.width, 1),
          mainViewSize.height / Math.max(baseViewport.height, 1),
        );
        const renderScale = Math.min(
          PDF_PREVIEW_MAX_RENDER_SCALE,
          nextFitScale * zoom,
        );
        if (cancelled) return;
        setFitScale(nextFitScale);
        await renderPdfPageToCanvas(pdfDocument, selectedPage, renderScale, canvas);
      } catch {
        if (!cancelled) {
          setLoadError("Could not render this page.");
        }
      }
    }

    void renderMainPage();
    return () => {
      cancelled = true;
    };
  }, [mainViewSize.height, mainViewSize.width, pdfDocument, selectedPage, zoom]);

  useLayoutEffect(() => {
    const mainView = mainViewRef.current;
    const canvas = mainCanvasRef.current;
    if (!mainView) return;

    syncPdfMainViewScrollability();

    const observer = new ResizeObserver(() => {
      syncPdfMainViewScrollability();
    });
    observer.observe(mainView);
    if (canvas) observer.observe(canvas);

    return () => observer.disconnect();
  }, [
    selectedPage,
    syncPdfMainViewScrollability,
    zoom,
    mainViewSize.height,
    mainViewSize.width,
    loadError,
  ]);

  useEffect(() => {
    const mainView = mainViewRef.current;
    if (!mainView) return;
    mainView.scrollTop = 0;
    mainView.scrollLeft = 0;
    syncPdfMainViewScrollability();
  }, [selectedPage, zoom, syncPdfMainViewScrollability]);

  useEffect(() => {
    function handleResize() {
      setViewportTick((tick) => tick + 1);
      if (dialogUserAdjustedRef.current) {
        setDialogRect((current) => clampPdfPreviewDialogRect(current));
      }
    }

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    lockPdfPreviewModalBodyScroll();
    return () => {
      unlockPdfPreviewModalBodyScroll();
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!isTopmost) return;
        event.preventDefault();
        event.stopPropagation();
        requestClose();
        return;
      }

      if (!isTopmost || !pdfDocument) return;

      const mod = event.metaKey || event.ctrlKey;
      if (mod && (event.key === "=" || event.key === "+")) {
        event.preventDefault();
        changeZoom(PDF_PREVIEW_ZOOM_STEP);
        return;
      }
      if (mod && event.key === "-") {
        event.preventDefault();
        changeZoom(-PDF_PREVIEW_ZOOM_STEP);
        return;
      }
      if (mod && event.key === "0") {
        event.preventDefault();
        setZoom(1);
        return;
      }

      if (event.key === "ArrowDown" || event.key === "PageDown") {
        event.preventDefault();
        setSelectedPage((current) => Math.min(pdfDocument.numPages, current + 1));
      } else if (event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        setSelectedPage((current) => Math.max(1, current - 1));
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [changeZoom, isTopmost, pdfDocument, requestClose]);

  const displayTitle = title.trim() || "PDF";
  const pageCount = pdfDocument?.numPages ?? 0;

  return createPortal(
    <div
      className="task-detail-pdf-preview fixed inset-0 flex cursor-auto flex-col"
      style={{ zIndex: TASK_DETAIL_PDF_PREVIEW_Z_BASE + stackLevel }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleElementId}
    >
      <div
        className="absolute inset-0 z-0 cursor-auto"
        aria-hidden="true"
        onClick={requestClose}
      />
      <div
        className="pointer-events-auto fixed relative z-10 flex min-h-0 flex-col overflow-hidden rounded-[26px] border border-white/10 bg-zinc-100 shadow-[0_24px_60px_rgba(15,23,42,0.28)] dark:bg-zinc-900 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
        style={{
          left: dialogRect.left,
          top: dialogRect.top,
          width: dialogRect.width,
          height: dialogRect.height,
        }}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {DIALOG_RESIZE_HANDLES.map((handle) => (
          <div
            key={handle.id}
            role="presentation"
            aria-hidden="true"
            className={`absolute z-30 touch-none ${handle.hitClassName}`}
            onPointerDown={(event) => startDialogResize(handle.id, event)}
          />
        ))}
        <header
          className="flex shrink-0 cursor-grab items-center gap-3 border-b border-zinc-200/80 bg-white/95 px-3 py-2.5 active:cursor-grabbing dark:border-zinc-700/80 dark:bg-zinc-950/95"
          onPointerDown={startDialogMove}
        >
            <h2
              id={titleElementId}
              className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100"
              title={displayTitle}
            >
              {displayTitle}
            </h2>
            {pageCount > 0 ? (
              <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                Page {selectedPage} of {pageCount}
              </span>
            ) : null}
            {pdfDocument ? (
              <div
                className="flex shrink-0 items-center gap-1"
                aria-label="PDF zoom"
              >
                <button
                  type="button"
                  aria-label="Zoom out"
                  title="Zoom out"
                  onClick={() => changeZoom(-PDF_PREVIEW_ZOOM_STEP)}
                  disabled={zoom <= PDF_PREVIEW_MIN_ZOOM}
                  className={`${PDF_CONTROL_BUTTON_CLASS} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <LuMinus className="size-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Reset zoom to fit"
                  title="Reset zoom to fit"
                  onClick={() => setZoom(1)}
                  disabled={zoom === 1}
                  className="task-detail-image-control-surface min-w-[42px] cursor-pointer rounded-full px-1.5 py-1 text-center text-[11px] font-medium tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:cursor-default disabled:opacity-60"
                >
                  {displayZoomPercent}%
                </button>
                <button
                  type="button"
                  aria-label="Zoom in"
                  title="Zoom in"
                  onClick={() => changeZoom(PDF_PREVIEW_ZOOM_STEP)}
                  disabled={zoom >= PDF_PREVIEW_MAX_ZOOM}
                  className={`${PDF_CONTROL_BUTTON_CLASS} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <LuPlus className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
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

          <div className="flex min-h-0 flex-1 overflow-hidden bg-white dark:bg-zinc-950">
            <aside
              className="flex min-h-0 shrink-0 flex-col border-r border-zinc-200/90 bg-zinc-50/90 dark:border-zinc-800 dark:bg-zinc-900/80"
              style={{ width: PDF_MODAL_SIDEBAR_WIDTH_PX }}
              aria-label="PDF pages"
            >
              <div className="shrink-0 border-b border-zinc-200/70 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                Pages
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {pdfDocument ? (
                  <ul className="flex flex-col gap-2">
                    {Array.from({ length: pdfDocument.numPages }, (_, index) => {
                      const pageNumber = index + 1;
                      const isActive = pageNumber === selectedPage;
                      const thumbnail = thumbnails[pageNumber];

                      return (
                        <li key={pageNumber}>
                          <button
                            type="button"
                            onClick={() => setSelectedPage(pageNumber)}
                            aria-current={isActive ? "page" : undefined}
                            className={`flex w-full flex-col gap-1 rounded-xl border px-2 py-2 text-left transition-colors ${
                              isActive
                                ? "border-sky-500 bg-white shadow-sm dark:border-sky-400 dark:bg-zinc-950"
                                : "border-transparent bg-transparent hover:border-zinc-200 hover:bg-white/80 dark:hover:border-zinc-700 dark:hover:bg-zinc-950/70"
                            }`}
                          >
                            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                              Page {pageNumber}
                            </span>
                            <span className="flex min-h-[84px] items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
                              {thumbnail ? (
                                <img
                                  src={thumbnail}
                                  alt={`Page ${pageNumber} thumbnail`}
                                  className="block max-h-[120px] w-full object-contain"
                                  draggable={false}
                                />
                              ) : (
                                <span className="px-2 text-[10px] text-zinc-400">
                                  Loading…
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="px-1 py-2 text-xs text-zinc-500">Loading pages…</p>
                )}
              </div>
            </aside>

            <section
              ref={mainViewRef}
              className={`task-detail-pdf-preview-main-view min-h-0 flex-1 overflow-auto bg-[#f4f5f7] dark:bg-zinc-900 ${
                pdfContentPanDrag
                  ? "cursor-grabbing select-none"
                  : canPanPdfContent
                    ? "cursor-grab"
                    : ""
              }`}
              aria-label="PDF page content"
              onPointerDown={startPdfContentPan}
            >
              {loadError ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                  <p className="text-sm text-zinc-600 dark:text-zinc-300">
                    {loadError}
                  </p>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Open PDF in a new tab
                  </a>
                </div>
              ) : (
                <div
                  className="box-border flex min-h-full min-w-full items-start justify-center"
                  style={{ padding: PDF_MAIN_VIEW_PADDING_PX }}
                >
                  <canvas
                    ref={mainCanvasRef}
                    className="block shrink-0 rounded-md bg-white shadow-sm ring-1 ring-zinc-200/80 dark:ring-zinc-700/80"
                    draggable={false}
                  />
                </div>
              )}
            </section>
          </div>
      </div>
    </div>,
    document.body,
  );
}