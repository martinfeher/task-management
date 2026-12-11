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
import {
  LuCheck,
  LuDownload,
  LuExternalLink,
  LuMinus,
  LuPlus,
  LuScanText,
  LuTrash2,
  LuType,
  LuUndo2,
  LuX,
} from "react-icons/lu";
import { TaskDetailImageCropModal } from "./task-detail-image-crop-modal";
import {
  ANNOTATION_COLORS,
  ANNOTATION_FONT_FAMILY,
  ANNOTATION_FONT_SIZES,
  ANNOTATION_FONT_WEIGHT,
  ANNOTATION_LINE_HEIGHT,
  DEFAULT_ANNOTATION_FONT_SIZE,
  annotationFontPx,
} from "@/lib/image-annotate";
import {
  DEFAULT_PDF_ANNOTATION_COLOR,
  renderAnnotatedPdf,
  type PdfTextAnnotation,
  type RenderedAnnotatedPdf,
} from "@/lib/pdf-annotate";
import { downloadFileFromUrl } from "@/lib/note-pdf-download";
import {
  computePdfPreviewModalSize,
  getDefaultPdfPreviewModalSize,
  getPdfPreviewModalMinShellHeight,
  PDF_PREVIEW_MODAL_MIN_HEIGHT_PX,
  loadPdfDocumentFromUrl,
  PDF_PREVIEW_MODAL_MIN_WIDTH,
  renderPdfPageThumbnailDataUrl,
  renderPdfPageToCanvas,
  type PdfJsDocument,
  type PdfPageDimensions,
} from "@/lib/pdf-first-page-preview";
import {
  PDF_PREVIEW_DIALOG_RESIZE_HANDLES,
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
  /** When set, enables Add text annotate mode and persists the burned PDF. */
  onApplyAnnotations?: (result: RenderedAnnotatedPdf) => Promise<void>;
  /** Open directly into add-text mode once the PDF has loaded. */
  startInAnnotateMode?: boolean;
  /** Open the region OCR picker once the PDF has loaded. */
  startInExtractTextMode?: boolean;
  /** PDF already has burned-in annotations that can be reverted. */
  canRemoveApplied?: boolean;
  onRemoveApplied?: () => void;
  /** Inserts OCR text from a selected page region into the task body. */
  onInsertExtractedText?: (text: string) => Promise<void> | void;
  /** Sends OCR text to the anchored extract review UI in the task editor. */
  onExtractedTextForReview?: (text: string) => void | Promise<void>;
};

type AnnotationDragState = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  startItemX: number;
  startItemY: number;
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  displayScale: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function isFormField(target: EventTarget | null) {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement
  );
}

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
/** Minimum PDF.js scale when rasterizing a page for Tesseract. */
const PDF_OCR_MIN_RENDER_SCALE = 2;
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

const PDF_PAGE_GAP_PX = 16;
const PDF_PAGE_VISIBLE_ROOT_MARGIN_PX = 240;

type PdfContentPanDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  startScrollLeft: number;
  startScrollTop: number;
  scrollableX: boolean;
  scrollableY: boolean;
};

function readPdfElementScrollTop(
  scrollContainer: HTMLDivElement,
  element: HTMLElement,
) {
  const containerRect = scrollContainer.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();
  return scrollContainer.scrollTop + (elementRect.top - containerRect.top);
}

function resolvePdfPageFromScrollPosition(
  mainView: HTMLDivElement,
  slotElements: Iterable<HTMLElement>,
): number | null {
  const viewMid =
    mainView.getBoundingClientRect().top + mainView.clientHeight * 0.35;
  let bestPage: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const element of slotElements) {
    const page = Number(element.dataset.page);
    if (!Number.isFinite(page) || page < 1) continue;

    const rect = element.getBoundingClientRect();
    if (viewMid < rect.top || viewMid > rect.bottom) continue;

    const distance = Math.abs(viewMid - (rect.top + rect.height / 2));
    if (distance < bestDistance) {
      bestDistance = distance;
      bestPage = page;
    }
  }

  if (bestPage !== null) return bestPage;

  for (const element of slotElements) {
    const page = Number(element.dataset.page);
    if (!Number.isFinite(page) || page < 1) continue;
    if (element.getBoundingClientRect().top <= viewMid) {
      bestPage = page;
    }
  }

  return bestPage;
}

function readMainViewAxisOverflow(mainView: HTMLDivElement) {
  return {
    x: mainView.scrollWidth > mainView.clientWidth + 1,
    y: mainView.scrollHeight > mainView.clientHeight + 1,
  };
}

