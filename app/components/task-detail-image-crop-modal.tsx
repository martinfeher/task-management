"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LuCheck, LuCrop, LuRotateCcw, LuScanText, LuX } from "react-icons/lu";
import {
  cropFromDragPoints,
  fitCropToRatio,
  fullCrop,
  getCropOutputMimeType,
  isFullCrop,
  MIN_CROP_SIZE,
  moveCrop,
  renderCroppedImage,
  resizeCrop,
  type CropHandle,
  type CropRect,
  type RenderedCrop,
} from "@/lib/image-crop";
import { extractTextFromImageRegion } from "@/lib/image-ocr";
import { TASK_DETAILS_HEADER_ICON_HOVER_CLASS } from "@/lib/task-details-header-icon-hover";
import {
  DIALOG_RESIZE_HANDLES,
  type DialogRect,
  type DialogResizeHandle,
  getDefaultDialogRect,
  moveDialogRect,
  resizeDialogRect,
} from "@/lib/task-detail-image-dialog-layout";

/** Above the image lightbox (`z-[10070]`) and calendar task modal. */
const TASK_DETAIL_IMAGE_CROP_Z_CLASS = "z-[10080]";
const STAGE_PADDING_PX = 28;
const MAX_UPSCALE = 3;

type AspectId =
  | "free"
  | "original"
  | "1:1"
  | "4:3"
  | "3:2"
  | "16:9"
  | "9:16";

const ASPECT_OPTIONS: Array<{ id: AspectId; label: string; ratio?: number }> = [
  { id: "free", label: "Free" },
  { id: "original", label: "Original" },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:3", label: "4:3", ratio: 4 / 3 },
  { id: "3:2", label: "3:2", ratio: 3 / 2 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
];

const CORNER_HANDLES: Array<{
  id: CropHandle;
  hitClassName: string;
  bracketClassName: string;
}> = [
  {
    id: "nw",
    hitClassName: "-left-3.5 -top-3.5 cursor-nwse-resize",
    bracketClassName: "left-[12px] top-[12px] border-l-[3px] border-t-[3px]",
  },
  {
    id: "ne",
    hitClassName: "-right-3.5 -top-3.5 cursor-nesw-resize",
    bracketClassName: "right-[12px] top-[12px] border-r-[3px] border-t-[3px]",
  },
  {
    id: "sw",
    hitClassName: "-bottom-3.5 -left-3.5 cursor-nesw-resize",
    bracketClassName: "bottom-[12px] left-[12px] border-b-[3px] border-l-[3px]",
  },
  {
    id: "se",
    hitClassName: "-bottom-3.5 -right-3.5 cursor-nwse-resize",
    bracketClassName: "bottom-[12px] right-[12px] border-b-[3px] border-r-[3px]",
  },
];

const EDGE_HANDLES: Array<{
  id: CropHandle;
  hitClassName: string;
  barClassName: string;
}> = [
  {
    id: "n",
    hitClassName: "left-3.5 right-3.5 -top-2.5 h-5 cursor-ns-resize",
    barClassName: "h-[3px] w-6",
  },
  {
    id: "s",
    hitClassName: "left-3.5 right-3.5 -bottom-2.5 h-5 cursor-ns-resize",
    barClassName: "h-[3px] w-6",
  },
  {
    id: "w",
    hitClassName: "top-3.5 bottom-3.5 -left-2.5 w-5 cursor-ew-resize",
    barClassName: "h-6 w-[3px]",
  },
  {
    id: "e",
    hitClassName: "top-3.5 bottom-3.5 -right-2.5 w-5 cursor-ew-resize",
    barClassName: "h-6 w-[3px]",
  },
];

type DragState = {
  mode: "move" | CropHandle;
  pointerId: number;
  startX: number;
  startY: number;
  startCrop: CropRect;
};

/** Click-drag marquee while choosing an OCR region (extract-text mode). */
type DrawDragState = {
  pointerId: number;
  startNaturalX: number;
  startNaturalY: number;
};

type DialogMoveDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  startRect: DialogRect;
};

type DialogResizeDrag = {
  handle: DialogResizeHandle;
  pointerId: number;
  startX: number;
  startY: number;
  startRect: DialogRect;
};