function clampPdfPreviewDialogRect(rect: DialogRect): DialogRect {
  if (typeof window === "undefined") return rect;

  const maxWidth = window.innerWidth - PDF_MODAL_VIEWPORT_INSET_PX * 2;
  const maxHeight = window.innerHeight - PDF_MODAL_VIEWPORT_INSET_PX * 2;
  const minWidth = Math.min(PDF_PREVIEW_MODAL_MIN_WIDTH, maxWidth);
  const width = Math.min(Math.max(rect.width, minWidth), maxWidth);
  const height = Math.min(
    Math.max(rect.height, getPdfPreviewModalMinShellHeight()),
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
  onApplyAnnotations,
  startInAnnotateMode = false,
  startInExtractTextMode = false,
  canRemoveApplied = false,
  onRemoveApplied,
  onInsertExtractedText,
  onExtractedTextForReview,
}: TaskDetailPdfPreviewModalProps) {
  const titleElementId = useId();
  const canAnnotate = typeof onApplyAnnotations === "function";
  const canExtractText =
    typeof onInsertExtractedText === "function" ||
    typeof onExtractedTextForReview === "function";
  const [pdfDocument, setPdfDocument] = useState<PdfJsDocument | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPage, setSelectedPage] = useState(1);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [pageDimensions, setPageDimensions] = useState<PdfPageDimensions | null>(
    null,
  );
  const [viewportTick, setViewportTick] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pageLayouts, setPageLayouts] = useState<PdfPageDimensions[]>([]);
  const [visiblePages, setVisiblePages] = useState<Set<number>>(
    () => new Set(),
  );
  const [mainViewSize, setMainViewSize] = useState({ width: 0, height: 0 });
  const mainViewRef = useRef<HTMLDivElement>(null);
  const pageSlotElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const pageCanvasElementsRef = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const pageRenderGenerationRef = useRef(0);
  const pageRenderCancelRef = useRef<Map<number, () => void>>(new Map());
  const scrollSyncFrameRef = useRef<number | null>(null);
  const selectedPageRef = useRef(1);
  const dialogUserAdjustedRef = useRef(false);
  const nextAnnotationIdRef = useRef(1);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [dialogRect, setDialogRect] = useState<DialogRect>(() =>
    centeredPdfDialogRect(900, PDF_PREVIEW_MODAL_MIN_HEIGHT_PX),
  );
  const [dialogResizeDrag, setDialogResizeDrag] =
    useState<DialogResizeDrag | null>(null);
  const [dialogMoveDrag, setDialogMoveDrag] = useState<DialogMoveDrag | null>(
    null,
  );
  const [pdfContentPanDrag, setPdfContentPanDrag] =
    useState<PdfContentPanDrag | null>(null);
  const [canPanPdfContent, setCanPanPdfContent] = useState(false);

  const [isAnnotating, setIsAnnotating] = useState(false);
  const [annotations, setAnnotations] = useState<PdfTextAnnotation[]>([]);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<
    string | null
  >(null);
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(
    null,
  );
  const [annotationColor, setAnnotationColor] = useState<string>(
    DEFAULT_PDF_ANNOTATION_COLOR,
  );
  const [annotationFontSize, setAnnotationFontSize] = useState<number>(
    DEFAULT_ANNOTATION_FONT_SIZE,
  );
  const [annotationDrag, setAnnotationDrag] =
    useState<AnnotationDragState | null>(null);
  const [isApplyingAnnotations, setIsApplyingAnnotations] = useState(false);
  const [annotateError, setAnnotateError] = useState<string | null>(null);
  const [showAnnotateDiscardConfirm, setShowAnnotateDiscardConfirm] =
    useState(false);
  const [extractPageImageSrc, setExtractPageImageSrc] = useState<string | null>(
    null,
  );
  const [extractReviewText, setExtractReviewText] = useState<string | null>(
    null,
  );
  const [extractInserting, setExtractInserting] = useState(false);
  const [isPreparingExtract, setIsPreparingExtract] = useState(false);
  const pendingAutoExtractRef = useRef(startInExtractTextMode);

  const changeZoom = useCallback((delta: number) => {
    setZoom((current) => clampPdfPreviewZoom(current + delta));
  }, []);

  const handleDownloadPdf = useCallback(async () => {
    const fileName = title.trim() || "PDF";
    try {
      await downloadFileFromUrl(url, fileName);
    } catch {
      // Keep the modal open; open-in-tab remains available.
    }
  }, [url, title]);

  const handleInsertExtractedText = useCallback(async () => {
    const text = extractReviewText?.trim();
    if (!text || !onInsertExtractedText) return;
    setExtractInserting(true);
    try {
      await onInsertExtractedText(text);
      setExtractReviewText(null);
    } finally {
      setExtractInserting(false);
    }
  }, [extractReviewText, onInsertExtractedText]);

  const fitScale = useMemo(() => {
    if (pageLayouts.length === 0 || mainViewSize.width <= 0) return 1;
    const maxPageWidth = Math.max(
      ...pageLayouts.map((layout) => layout.width),
      1,
    );
    return mainViewSize.width / maxPageWidth;
  }, [mainViewSize.width, pageLayouts]);

  const displayZoomPercent = Math.round(fitScale * zoom * 100);
  const displayScale = fitScale * zoom;
  const renderScale = Math.min(
    PDF_PREVIEW_MAX_RENDER_SCALE,
    displayScale,
  );

  const startPdfTextExtract = useCallback(async () => {
    if (
      !pdfDocument ||
      isAnnotating ||
      isApplyingAnnotations ||
      extractPageImageSrc ||
      isPreparingExtract
    ) {
      return;
    }

    const layout = pageLayouts[selectedPage - 1];
    const ocrScale = Math.min(
      PDF_PREVIEW_MAX_RENDER_SCALE,
      Math.max(
        renderScale,
        PDF_OCR_MIN_RENDER_SCALE,
        layout ? 1200 / Math.max(layout.width, 1) : PDF_OCR_MIN_RENDER_SCALE,
      ),
    );

    setIsPreparingExtract(true);
    try {
      const canvas = document.createElement("canvas");
      const rendered = await renderPdfPageToCanvas(
        pdfDocument,
        selectedPage,
        ocrScale,
        canvas,
      );
      if (!rendered || canvas.width <= 0 || canvas.height <= 0) return;
      setExtractPageImageSrc(canvas.toDataURL("image/png"));
    } finally {
      setIsPreparingExtract(false);
    }
  }, [
    extractPageImageSrc,
    isAnnotating,
    isApplyingAnnotations,
    isPreparingExtract,
    pageLayouts,
    pdfDocument,
    renderScale,
    selectedPage,
  ]);

  useEffect(() => {
    if (!pendingAutoExtractRef.current || !pdfDocument || loadError) return;
    if (startInAnnotateMode) {
      pendingAutoExtractRef.current = false;
      return;
    }

    pendingAutoExtractRef.current = false;
    void startPdfTextExtract();
  }, [
    loadError,
    pdfDocument,
    startInAnnotateMode,
    startPdfTextExtract,
  ]);

  const pageSlots = useMemo(() => {
    if (pageLayouts.length === 0) return [];

    return pageLayouts.map((layout, index) => {
      const pageNumber = index + 1;
      return {
        pageNumber,
        layoutWidth: layout.width,
        layoutHeight: layout.height,
        width: Math.max(1, Math.round(layout.width * fitScale * zoom)),
        height: Math.max(1, Math.round(layout.height * fitScale * zoom)),
      };
    });
  }, [fitScale, pageLayouts, zoom]);

  const filledAnnotations = annotations.filter(
    (item) => item.text.trim() !== "",
  );
  const hasUnappliedAnnotations = filledAnnotations.length > 0;
  const activeAnnotationId = editingAnnotationId ?? selectedAnnotationId;
  const activeAnnotation = activeAnnotationId
    ? (annotations.find((item) => item.id === activeAnnotationId) ?? null)
    : null;

  useEffect(() => {
    selectedPageRef.current = selectedPage;
  }, [selectedPage]);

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
    const { x, y } = readMainViewAxisOverflow(mainView);
    setCanPanPdfContent(x || y);
  }, []);

  const pageCount = pdfDocument?.numPages ?? 0;

  const scrollToPdfPage = useCallback(
    (pageNumber: number, behavior: ScrollBehavior = "smooth") => {
      const mainView = mainViewRef.current;
      const slot = pageSlotElementsRef.current.get(pageNumber);
      if (!mainView || !slot) return;

      const targetTop = Math.max(
        0,
        readPdfElementScrollTop(mainView, slot) - PDF_MAIN_VIEW_PADDING_PX,
      );
      mainView.scrollTo({ top: targetTop, behavior });
    },
    [],
  );

  const syncSelectedPageFromScroll = useCallback(() => {
    const mainView = mainViewRef.current;
    if (!mainView || pageSlotElementsRef.current.size === 0) return;

    const resolved = resolvePdfPageFromScrollPosition(
      mainView,
      pageSlotElementsRef.current.values(),
    );
    if (!resolved || resolved === selectedPageRef.current) return;

    selectedPageRef.current = resolved;
    setSelectedPage(resolved);
  }, []);

  const queueSelectedPageSync = useCallback(() => {
    if (scrollSyncFrameRef.current !== null) return;
    scrollSyncFrameRef.current = window.requestAnimationFrame(() => {
      scrollSyncFrameRef.current = null;
      syncSelectedPageFromScroll();
    });
  }, [syncSelectedPageFromScroll]);

  const jumpToPdfPage = useCallback(
    (pageNumber: number) => {
      const nextPage = Math.max(1, Math.min(pageCount, pageNumber));
      selectedPageRef.current = nextPage;
      setSelectedPage(nextPage);
      scrollToPdfPage(nextPage);
    },
    [pageCount, scrollToPdfPage],
  );

  useEffect(() => {
    if (!pdfContentPanDrag) return;

    const mainView = mainViewRef.current;
    const {
      pointerId,
      startX,
      startY,
      startScrollLeft,
      startScrollTop,
      scrollableX,
      scrollableY,
    } = pdfContentPanDrag;

    function onPointerMove(event: PointerEvent) {
      if (event.pointerId !== pointerId || !mainView) return;

      const deltaX = event.clientX - startX;
      const deltaY = event.clientY - startY;

      if (scrollableX) {
        const maxScrollLeft = mainView.scrollWidth - mainView.clientWidth;
        mainView.scrollLeft = Math.min(
          maxScrollLeft,
          Math.max(0, startScrollLeft - deltaX),
        );
      }

      if (scrollableY) {
        const maxScrollTop = mainView.scrollHeight - mainView.clientHeight;
        mainView.scrollTop = Math.min(
          maxScrollTop,
          Math.max(0, startScrollTop - deltaY),
        );
      }

      queueSelectedPageSync();
    }

    function endPan(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      mainView?.releasePointerCapture(pointerId);
      setPdfContentPanDrag(null);
      queueSelectedPageSync();
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endPan);
    window.addEventListener("pointercancel", endPan);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", endPan);
      window.removeEventListener("pointercancel", endPan);
    };
  }, [pdfContentPanDrag, queueSelectedPageSync]);

  function startPdfContentPan(event: React.PointerEvent<HTMLElement>) {
    if (pdfContentPanDrag || event.button !== 0 || !pdfDocument) return;
    // Annotate mode uses clicks to place text; pan still works from empty chrome.
    if (isAnnotating && event.target !== event.currentTarget) return;
    const mainView = mainViewRef.current;
    if (!mainView) return;

    syncPdfMainViewScrollability();
    const { x: scrollableX, y: scrollableY } = readMainViewAxisOverflow(mainView);

    if (!scrollableX && !scrollableY) return;

    event.preventDefault();
    event.stopPropagation();
    mainView.setPointerCapture(event.pointerId);

    setPdfContentPanDrag({
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: mainView.scrollLeft,
      startScrollTop: mainView.scrollTop,
      scrollableX,
      scrollableY,
    });
  }

  function resetAnnotationDraft() {
    setAnnotations([]);
    setSelectedAnnotationId(null);
    setEditingAnnotationId(null);
    setAnnotationDrag(null);
    setAnnotateError(null);
    setShowAnnotateDiscardConfirm(false);
  }

  function enterAnnotateMode() {
    if (!canAnnotate || !pdfDocument || isApplyingAnnotations) return;
    setIsAnnotating(true);
    setAnnotateError(null);
    setShowAnnotateDiscardConfirm(false);
  }

  const hasAutoEnteredAnnotateRef = useRef(false);
  useEffect(() => {
    hasAutoEnteredAnnotateRef.current = false;
  }, [url]);

  useEffect(() => {
    if (
      !startInAnnotateMode ||
      hasAutoEnteredAnnotateRef.current ||
      !pdfDocument ||
      loadError
    ) {
      return;
    }
    hasAutoEnteredAnnotateRef.current = true;
    enterAnnotateMode();
  }, [pdfDocument, loadError, startInAnnotateMode]);

  function exitAnnotateMode() {
    setIsAnnotating(false);
    resetAnnotationDraft();
  }

  function updateSelectedAnnotation(
    patch: Partial<Pick<PdfTextAnnotation, "color" | "fontSize" | "text">>,
  ) {
    if (!activeAnnotationId) return;
    setAnnotations((prev) =>
      prev.map((item) =>
        item.id === activeAnnotationId ? { ...item, ...patch } : item,
      ),
    );
  }

  function deleteActiveAnnotation() {
    if (!activeAnnotationId) return;
    setAnnotations((prev) =>
      prev.filter((item) => item.id !== activeAnnotationId),
    );
    setSelectedAnnotationId(null);
    setEditingAnnotationId(null);
  }

  function stopEditingAnnotation() {
    setEditingAnnotationId((current) => {
      if (!current) return null;
      setAnnotations((prev) => {
        const item = prev.find((candidate) => candidate.id === current);
        if (item && item.text.trim() === "") {
          return prev.filter((candidate) => candidate.id !== current);
        }
        return prev;
      });
      return null;
    });
  }

  function startEditingAnnotation(id: string) {
    setSelectedAnnotationId(id);
    setEditingAnnotationId(id);
    window.setTimeout(() => {
      const field = textareaRef.current;
      if (!field) return;
      field.focus();
      field.select();
    }, 0);
  }

  function handlePageOverlayPointerDown(
    pageNumber: number,
    pageWidth: number,
    pageHeight: number,
    event: React.PointerEvent<HTMLDivElement>,
  ) {
    if (!isAnnotating || isApplyingAnnotations || event.button !== 0) return;
    if (event.target !== event.currentTarget) return;

    event.preventDefault();
    event.stopPropagation();

    if (editingAnnotationId !== null) {
      stopEditingAnnotation();
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const scale = displayScale > 0 ? displayScale : 1;
    const fontPx = annotationFontPx(annotationFontSize, pageWidth);
    const id = `pdf-annotation-${nextAnnotationIdRef.current++}`;
    const item: PdfTextAnnotation = {
      id,
      pageNumber,
      text: "",
      x: clamp((event.clientX - rect.left) / scale, 0, pageWidth - 4),
      y: clamp(
        (event.clientY - rect.top) / scale -
          (fontPx * ANNOTATION_LINE_HEIGHT) / 2,
        0,
        pageHeight - 4,
      ),
      fontSize: annotationFontSize,
      color: annotationColor,
    };

    setAnnotations((prev) => [...prev, item]);
    setSelectedAnnotationId(id);
    startEditingAnnotation(id);
  }

  function getAnnotationDragProps(item: PdfTextAnnotation) {
    const layout = pageLayouts[item.pageNumber - 1];
    const pageWidth = layout?.width ?? 1;
    const pageHeight = layout?.height ?? 1;

    return {
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
        if (!isAnnotating || isApplyingAnnotations || event.button !== 0) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();

        if (editingAnnotationId !== null && editingAnnotationId !== item.id) {
          stopEditingAnnotation();
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        setSelectedAnnotationId(item.id);
        setAnnotationDrag({
          id: item.id,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startItemX: item.x,
          startItemY: item.y,
          pageNumber: item.pageNumber,
          pageWidth,
          pageHeight,
          displayScale: displayScale > 0 ? displayScale : 1,
        });
      },
      onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
        if (
          !annotationDrag ||
          annotationDrag.pointerId !== event.pointerId ||
          annotationDrag.id !== item.id
        ) {
          return;
        }

        const dx =
          (event.clientX - annotationDrag.startX) / annotationDrag.displayScale;
        const dy =
          (event.clientY - annotationDrag.startY) / annotationDrag.displayScale;

        setAnnotations((prev) =>
          prev.map((candidate) =>
            candidate.id === annotationDrag.id
              ? {
                  ...candidate,
                  x: clamp(
                    annotationDrag.startItemX + dx,
                    0,
                    annotationDrag.pageWidth - 4,
                  ),
                  y: clamp(
                    annotationDrag.startItemY + dy,
                    0,
                    annotationDrag.pageHeight - 4,
                  ),
                }
              : candidate,
          ),
        );
      },
      onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
        if (annotationDrag?.pointerId !== event.pointerId) return;
        setAnnotationDrag(null);
      },
      onPointerCancel: (event: React.PointerEvent<HTMLElement>) => {
        if (annotationDrag?.pointerId !== event.pointerId) return;
        setAnnotationDrag(null);
      },
    };
  }

  const handleApplyAnnotations = useCallback(async () => {
    if (
      !onApplyAnnotations ||
      !hasUnappliedAnnotations ||
      isApplyingAnnotations
    ) {
      return;
    }

    setIsApplyingAnnotations(true);
    setAnnotateError(null);

    try {
      const result = await renderAnnotatedPdf(url, filledAnnotations, {
        fileName: title,
      });
      await onApplyAnnotations(result);
      setIsAnnotating(false);
      setAnnotations([]);
      setSelectedAnnotationId(null);
      setEditingAnnotationId(null);
      setAnnotationDrag(null);
      setShowAnnotateDiscardConfirm(false);
      setAnnotateError(null);
      setIsApplyingAnnotations(false);
    } catch (error) {
      setAnnotateError(
        error instanceof Error
          ? error.message
          : "Could not apply text to this PDF.",
      );
      setIsApplyingAnnotations(false);
    }
  }, [
    filledAnnotations,
    hasUnappliedAnnotations,
    isApplyingAnnotations,
    onApplyAnnotations,
    title,
    url,
  ]);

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
    if (isApplyingAnnotations) return;
    if (isAnnotating && hasUnappliedAnnotations) {
      setShowAnnotateDiscardConfirm(true);
      return;
    }
    if (isAnnotating) {
      setIsAnnotating(false);
      setAnnotations([]);
      setSelectedAnnotationId(null);
      setEditingAnnotationId(null);
      setAnnotationDrag(null);
      setAnnotateError(null);
      setShowAnnotateDiscardConfirm(false);
      return;
    }
    onClose();
  }, [hasUnappliedAnnotations, isAnnotating, isApplyingAnnotations, onClose]);

  useEffect(() => {
    let cancelled = false;
    setPdfDocument(null);
    setLoadError(null);
    setSelectedPage(1);
    selectedPageRef.current = 1;
    setZoom(1);
    setThumbnails({});
    setPageDimensions(null);
    setPageLayouts([]);
    setVisiblePages(new Set());
    pageSlotElementsRef.current.clear();
    pageCanvasElementsRef.current.clear();
    setIsAnnotating(false);
    setAnnotations([]);
    setSelectedAnnotationId(null);
    setEditingAnnotationId(null);
    setAnnotationDrag(null);
    setAnnotateError(null);
    setShowAnnotateDiscardConfirm(false);
    setIsApplyingAnnotations(false);

    async function loadPdf() {
      const pdf = await loadPdfDocumentFromUrl(url);
      if (cancelled) return;

      if (!pdf) {
        setLoadError("Could not open this PDF.");
        return;
      }

      setPdfDocument(pdf);

      const layouts: PdfPageDimensions[] = [];
      try {
        for (let page = 1; page <= pdf.numPages; page++) {
          if (cancelled) return;
          const pdfPage = await pdf.getPage(page);
          const viewport = pdfPage.getViewport({ scale: 1 });
          layouts.push({
            width: Math.max(1, viewport.width),
            height: Math.max(1, viewport.height),
          });
        }
      } catch {
        if (!cancelled) {
          setLoadError("Could not read this PDF.");
        }
        return;
      }

      if (cancelled) return;
      setPageLayouts(layouts);
      setPageDimensions(layouts[0] ?? null);
      setVisiblePages(new Set(layouts.length > 0 ? [1] : []));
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

  useLayoutEffect(() => {
    const mainView = mainViewRef.current;
    if (!mainView || pageCount === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        setVisiblePages((current) => {
          const next = new Set(current);
          for (const entry of entries) {
            const page = Number((entry.target as HTMLElement).dataset.page);
            if (!Number.isFinite(page) || page < 1) continue;
            if (entry.isIntersecting) {
              next.add(page);
            } else {
              next.delete(page);
            }
          }
          return next;
        });
      },
      {
        root: mainView,
        rootMargin: `${PDF_PAGE_VISIBLE_ROOT_MARGIN_PX}px 0px`,
        threshold: 0.01,
      },
    );

    for (const element of pageSlotElementsRef.current.values()) {
      observer.observe(element);
    }

    return () => observer.disconnect();
  }, [pageCount, pageSlots]);

  const visiblePageList = useMemo(
    () =>
      [...visiblePages].sort((a, b) => a - b).join(","),
    [visiblePages],
  );

  useLayoutEffect(() => {
    if (!pdfDocument || renderScale <= 0) return;
    if (!visiblePageList) return;

    const pagesToRender = visiblePageList
      .split(",")
      .map((value) => Number(value))
      .filter((page) => Number.isFinite(page) && page > 0);
    if (pagesToRender.length === 0) return;

    const generation = pageRenderGenerationRef.current + 1;
    pageRenderGenerationRef.current = generation;
    let cancelled = false;
    const activePdf = pdfDocument;

    for (const [pageNumber, cancel] of pageRenderCancelRef.current) {
      if (!pagesToRender.includes(pageNumber)) {
        cancel();
        pageRenderCancelRef.current.delete(pageNumber);
      }
    }

    async function renderVisiblePages() {
      for (const pageNumber of pagesToRender) {
        if (cancelled || generation !== pageRenderGenerationRef.current) return;

        const canvas = pageCanvasElementsRef.current.get(pageNumber);
        if (!canvas) continue;

        const cancelPrevious = pageRenderCancelRef.current.get(pageNumber);
        try {
          await renderPdfPageToCanvas(
            activePdf,
            pageNumber,
            renderScale,
            canvas,
            {
              cancelPrevious,
              onTask: (cancel) => {
                pageRenderCancelRef.current.set(pageNumber, cancel);
              },
            },
          );
          if (generation === pageRenderGenerationRef.current) {
            pageRenderCancelRef.current.delete(pageNumber);
          }
        } catch {
          if (
            !cancelled &&
            generation === pageRenderGenerationRef.current
          ) {
            pageRenderCancelRef.current.delete(pageNumber);
          }
        }
      }
    }

    void renderVisiblePages();
    return () => {
      cancelled = true;
      for (const cancel of pageRenderCancelRef.current.values()) {
        cancel();
      }
      pageRenderCancelRef.current.clear();
    };
  }, [pdfDocument, renderScale, visiblePageList, pageSlots]);

  useLayoutEffect(() => {
    const mainView = mainViewRef.current;
    if (!mainView) return;

    syncPdfMainViewScrollability();

    const observer = new ResizeObserver(() => {
      syncPdfMainViewScrollability();
    });
    observer.observe(mainView);

    return () => observer.disconnect();
  }, [
    pageCount,
    pageSlots,
    syncPdfMainViewScrollability,
    zoom,
    mainViewSize.height,
    mainViewSize.width,
    loadError,
  ]);

  useEffect(() => {
    const mainView = mainViewRef.current;
    if (!mainView) return;
    syncPdfMainViewScrollability();
  }, [pageSlots, syncPdfMainViewScrollability]);

  useEffect(() => {
    const mainView = mainViewRef.current;
    if (!mainView) return;

    function onScroll() {
      queueSelectedPageSync();
    }

    mainView.addEventListener("scroll", onScroll, { passive: true });
    return () => mainView.removeEventListener("scroll", onScroll);
  }, [queueSelectedPageSync]);

  useEffect(() => {
    return () => {
      if (scrollSyncFrameRef.current !== null) {
        window.cancelAnimationFrame(scrollSyncFrameRef.current);
      }
    };
  }, []);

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
        if (showAnnotateDiscardConfirm) {
          setShowAnnotateDiscardConfirm(false);
          return;
        }
        requestClose();
        return;
      }

      if (!isTopmost || !pdfDocument || isApplyingAnnotations) return;

      if (isAnnotating) {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          event.stopPropagation();
          void handleApplyAnnotations();
          return;
        }

        if (editingAnnotationId !== null) {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            event.stopPropagation();
            stopEditingAnnotation();
          }
          return;
        }

        if (
          selectedAnnotationId !== null &&
          !isFormField(event.target) &&
          (event.key === "Delete" || event.key === "Backspace")
        ) {
          event.preventDefault();
          event.stopPropagation();
          deleteActiveAnnotation();
          return;
        }

        if (
          selectedAnnotationId !== null &&
          !isFormField(event.target) &&
          ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
            event.key,
          )
        ) {
          const layout =
            pageLayouts[
              (annotations.find((item) => item.id === selectedAnnotationId)
                ?.pageNumber ?? 1) - 1
            ];
          if (!layout) return;

          event.preventDefault();
          event.stopPropagation();
          const step = (event.shiftKey ? 10 : 1) / Math.max(displayScale, 0.01);
          const dx =
            event.key === "ArrowLeft"
              ? -step
              : event.key === "ArrowRight"
                ? step
                : 0;
          const dy =
            event.key === "ArrowUp"
              ? -step
              : event.key === "ArrowDown"
                ? step
                : 0;

          setAnnotations((prev) =>
            prev.map((item) =>
              item.id === selectedAnnotationId
                ? {
                    ...item,
                    x: clamp(item.x + dx, 0, layout.width - 4),
                    y: clamp(item.y + dy, 0, layout.height - 4),
                  }
                : item,
            ),
          );
          return;
        }
      }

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

      if (isAnnotating) return;

      if (event.key === "ArrowDown" || event.key === "PageDown") {
        event.preventDefault();
        jumpToPdfPage(selectedPageRef.current + 1);
      } else if (event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        jumpToPdfPage(selectedPageRef.current - 1);
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [
    annotations,
    changeZoom,
    displayScale,
    editingAnnotationId,
    handleApplyAnnotations,
    isAnnotating,
    isApplyingAnnotations,
    isTopmost,
    jumpToPdfPage,
    pageLayouts,
    pdfDocument,
    requestClose,
    selectedAnnotationId,
    showAnnotateDiscardConfirm,
  ]);

  const displayTitle = title.trim() || "PDF";
  const canGrabPdfMainView =
    !isAnnotating &&
    (canPanPdfContent || pageCount > 1 || pageLayouts.length > 1);

  function getAnnotationTextStyle(item: PdfTextAnnotation): React.CSSProperties {
    const layout = pageLayouts[item.pageNumber - 1];
    const pageDisplayWidth = layout ? layout.width * displayScale : 0;
    return {
      fontSize: layout
        ? annotationFontPx(item.fontSize, pageDisplayWidth)
        : 0,
      color: item.color,
      lineHeight: ANNOTATION_LINE_HEIGHT,
      fontWeight: ANNOTATION_FONT_WEIGHT,
      fontFamily: ANNOTATION_FONT_FAMILY,
      whiteSpace: "pre",
    };
  }

  return (
    <>
      {extractPageImageSrc ? (
        <TaskDetailImageCropModal
          mode="extract-text"
          src={extractPageImageSrc}
          onCancel={() => setExtractPageImageSrc(null)}
          onRecognizedText={(text) => {
            setExtractPageImageSrc(null);
            if (onExtractedTextForReview) {
              void onExtractedTextForReview(text);
              return;
            }
            setExtractReviewText(text);
          }}
        />
      ) : null}
      {createPortal(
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
        className="task-detail-pdf-preview-shell pointer-events-auto fixed relative z-10 flex min-h-0 flex-col overflow-hidden border border-white/10 bg-zinc-100 shadow-[0_24px_60px_rgba(15,23,42,0.28)] dark:bg-zinc-900 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
        style={{
          left: dialogRect.left,
          top: dialogRect.top,
          width: dialogRect.width,
          height: dialogRect.height,
        }}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {PDF_PREVIEW_DIALOG_RESIZE_HANDLES.map((handle) => (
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
              {canExtractText && pdfDocument && !loadError ? (
                <button
                  type="button"
                  className={PDF_CONTROL_BUTTON_CLASS}
                  aria-label="Transcribe or extract text from PDF"
                  title="Transcribe/extract Text"
                  disabled={
                    isAnnotating ||
                    isApplyingAnnotations ||
                    isPreparingExtract ||
                    Boolean(extractPageImageSrc) ||
                    Boolean(extractReviewText)
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    void startPdfTextExtract();
                  }}
                >
                  <LuScanText className="size-[14px]" aria-hidden="true" />
                </button>
              ) : null}
              {canAnnotate && pdfDocument && !loadError ? (
                <button
                  type="button"
                  className={`${PDF_CONTROL_BUTTON_CLASS} ${
                    isAnnotating
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : ""
                  }`}
                  aria-label={isAnnotating ? "Exit add text" : "Add text"}
                  aria-pressed={isAnnotating}
                  title={isAnnotating ? "Exit add text" : "Annotate PDF"}
                  disabled={isApplyingAnnotations}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (isAnnotating) {
                      if (hasUnappliedAnnotations) {
                        setShowAnnotateDiscardConfirm(true);
                      } else {
                        exitAnnotateMode();
                      }
                    } else {
                      enterAnnotateMode();
                    }
                  }}
                >
                  <LuType className="size-[14px]" aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                className={PDF_CONTROL_BUTTON_CLASS}
                aria-label={`Download ${displayTitle}`}
                title="Download PDF"
                disabled={!pdfDocument || Boolean(loadError)}
                onClick={(event) => {
                  event.stopPropagation();
                  void handleDownloadPdf();
                }}
              >
                <LuDownload className="size-[14px]" aria-hidden="true" />
              </button>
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
                disabled={isApplyingAnnotations}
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
                            onClick={() => jumpToPdfPage(pageNumber)}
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
                isAnnotating
                  ? "cursor-default"
                  : pdfContentPanDrag
                    ? "cursor-grabbing select-none"
                    : canGrabPdfMainView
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
              ) : pdfDocument && pageSlots.length === 0 ? (
                <div className="flex h-full min-h-[200px] items-center justify-center text-sm text-zinc-500">
                  Preparing pages…
                </div>
              ) : (
                <div
                  className="flex w-max min-w-full flex-col items-center"
                  style={{
                    padding: PDF_MAIN_VIEW_PADDING_PX,
                    gap: PDF_PAGE_GAP_PX,
                  }}
                >
                  {pageSlots.map((slot) => {
                    const pageAnnotations = annotations.filter(
                      (item) => item.pageNumber === slot.pageNumber,
                    );

                    return (
                      <div
                        key={slot.pageNumber}
                        ref={(element) => {
                          if (element) {
                            pageSlotElementsRef.current.set(
                              slot.pageNumber,
                              element,
                            );
                          } else {
                            pageSlotElementsRef.current.delete(slot.pageNumber);
                          }
                        }}
                        data-page={slot.pageNumber}
                        className="relative shrink-0"
                        style={{
                          width: slot.width,
                          minHeight: slot.height,
                        }}
                      >
                        <canvas
                          ref={(element) => {
                            if (element) {
                              pageCanvasElementsRef.current.set(
                                slot.pageNumber,
                                element,
                              );
                            } else {
                              pageCanvasElementsRef.current.delete(
                                slot.pageNumber,
                              );
                            }
                          }}
                          className="block max-w-none rounded-md bg-white shadow-sm ring-1 ring-zinc-200/80 dark:ring-zinc-700/80"
                          draggable={false}
                          style={{
                            width: slot.width,
                            height: slot.height,
                          }}
                          aria-label={`Page ${slot.pageNumber}`}
                        />
                        {isAnnotating ? (
                          <div
                            className="absolute inset-0 z-[1] cursor-crosshair touch-none overflow-hidden rounded-md"
                            onPointerDown={(event) =>
                              handlePageOverlayPointerDown(
                                slot.pageNumber,
                                slot.layoutWidth,
                                slot.layoutHeight,
                                event,
                              )
                            }
                          >
                            {pageAnnotations.map((item) => {
                              const isSelected =
                                item.id === selectedAnnotationId;
                              const positionStyle = {
                                left: item.x * displayScale,
                                top: item.y * displayScale,
                              };

                              if (item.id === editingAnnotationId) {
                                return (
                                  <div
                                    key={item.id}
                                    className="absolute inline-grid min-w-[1ch] outline outline-1 outline-offset-2 outline-sky-500/90"
                                    style={{
                                      ...positionStyle,
                                      ...getAnnotationTextStyle(item),
                                    }}
                                    onPointerDown={(event) =>
                                      event.stopPropagation()
                                    }
                                  >
                                    <div
                                      aria-hidden="true"
                                      className="invisible col-start-1 row-start-1"
                                      style={{ whiteSpace: "pre" }}
                                    >
                                      {`${item.text}\u200b`}
                                    </div>
                                    <textarea
                                      ref={textareaRef}
                                      value={item.text}
                                      rows={1}
                                      spellCheck={false}
                                      aria-label="Annotation text"
                                      placeholder="Type…"
                                      onChange={(event) => {
                                        const text = event.target.value;
                                        setAnnotations((prev) =>
                                          prev.map((candidate) =>
                                            candidate.id === item.id
                                              ? { ...candidate, text }
                                              : candidate,
                                          ),
                                        );
                                      }}
                                      className="col-start-1 row-start-1 m-0 w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none placeholder:text-zinc-400/70"
                                      style={{
                                        font: "inherit",
                                        lineHeight: "inherit",
                                        color: "inherit",
                                        caretColor: item.color,
                                        whiteSpace: "pre",
                                      }}
                                    />
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={item.id}
                                  className={`absolute cursor-move touch-none ${
                                    isSelected
                                      ? "outline outline-1 outline-offset-2 outline-sky-500/90"
                                      : "hover:outline hover:outline-1 hover:outline-offset-2 hover:outline-sky-400/50"
                                  }`}
                                  style={{
                                    ...positionStyle,
                                    ...getAnnotationTextStyle(item),
                                  }}
                                  onDoubleClick={() =>
                                    startEditingAnnotation(item.id)
                                  }
                                  {...getAnnotationDragProps(item)}
                                >
                                  {item.text || " "}
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {isAnnotating ? (
            <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-zinc-200 bg-white px-4 py-[10px] dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center gap-1.5">
                <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                  Color
                </span>
                {ANNOTATION_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Text color ${swatch}`}
                    aria-pressed={annotationColor.toLowerCase() === swatch}
                    disabled={isApplyingAnnotations}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setAnnotationColor(swatch);
                      updateSelectedAnnotation({ color: swatch });
                    }}
                    className={`size-[21px] cursor-pointer rounded-full border border-zinc-300 transition-shadow disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-600 ${
                      annotationColor.toLowerCase() === swatch
                        ? "ring-2 ring-zinc-900 ring-offset-1 dark:ring-zinc-100 dark:ring-offset-zinc-900"
                        : "hover:ring-2 hover:ring-zinc-300 dark:hover:ring-zinc-600"
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
                <label
                  className="relative flex size-[21px] cursor-pointer items-center justify-center overflow-hidden rounded-full border border-zinc-300 dark:border-zinc-600"
                  title="Custom color"
                  style={{
                    background:
                      "conic-gradient(#ef4444, #facc15, #22c55e, #3b82f6, #a855f7, #ef4444)",
                  }}
                >
                  <input
                    type="color"
                    aria-label="Custom text color"
                    value={
                      /^#[0-9a-f]{6}$/i.test(annotationColor)
                        ? annotationColor
                        : "#000000"
                    }
                    disabled={isApplyingAnnotations}
                    onChange={(event) => {
                      setAnnotationColor(event.target.value);
                      updateSelectedAnnotation({
                        color: event.target.value,
                      });
                    }}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                  />
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="task-detail-pdf-annotate-size"
                  className="mr-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400"
                >
                  Size
                </label>
                <select
                  id="task-detail-pdf-annotate-size"
                  value={annotationFontSize}
                  disabled={isApplyingAnnotations}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setAnnotationFontSize(next);
                    updateSelectedAnnotation({ fontSize: next });
                  }}
                  className="cursor-pointer rounded-full border border-zinc-200 bg-white px-2.5 py-[4px] text-[10.5px] font-medium leading-none text-zinc-700 outline-none transition-colors hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {ANNOTATION_FONT_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>

              {filledAnnotations.length > 0 ||
              !canRemoveApplied ? (
                <span className="min-w-0 flex-1 truncate text-[10.5px] text-zinc-500 dark:text-zinc-400">
                  {filledAnnotations.length === 0
                    ? "Click a page to add text"
                    : `${filledAnnotations.length} text ${
                        filledAnnotations.length === 1 ? "label" : "labels"
                      }`}
                </span>
              ) : (
                <span className="min-w-0 flex-1" aria-hidden="true" />
              )}

              <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                {canRemoveApplied && onRemoveApplied ? (
                  <button
                    type="button"
                    title="Revert the PDF to how it was before annotations were applied"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      if (isApplyingAnnotations) return;
                      onRemoveApplied();
                    }}
                    disabled={isApplyingAnnotations}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-[5px] text-[10.5px] font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <LuUndo2 className="size-3" aria-hidden="true" />
                    Remove applied
                  </button>
                ) : null}
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    if (isApplyingAnnotations || !activeAnnotation) return;
                    deleteActiveAnnotation();
                  }}
                  disabled={!activeAnnotation || isApplyingAnnotations}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-[5px] text-[10.5px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <LuTrash2 className="size-3" aria-hidden="true" />
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (hasUnappliedAnnotations) {
                      setShowAnnotateDiscardConfirm(true);
                    } else {
                      exitAnnotateMode();
                    }
                  }}
                  disabled={isApplyingAnnotations}
                  className="cursor-pointer rounded-full border border-zinc-200 bg-white px-3.5 py-[6px] text-[11.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleApplyAnnotations()}
                  disabled={!hasUnappliedAnnotations || isApplyingAnnotations}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-zinc-900 px-3.5 py-[6px] text-[11.5px] font-medium text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                >
                  <LuCheck className="size-3" aria-hidden="true" />
                  {isApplyingAnnotations ? "Applying…" : "Apply text"}
                </button>
              </div>
            </div>
          ) : null}

          {annotateError ? (
            <p
              role="alert"
              className="shrink-0 px-4 pb-2 text-xs text-red-600 dark:text-red-400"
            >
              {annotateError}
            </p>
          ) : null}

          {extractReviewText ? (
            <div
              className="absolute inset-0 z-40 flex items-center justify-center bg-zinc-950/40 px-6 backdrop-blur-[2px]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="task-detail-pdf-extract-review-title"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="flex w-full max-w-[min(480px,92vw)] max-h-[min(70vh,520px)] flex-col overflow-hidden rounded-[18px] border border-zinc-200 bg-white shadow-[0_16px_40px_rgba(15,23,42,0.22)] dark:border-zinc-700 dark:bg-zinc-900">
                <div className="shrink-0 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
                  <h3
                    id="task-detail-pdf-extract-review-title"
                    className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50"
                  >
                    Add extracted text to task
                  </h3>
                  <p className="mt-1 text-[12px] text-zinc-500 dark:text-zinc-400">
                    Edit the text below, then insert it under this PDF in the
                    task.
                  </p>
                </div>
                <textarea
                  value={extractReviewText}
                  onChange={(event) => setExtractReviewText(event.target.value)}
                  className="min-h-[200px] flex-1 resize-none border-0 bg-transparent px-4 py-3 text-[13px] leading-relaxed text-zinc-800 outline-none dark:text-zinc-100"
                  spellCheck
                  autoFocus
                />
                <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
                  <button
                    type="button"
                    disabled={extractInserting}
                    onClick={() => setExtractReviewText(null)}
                    className="cursor-pointer rounded-full border border-zinc-200 bg-white px-3.5 py-[6px] text-[11.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={extractInserting || !extractReviewText.trim()}
                    onClick={() => void handleInsertExtractedText()}
                    className="cursor-pointer rounded-full bg-zinc-900 px-3.5 py-[6px] text-[11.5px] font-medium text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                  >
                    {extractInserting ? "Adding…" : "Add to task"}
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {showAnnotateDiscardConfirm ? (
            <div
              className="absolute inset-0 z-40 flex items-center justify-center bg-zinc-950/40 px-6 backdrop-blur-[2px]"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="task-detail-pdf-annotate-discard-title"
              aria-describedby="task-detail-pdf-annotate-discard-desc"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="w-full max-w-[360px] rounded-[18px] border border-zinc-200 bg-white p-5 shadow-[0_16px_40px_rgba(15,23,42,0.22)] dark:border-zinc-700 dark:bg-zinc-900">
                <h3
                  id="task-detail-pdf-annotate-discard-title"
                  className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50"
                >
                  Discard text labels?
                </h3>
                <p
                  id="task-detail-pdf-annotate-discard-desc"
                  className="mt-1.5 text-[12px] leading-snug text-zinc-500 dark:text-zinc-400"
                >
                  {hasUnappliedAnnotations
                    ? `You have ${filledAnnotations.length} text ${
                        filledAnnotations.length === 1 ? "label" : "labels"
                      } that have not been applied to the PDF.`
                    : "Close without applying your changes?"}
                </p>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    autoFocus
                    onClick={() => setShowAnnotateDiscardConfirm(false)}
                    className="cursor-pointer rounded-full border border-zinc-200 bg-white px-3.5 py-[6px] text-[11.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Keep editing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAnnotateDiscardConfirm(false);
                      exitAnnotateMode();
                    }}
                    className="cursor-pointer rounded-full bg-red-600 px-3.5 py-[6px] text-[11.5px] font-medium text-white transition-colors hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500"
                  >
                    Discard
                  </button>
                </div>
              </div>
            </div>
          ) : null}
      </div>
    </div>,
    document.body,
      )}
    </>
  );
}