type TaskDetailImageCropModalProps = {
  src: string;
  onCancel: () => void;
  /**
   * `crop` replaces the image with the selected region.
   * `extract-text` runs OCR on the selected region and returns editable text.
   */
  mode?: "crop" | "extract-text";
  /** Resolve once the cropped image has been stored; the parent then closes the modal. */
  onApply?: (result: RenderedCrop) => Promise<void>;
  /** Resolve once OCR text is ready; the parent inserts it and closes the modal. */
  onExtractText?: (text: string) => Promise<void> | void;
  /**
   * When set, OCR results are delivered here and the modal closes instead of
   * showing the in-modal review step (used for the under-image review popup).
   */
  onRecognizedText?: (text: string) => void | Promise<void>;
};

export function TaskDetailImageCropModal({
  src,
  onCancel,
  mode = "crop",
  onApply,
  onExtractText,
  onRecognizedText,
}: TaskDetailImageCropModalProps) {
  const isExtractTextMode = mode === "extract-text";
  const dialogRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const extractedTextRef = useRef<HTMLTextAreaElement>(null);

  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [aspect, setAspect] = useState<AspectId>("free");
  const [drag, setDrag] = useState<DragState | null>(null);
  const [drawDrag, setDrawDrag] = useState<DrawDragState | null>(null);
  const isDragging = drag !== null || drawDrag !== null;
  const imageFrameRef = useRef<HTMLDivElement>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [dialogRect, setDialogRect] = useState<DialogRect>(() =>
    getDefaultDialogRect(),
  );
  const [dialogMoveDrag, setDialogMoveDrag] = useState<DialogMoveDrag | null>(
    null,
  );
  const [dialogResizeDrag, setDialogResizeDrag] =
    useState<DialogResizeDrag | null>(null);
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [extractedTextSelectRequest, setExtractedTextSelectRequest] =
    useState(0);

  const scale =
    natural && stageSize.w > 0 && stageSize.h > 0
      ? Math.min(stageSize.w / natural.w, stageSize.h / natural.h, MAX_UPSCALE)
      : 1;
  const displayWidth = natural ? natural.w * scale : 0;
  const displayHeight = natural ? natural.h * scale : 0;

  const getRatio = useCallback(
    (id: AspectId) => {
      if (id === "free") return null;
      if (id === "original") return natural ? natural.w / natural.h : null;
      return ASPECT_OPTIONS.find((option) => option.id === id)?.ratio ?? null;
    },
    [natural],
  );
  const ratio = getRatio(aspect);

  const hasNonEmptyCrop = Boolean(natural && crop && crop.w >= 1 && crop.h >= 1);
  const hasPartialCrop =
    hasNonEmptyCrop &&
    !isFullCrop(
      crop ?? { x: 0, y: 0, w: 0, h: 0 },
      natural ?? { w: 0, h: 0 },
    );
  // Extract requires a drawn region; crop requires a reduced selection.
  const isExtractTextReview = isExtractTextMode && extractedText !== null;
  const canApply = isExtractTextMode
    ? isExtractTextReview
      ? extractedText.trim().length > 0
      : Boolean(crop && crop.w >= MIN_CROP_SIZE && crop.h >= MIN_CROP_SIZE)
    : hasPartialCrop;
  const shouldConfirmDiscard = isExtractTextMode
    ? Boolean(crop || extractedText)
    : hasPartialCrop;

  useLayoutEffect(() => {
    if (!extractedTextSelectRequest) return;
    const textarea = extractedTextRef.current;
    if (!textarea) return;
    textarea.focus();
    textarea.select();
  }, [extractedTextSelectRequest]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    function measure() {
      if (!stage) return;
      setStageSize({
        w: Math.max(0, stage.clientWidth - STAGE_PADDING_PX * 2),
        h: Math.max(0, stage.clientHeight - STAGE_PADDING_PX * 2),
      });
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!dialogMoveDrag) return;

    const { startX, startY, startRect, pointerId } = dialogMoveDrag;

    function onPointerMove(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      setDialogRect(
        moveDialogRect(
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

  useEffect(() => {
    if (!dialogResizeDrag) return;

    const { handle, startX, startY, startRect, pointerId } = dialogResizeDrag;

    function onPointerMove(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      setDialogRect(resizeDialogRect(startRect, handle, dx, dy));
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

  const canResizeDialog = !isApplying && !showDiscardConfirm;

  function startDialogResize(
    handle: DialogResizeHandle,
    event: React.PointerEvent<HTMLDivElement>,
  ) {
    if (!canResizeDialog) return;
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

  function startDialogMove(event: React.PointerEvent<HTMLElement>) {
    if (!canResizeDialog || dialogResizeDrag) return;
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

  const attemptClose = useCallback(() => {
    if (isApplying) return;

    if (shouldConfirmDiscard) {
      setShowDiscardConfirm(true);
      return;
    }

    setShowDiscardConfirm(false);
    onCancel();
  }, [isApplying, onCancel, shouldConfirmDiscard]);

  const handleApply = useCallback(async () => {
    const image = imageRef.current;
    if (!image || !crop || !natural || isApplying || !canApply) return;

    setIsApplying(true);
    setErrorMessage(null);

    try {
      if (isExtractTextMode) {
        if (isExtractTextReview) {
          if (!onExtractText) {
            throw new Error("Text extraction is not available.");
          }
          await onExtractText(extractedText.trim());
          return;
        }

        const text = await extractTextFromImageRegion(image, crop);
        if (onRecognizedText) {
          await onRecognizedText(text);
          return;
        }
        if (!onExtractText) {
          throw new Error("Text extraction is not available.");
        }
        setExtractedText(text);
        setExtractedTextSelectRequest((count) => count + 1);
        setIsApplying(false);
        return;
      }

      if (!onApply) {
        throw new Error("Cropping is not available.");
      }
      const result = await renderCroppedImage(
        image,
        crop,
        getCropOutputMimeType(src),
      );
      await onApply(result);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : isExtractTextMode
            ? "Could not extract text from this image."
            : "Could not crop this image.",
      );
      setIsApplying(false);
    }
  }, [
    canApply,
    crop,
    isApplying,
    extractedText,
    isExtractTextMode,
    isExtractTextReview,
    natural,
    onApply,
    onExtractText,
    onRecognizedText,
    src,
  ]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else if (!isApplying) {
          attemptClose();
        }
        return;
      }

      if (isApplying || showDiscardConfirm) return;

      if (event.key === "Enter") {
        if (
          event.target instanceof HTMLButtonElement ||
          event.target instanceof HTMLTextAreaElement
        ) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        void handleApply();
        return;
      }

      if (
        !natural ||
        !crop ||
        !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const step = (event.shiftKey ? 10 : 1) / scale;
      const dx =
        event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
      const dy =
        event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;

      setCrop(moveCrop(crop, dx, dy, natural));
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [
    attemptClose,
    crop,
    handleApply,
    isApplying,
    natural,
    scale,
    showDiscardConfirm,
  ]);

  function handleImageLoad(event: React.SyntheticEvent<HTMLImageElement>) {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (!naturalWidth || !naturalHeight) {
      setErrorMessage("Could not load this image.");
      return;
    }

    const bounds = { w: naturalWidth, h: naturalHeight };
    setNatural(bounds);
    // Extract-text: wait for a drag-rectangle; crop starts with the full image.
    setCrop(isExtractTextMode ? null : fullCrop(bounds));
  }

  function handleAspectChange(id: AspectId) {
    setAspect(id);
    if (!natural || !crop) return;

    const nextRatio = getRatio(id);
    if (nextRatio !== null) {
      setCrop(fitCropToRatio(crop, nextRatio, natural));
    }
  }

  function handleReset() {
    if (!natural) return;
    setAspect("free");
    setDrawDrag(null);
    setDrag(null);
    setCrop(isExtractTextMode ? null : fullCrop(natural));
    setExtractedText(null);
    setErrorMessage(null);
  }

  function clientPointToNatural(
    clientX: number,
    clientY: number,
  ): { x: number; y: number } | null {
    const frame = imageFrameRef.current;
    if (!frame || !natural || scale <= 0) return null;
    const rect = frame.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / scale,
      y: (clientY - rect.top) / scale,
    };
  }

  function beginRectangleSelect(
    event: React.PointerEvent<HTMLElement>,
  ) {
    if (
      !isExtractTextMode ||
      !natural ||
      isApplying ||
      extractedText !== null
    ) {
      return;
    }
    if (event.button !== 0) return;

    const point = clientPointToNatural(event.clientX, event.clientY);
    if (!point) return;

    event.preventDefault();
    event.stopPropagation();
    // Capture on the image frame so the drag survives shade remounts while drawing.
    imageFrameRef.current?.setPointerCapture(event.pointerId);

    setDrag(null);
    setDrawDrag({
      pointerId: event.pointerId,
      startNaturalX: point.x,
      startNaturalY: point.y,
    });
    setCrop(
      cropFromDragPoints(point.x, point.y, point.x, point.y, natural, {
        enforceMinSize: false,
      }),
    );
    setErrorMessage(null);
  }

  function updateRectangleSelect(event: React.PointerEvent<HTMLElement>) {
    if (!drawDrag || drawDrag.pointerId !== event.pointerId || !natural) {
      return;
    }

    const point = clientPointToNatural(event.clientX, event.clientY);
    if (!point) return;

    setCrop(
      cropFromDragPoints(
        drawDrag.startNaturalX,
        drawDrag.startNaturalY,
        point.x,
        point.y,
        natural,
        { enforceMinSize: false },
      ),
    );
  }

  function finishRectangleSelect(event: React.PointerEvent<HTMLElement>) {
    if (!drawDrag || drawDrag.pointerId !== event.pointerId || !natural) {
      return;
    }

    const point = clientPointToNatural(event.clientX, event.clientY);
    const endX = point?.x ?? drawDrag.startNaturalX;
    const endY = point?.y ?? drawDrag.startNaturalY;
    const next = cropFromDragPoints(
      drawDrag.startNaturalX,
      drawDrag.startNaturalY,
      endX,
      endY,
      natural,
      { enforceMinSize: true },
    );

    setDrawDrag(null);
    // Tiny accidental clicks: clear so the user can drag again.
    if (
      Math.abs(endX - drawDrag.startNaturalX) < 3 &&
      Math.abs(endY - drawDrag.startNaturalY) < 3
    ) {
      setCrop(null);
      return;
    }

    setCrop(next);
  }

  function getDragProps(mode: DragState["mode"]) {
    return {
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
        if (event.button !== 0 || !crop || isApplying) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        setDrag({
          mode,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startCrop: crop,
        });
      },
      onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
        if (!drag || drag.pointerId !== event.pointerId || !natural) return;

        const dx = (event.clientX - drag.startX) / scale;
        const dy = (event.clientY - drag.startY) / scale;

        setCrop(
          drag.mode === "move"
            ? moveCrop(drag.startCrop, dx, dy, natural)
            : resizeCrop(drag.startCrop, drag.mode, dx, dy, natural, ratio),
        );
      },
      onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
        if (drag?.pointerId !== event.pointerId) return;
        setDrag(null);
      },
      onPointerCancel: (event: React.PointerEvent<HTMLElement>) => {
        if (drag?.pointerId !== event.pointerId) return;
        setDrag(null);
      },
    };
  }

  const box = crop
    ? {
        left: crop.x * scale,
        top: crop.y * scale,
        width: crop.w * scale,
        height: crop.h * scale,
      }
    : null;

  // Dialog events must not reach the editor (React bubbles through portals).
  const stopReactPropagation = (event: React.SyntheticEvent) =>
    event.stopPropagation();

  function handleBackdropPointerDown(
    event: React.PointerEvent<HTMLDivElement>,
  ) {
    event.stopPropagation();
    if (event.target !== event.currentTarget || isApplying) return;
    attemptClose();
  }

  function handleDialogSurfacePointerDown(
    event: React.PointerEvent<HTMLDivElement>,
  ) {
    event.stopPropagation();
    if (showDiscardConfirm) {
      event.preventDefault();
    }
  }

  return createPortal(
    <div
      className={`task-detail-image-crop-overlay fixed inset-0 ${TASK_DETAIL_IMAGE_CROP_Z_CLASS} flex items-center justify-center bg-zinc-950/55 px-4 py-[1.5vh] backdrop-blur-[3px]`}
      role="dialog"
      aria-modal="true"
      aria-label={isExtractTextMode ? "Extract text from image" : "Crop image"}
      onPointerDown={handleBackdropPointerDown}
      onMouseDown={stopReactPropagation}
      onClick={stopReactPropagation}
      onDoubleClick={stopReactPropagation}
      onKeyDown={stopReactPropagation}
      onKeyUp={stopReactPropagation}
      onPaste={stopReactPropagation}
      onCopy={stopReactPropagation}
      onCut={stopReactPropagation}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onPointerDown={handleDialogSurfacePointerDown}
        className="relative flex flex-col overflow-hidden rounded-[30px] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.28)] outline-none dark:bg-zinc-900"
        style={{
          position: "fixed",
          left: dialogRect.left,
          top: dialogRect.top,
          width: dialogRect.width,
          height: dialogRect.height,
        }}
      >
        {canResizeDialog
          ? DIALOG_RESIZE_HANDLES.map((handle) => (
              <div
                key={handle.id}
                role="presentation"
                aria-hidden="true"
                className={`absolute z-30 touch-none ${handle.hitClassName}`}
                onPointerDown={(event) => startDialogResize(handle.id, event)}
              />
            ))
          : null}
        <div
          className="flex shrink-0 cursor-grab items-center justify-between gap-3 border-b border-zinc-150 bg-[#ececf2 ] px-5 pt-[11px] pb-1.5 active:cursor-grabbing dark:border-zinc-800"
          onPointerDown={startDialogMove}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {isExtractTextMode ? (
                <LuScanText className="size-4" aria-hidden="true" />
              ) : (
                <LuCrop className="size-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold leading-tight text-zinc-900 dark:text-zinc-50">
                {isExtractTextMode ? "Extract text" : "Crop image"}
              </h2>
              <p className="truncate text-[11px] text-zinc-400 dark:text-zinc-400">
                {isExtractTextMode
                  ? isExtractTextReview
                    ? "Edit the extracted text below, then insert it into your task."
                    : "Drag on the image to draw a rectangle around the text. Adjust with handles afterward."
                  : "Drag the handles to choose what to keep. Arrow keys nudge the selection."}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={
              isExtractTextMode
                ? "Close extract text dialog"
                : "Close crop dialog"
            }
            onClick={attemptClose}
            disabled={isApplying}
            className={`flex size-[29px] -mt-[4px] -mr-[4px] shrink-0  bg-[#e6e7e9]! translate-x-[5px] cursor-pointer items-center justify-center rounded-full  text-zinc-500 transition-colors hover:text-zinc-600 disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
          >
            <LuX className="size-[15px]" aria-hidden="true" />
          </button>
        </div>

        <div
          className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
            isExtractTextReview ? "bg-white dark:bg-zinc-900" : ""
          }`}
        >
          <div
            ref={stageRef}
            className={`relative flex min-h-0 select-none items-center justify-center overflow-hidden bg-[#8f8f8a] ${
              isExtractTextReview
                ? "max-h-[48%] min-h-[160px] shrink-0 flex-[0_1_48%]"
                : "flex-1"
            }`}
            style={{ padding: STAGE_PADDING_PX }}
          >
          <div
            ref={imageFrameRef}
            className={`group/crop relative shrink-0 ${
              isExtractTextReview
                ? "pointer-events-none"
                : isExtractTextMode && !crop
                  ? "cursor-crosshair"
                  : ""
            }`}
            style={{
              width: natural ? displayWidth : 1,
              height: natural ? displayHeight : 1,
              opacity: natural ? 1 : 0,
              backgroundColor: "#2e2e33",
              backgroundImage:
                "conic-gradient(#3a3a40 25%, transparent 0 50%, #3a3a40 0 75%, transparent 0)",
              backgroundSize: "16px 16px",
            }}
            onPointerDown={
              isExtractTextMode && !crop ? beginRectangleSelect : undefined
            }
            onPointerMove={
              isExtractTextMode ? updateRectangleSelect : undefined
            }
            onPointerUp={
              isExtractTextMode ? finishRectangleSelect : undefined
            }
            onPointerCancel={
              isExtractTextMode ? finishRectangleSelect : undefined
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded task detail URLs */}
            <img
              ref={imageRef}
              src={src}
              alt=""
              draggable={false}
              onLoad={handleImageLoad}
              onError={() => setErrorMessage("Could not load this image.")}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />

            {isExtractTextMode && !box ? (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-zinc-950/45"
                aria-hidden="true"
              >
                <p className="rounded-full bg-zinc-950/70 px-3 py-1.5 text-[12px] font-medium text-white/90">
                  Drag to select text area
                </p>
              </div>
            ) : null}

            {box ? (
              <>
                {(() => {
                  const shadeInteractive =
                    isExtractTextMode && !drawDrag
                      ? {
                          className:
                            "absolute cursor-crosshair touch-none bg-zinc-950/65",
                          onPointerDown: beginRectangleSelect,
                        }
                      : {
                          className:
                            "pointer-events-none absolute bg-zinc-950/65",
                        };
                  return (
                    <>
                      <div
                        {...shadeInteractive}
                        style={{
                          left: 0,
                          top: 0,
                          width: displayWidth,
                          height: box.top,
                        }}
                      />
                      <div
                        {...shadeInteractive}
                        style={{
                          left: 0,
                          top: box.top + box.height,
                          width: displayWidth,
                          height: Math.max(
                            0,
                            displayHeight - box.top - box.height,
                          ),
                        }}
                      />
                      <div
                        {...shadeInteractive}
                        style={{
                          left: 0,
                          top: box.top,
                          width: box.left,
                          height: box.height,
                        }}
                      />
                      <div
                        {...shadeInteractive}
                        style={{
                          left: box.left + box.width,
                          top: box.top,
                          width: Math.max(
                            0,
                            displayWidth - box.left - box.width,
                          ),
                          height: box.height,
                        }}
                      />
                    </>
                  );
                })()}

                <div
                  className="absolute z-[2] shadow-[0_0_0_1px_rgba(0,0,0,0.35)] outline outline-[1.5px] outline-white/95"
                  style={box}
                >
                  <div
                    className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${
                      isDragging
                        ? "opacity-100"
                        : "opacity-0 group-hover/crop:opacity-100"
                    }`}
                    aria-hidden="true"
                  >
                    <span className="absolute inset-y-0 left-1/3 w-px bg-white/40" />
                    <span className="absolute inset-y-0 left-2/3 w-px bg-white/40" />
                    <span className="absolute inset-x-0 top-1/3 h-px bg-white/40" />
                    <span className="absolute inset-x-0 top-2/3 h-px bg-white/40" />
                  </div>

                  {!drawDrag ? (
                    <>
                      <div
                        className="absolute inset-0 cursor-move touch-none"
                        {...getDragProps("move")}
                      />

                      {EDGE_HANDLES.map((handle) => (
                        <div
                          key={handle.id}
                          className={`absolute touch-none ${handle.hitClassName}`}
                          {...getDragProps(handle.id)}
                        >
                          <span
                            className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.3)] ${handle.barClassName}`}
                          />
                        </div>
                      ))}

                      {CORNER_HANDLES.map((handle) => (
                        <div
                          key={handle.id}
                          className={`absolute size-7 touch-none ${handle.hitClassName}`}
                          {...getDragProps(handle.id)}
                        >
                          <span
                            className={`pointer-events-none absolute size-4 border-white drop-shadow-[0_0_1px_rgba(0,0,0,0.5)] ${handle.bracketClassName}`}
                          />
                        </div>
                      ))}
                    </>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>

          {!natural && !errorMessage ? (
            <p className="absolute text-sm text-zinc-400">Loading image…</p>
          ) : null}
          </div>

          {isExtractTextReview ? (
            <div className="flex min-h-0 flex-1 flex-col border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <label
                htmlFor="task-detail-image-extracted-text"
                className="shrink-0 px-5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500"
              >
                Extracted text
              </label>
              <textarea
                id="task-detail-image-extracted-text"
                ref={extractedTextRef}
                value={extractedText}
                onChange={(event) => setExtractedText(event.target.value)}
                className="min-h-0 w-full flex-1 resize-none border-0 bg-transparent px-5 pb-4 text-[13px] leading-relaxed text-zinc-800 outline-none dark:text-zinc-100"
                spellCheck={false}
              />
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-zinc-200 px-5 py-[10.5px] dark:border-zinc-800">
          {!isExtractTextMode ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                Aspect
              </span>
              {ASPECT_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={aspect === option.id}
                  disabled={!natural || isApplying}
                  onClick={() => handleAspectChange(option.id)}
                  className={`cursor-pointer rounded-full px-2.5 py-[4px] text-[10.5px] font-medium leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    aspect === option.id
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "bg-zinc-200 text-zinc-600 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
              {isExtractTextReview
                ? "Text appears below the image — edit before inserting"
                : crop
                  ? "Only text inside the rectangle is extracted"
                  : "Drag on the image to select text"}
            </span>
          )}

          <span className="min-w-0 flex-1 truncate text-[10.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {crop && natural ? (
              <>
                <span className="font-medium text-zinc-700 dark:text-zinc-200">
                  {Math.round(crop.w)} × {Math.round(crop.h)} px
                </span>
                <span className="text-zinc-400 dark:text-zinc-500">
                  {" "}
                  · original {natural.w} × {natural.h}
                </span>
              </>
            ) : null}
          </span>

          <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={handleReset}
              disabled={
                !natural ||
                isApplying ||
                (isExtractTextMode
                  ? isExtractTextReview
                    ? false
                    : !crop
                  : !canApply)
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-[5px] text-[10.5px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <LuRotateCcw className="size-3" aria-hidden="true" />
              {isExtractTextMode ? "Clear" : "Reset"}
            </button>
            <button
              type="button"
              onClick={attemptClose}
              disabled={isApplying}
              className="cursor-pointer rounded-full border border-zinc-200 bg-white px-3.5 py-[6px] text-[11.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleApply()}
              disabled={!canApply || isApplying}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-zinc-900 px-3.5 py-[6px] text-[11.5px] font-medium text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {isExtractTextMode && !isExtractTextReview ? (
                <LuScanText className="size-3" aria-hidden="true" />
              ) : (
                <LuCheck className="size-3" aria-hidden="true" />
              )}
              {isApplying
                ? isExtractTextMode
                  ? "Recognizing…"
                  : "Applying…"
                : isExtractTextMode
                  ? isExtractTextReview
                    ? "Insert text"
                    : "Extract text"
                  : "Apply crop"}
            </button>
          </div>
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="shrink-0 px-5 pb-1 text-xs text-red-600 dark:text-red-400"
          >
            {errorMessage}
          </p>
        ) : null}

        {showDiscardConfirm ? (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-zinc-950/40 px-6 backdrop-blur-[2px]"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="task-detail-image-crop-discard-title"
            aria-describedby="task-detail-image-crop-discard-desc"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <div className="w-full max-w-[360px] rounded-[18px] border border-zinc-200 bg-white p-5 shadow-[0_16px_40px_rgba(15,23,42,0.22)] dark:border-zinc-700 dark:bg-zinc-900">
              <h3
                id="task-detail-image-crop-discard-title"
                className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50"
              >
                {isExtractTextMode ? "Discard selection?" : "Discard crop?"}
              </h3>
              <p
                id="task-detail-image-crop-discard-desc"
                className="mt-1.5 text-[12px] leading-snug text-zinc-500 dark:text-zinc-400"
              >
                {isExtractTextMode
                  ? extractedText
                    ? "Your extracted text has not been inserted yet."
                    : "Your text selection has not been extracted yet."
                  : "Your crop selection has not been applied to the image."}
              </p>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  autoFocus
                  onClick={() => setShowDiscardConfirm(false)}
                  className="cursor-pointer rounded-full border border-zinc-200 bg-white px-3.5 py-[6px] text-[11.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Keep editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDiscardConfirm(false);
                    onCancel();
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
  );
}
