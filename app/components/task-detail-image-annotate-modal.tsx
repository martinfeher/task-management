"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  LuCheck,
  LuMinus,
  LuPlus,
  LuSquare,
  LuTrash2,
  LuType,
  LuUndo2,
  LuX,
} from "react-icons/lu";
import { getCropOutputMimeType } from "@/lib/image-crop";
import {
  ANNOTATION_COLORS,
  ANNOTATION_FONT_FAMILY,
  ANNOTATION_FONT_SIZES,
  ANNOTATION_FONT_WEIGHT,
  ANNOTATION_LINE_HEIGHT,
  ANNOTATION_STROKE_WIDTHS,
  DEFAULT_ANNOTATION_COLOR,
  DEFAULT_ANNOTATION_FONT_SIZE,
  DEFAULT_ANNOTATION_STROKE_WIDTH,
  annotationFontPx,
  annotationStrokePx,
  isShapeAnnotation,
  isTextAnnotation,
  renderAnnotatedImage,
  shapeBounds,
  shapeHasDrawableSize,
  type ImageAnnotation,
  type RenderedAnnotation,
  type ShapeAnnotation,
  type ShapeAnnotationKind,
  type TextAnnotation,
} from "@/lib/image-annotate";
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
const TASK_DETAIL_IMAGE_ANNOTATE_Z_CLASS = "z-[10080]";
const STAGE_PADDING_PX = 28;
const MAX_UPSCALE = 3;
/** Zoom is relative to the "fit in window" size (1 = fit). */
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;

type AnnotateTool = "text" | ShapeAnnotationKind;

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

type ItemDragState = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  startItemX: number;
  startItemY: number;
  startShape?: Pick<ShapeAnnotation, "x1" | "y1" | "x2" | "y2">;
};

type DrawDragState = {
  pointerId: number;
  kind: ShapeAnnotationKind;
  startX: number;
  startY: number;
};

type TaskDetailImageAnnotateModalProps = {
  src: string;
  onCancel: () => void;
  /** Resolve once the annotated image has been stored; the parent then closes the modal. */
  onApply: (result: RenderedAnnotation) => Promise<void>;
  /** True when this image has text previously applied that can be reverted. */
  canRemoveAppliedText?: boolean;
  /** Reverts the image to its original (before any applied text) and closes the modal. */
  onRemoveAppliedText?: () => void;
};

const ANNOTATE_TOOLS: {
  id: AnnotateTool;
  label: string;
  hint: string;
}[] = [
  {
    id: "text",
    label: "Text",
    hint: "Click the image to add text. Drag to move, double-click to edit.",
  },
  {
    id: "rectangle",
    label: "Rectangle",
    hint: "Drag on the image to draw a rectangle. Select to move or delete.",
  },
  {
    id: "line",
    label: "Line",
    hint: "Drag on the image to draw a line. Select to move or delete.",
  },
  {
    id: "arrow",
    label: "Arrow",
    hint: "Drag on the image to draw an arrow. Select to move or delete.",
  },
];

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

function annotationIsApplied(item: ImageAnnotation) {
  if (isShapeAnnotation(item)) {
    return shapeHasDrawableSize(item);
  }
  return item.text.trim() !== "";
}

function ArrowToolIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 13 13 3" />
      <path d="M7.5 3H13v5.5" />
    </svg>
  );
}

function LineToolIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 13 13 3" />
    </svg>
  );
}

export function TaskDetailImageAnnotateModal({
  src,
  onCancel,
  onApply,
  canRemoveAppliedText = false,
  onRemoveAppliedText,
}: TaskDetailImageAnnotateModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nextIdRef = useRef(1);

  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [items, setItems] = useState<ImageAnnotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tool, setTool] = useState<AnnotateTool>("text");
  const [color, setColor] = useState<string>(DEFAULT_ANNOTATION_COLOR);
  const [fontSize, setFontSize] = useState<number>(
    DEFAULT_ANNOTATION_FONT_SIZE,
  );
  const [strokeWidth, setStrokeWidth] = useState<number>(
    DEFAULT_ANNOTATION_STROKE_WIDTH,
  );
  const [drag, setDrag] = useState<ItemDragState | null>(null);
  const [drawDrag, setDrawDrag] = useState<DrawDragState | null>(null);
  const [draftShape, setDraftShape] = useState<ShapeAnnotation | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const [zoom, setZoom] = useState(1);
  const [dialogRect, setDialogRect] = useState<DialogRect>(() =>
    getDefaultDialogRect(),
  );
  const [dialogResizeDrag, setDialogResizeDrag] =
    useState<DialogResizeDrag | null>(null);
  const [dialogMoveDrag, setDialogMoveDrag] = useState<DialogMoveDrag | null>(
    null,
  );

  const fitScale =
    natural && stageSize.w > 0 && stageSize.h > 0
      ? Math.min(stageSize.w / natural.w, stageSize.h / natural.h, MAX_UPSCALE)
      : 1;
  const scale = fitScale * zoom;

  const changeZoom = useCallback((delta: number) => {
    setZoom((current) =>
      clamp(Math.round((current + delta) * 100) / 100, MIN_ZOOM, MAX_ZOOM),
    );
  }, []);
  const displayWidth = natural ? natural.w * scale : 0;
  const displayHeight = natural ? natural.h * scale : 0;

  const appliedItems = items.filter(annotationIsApplied);
  const filledTextItems = appliedItems.filter(isTextAnnotation);
  const shapeItems = appliedItems.filter(isShapeAnnotation);
  const canApply = Boolean(natural) && appliedItems.length > 0;
  const hasUnappliedChanges = appliedItems.length > 0;
  const activeAnnotationId = editingId ?? selectedId;
  const activeAnnotation = activeAnnotationId
    ? (items.find((item) => item.id === activeAnnotationId) ?? null)
    : null;
  const canDeleteActiveAnnotation = activeAnnotation !== null;
  const activeToolMeta =
    ANNOTATE_TOOLS.find((entry) => entry.id === tool) ?? ANNOTATE_TOOLS[0];
  const sizeControlIsStroke =
    tool !== "text" ||
    (activeAnnotation !== null && isShapeAnnotation(activeAnnotation));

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

  const canResizeDialog = !isApplying && !showDiscardConfirm;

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

  useEffect(() => {
    if (editingId === null) return;
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    textarea.select();
  }, [editingId]);

  const stopEditing = useCallback(() => {
    if (editingId === null) return;

    const id = editingId;
    const item = items.find((candidate) => candidate.id === id);
    setEditingId(null);

    if (item && isTextAnnotation(item) && item.text.trim() === "") {
      setItems((prev) => prev.filter((candidate) => candidate.id !== id));
      setSelectedId((current) => (current === id ? null : current));
    }
  }, [editingId, items]);

  const startEditing = useCallback((id: string) => {
    setSelectedId(id);
    setEditingId(id);
    setTool("text");
  }, []);

  const selectItem = useCallback((item: ImageAnnotation) => {
    setSelectedId(item.id);
    setColor(item.color);
    if (isShapeAnnotation(item)) {
      setStrokeWidth(item.strokeWidth);
      setTool(item.kind);
    } else {
      setFontSize(item.fontSize);
      setTool("text");
    }
  }, []);

  const updateSelected = useCallback(
    (
      patch: Partial<
        Pick<TextAnnotation, "color" | "fontSize"> &
          Pick<ShapeAnnotation, "strokeWidth">
      >,
    ) => {
      if (selectedId === null) return;
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== selectedId) return item;
          if (isShapeAnnotation(item)) {
            return {
              ...item,
              color: patch.color ?? item.color,
              strokeWidth: patch.strokeWidth ?? item.strokeWidth,
            };
          }
          return {
            ...item,
            color: patch.color ?? item.color,
            fontSize: patch.fontSize ?? item.fontSize,
          };
        }),
      );
      if (editingId !== null) {
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
    },
    [editingId, selectedId],
  );

  const deleteActiveAnnotation = useCallback(() => {
    const id = editingId ?? selectedId;
    if (id === null) return;

    setEditingId((current) => (current === id ? null : current));
    setSelectedId((current) => (current === id ? null : current));
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, [editingId, selectedId]);

  const effectiveItemsAfterEditing = useCallback(() => {
    if (editingId === null) return items;

    const editingItem = items.find((item) => item.id === editingId);
    if (
      editingItem &&
      isTextAnnotation(editingItem) &&
      editingItem.text.trim() === ""
    ) {
      return items.filter((item) => item.id !== editingId);
    }

    return items;
  }, [editingId, items]);

  const attemptClose = useCallback(() => {
    if (isApplying) return;

    if (editingId !== null) {
      stopEditing();
    }

    const remaining = effectiveItemsAfterEditing();
    const hasChanges = remaining.some(annotationIsApplied);

    if (hasChanges) {
      setShowDiscardConfirm(true);
      return;
    }

    setShowDiscardConfirm(false);
    onCancel();
  }, [
    effectiveItemsAfterEditing,
    editingId,
    isApplying,
    onCancel,
    stopEditing,
  ]);

  const handleApply = useCallback(async () => {
    const image = imageRef.current;
    if (!image || !natural || isApplying) return;

    const toRender = items.filter(annotationIsApplied);
    if (toRender.length === 0) return;

    setEditingId(null);
    setIsApplying(true);
    setErrorMessage(null);

    try {
      const result = await renderAnnotatedImage(
        image,
        toRender,
        getCropOutputMimeType(src),
      );
      await onApply(result);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not annotate this image.",
      );
      setIsApplying(false);
    }
  }, [isApplying, items, natural, onApply, src]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else if (drawDrag) {
          setDrawDrag(null);
          setDraftShape(null);
        } else if (!isApplying) {
          attemptClose();
        }
        return;
      }

      if (isApplying) return;

      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        event.stopPropagation();
        void handleApply();
        return;
      }

      if (editingId !== null) {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          stopEditing();
        }
        return;
      }

      if (selectedId === null || isFormField(event.target)) return;

      if (event.key === "Enter") {
        if (event.target instanceof HTMLButtonElement) return;
        const selected = items.find((item) => item.id === selectedId);
        if (!selected || !isTextAnnotation(selected)) return;
        event.preventDefault();
        event.stopPropagation();
        startEditing(selectedId);
        return;
      }

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        event.stopPropagation();
        deleteActiveAnnotation();
        return;
      }

      if (
        !natural ||
        !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const step = (event.shiftKey ? 10 : 1) / scale;
      const dx =
        event.key === "ArrowLeft"
          ? -step
          : event.key === "ArrowRight"
            ? step
            : 0;
      const dy =
        event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;

      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== selectedId) return item;
          if (isShapeAnnotation(item)) {
            return {
              ...item,
              x1: clamp(item.x1 + dx, 0, natural.w),
              y1: clamp(item.y1 + dy, 0, natural.h),
              x2: clamp(item.x2 + dx, 0, natural.w),
              y2: clamp(item.y2 + dy, 0, natural.h),
            };
          }
          return {
            ...item,
            x: clamp(item.x + dx, 0, natural.w - 4),
            y: clamp(item.y + dy, 0, natural.h - 4),
          };
        }),
      );
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [
    attemptClose,
    deleteActiveAnnotation,
    drawDrag,
    editingId,
    handleApply,
    isApplying,
    items,
    natural,
    scale,
    selectedId,
    showDiscardConfirm,
    startEditing,
    stopEditing,
  ]);

  function handleImageLoad(event: React.SyntheticEvent<HTMLImageElement>) {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (!naturalWidth || !naturalHeight) {
      setErrorMessage("Could not load this image.");
      return;
    }

    setNatural({ w: naturalWidth, h: naturalHeight });
  }

  function clientToImagePoint(
    clientX: number,
    clientY: number,
    rect: DOMRect,
  ) {
    if (!natural) {
      return { x: 0, y: 0 };
    }
    return {
      x: clamp((clientX - rect.left) / scale, 0, natural.w),
      y: clamp((clientY - rect.top) / scale, 0, natural.h),
    };
  }

  function handleOverlayPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !natural || isApplying) return;
    if (event.target !== event.currentTarget) return;

    event.preventDefault();

    if (editingId !== null) {
      stopEditing();
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();

    if (tool === "text") {
      const fontPx = annotationFontPx(fontSize, natural.w);
      const id = `annotation-${nextIdRef.current++}`;
      const item: TextAnnotation = {
        id,
        text: "",
        x: clamp((event.clientX - rect.left) / scale, 0, natural.w - 4),
        y: clamp(
          (event.clientY - rect.top) / scale -
            (fontPx * ANNOTATION_LINE_HEIGHT) / 2,
          0,
          natural.h - 4,
        ),
        fontSize,
        color,
      };

      setItems((prev) => [...prev, item]);
      setSelectedId(id);
      setEditingId(id);
      return;
    }

    const point = clientToImagePoint(event.clientX, event.clientY, rect);
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedId(null);
    setDrawDrag({
      pointerId: event.pointerId,
      kind: tool,
      startX: point.x,
      startY: point.y,
    });
    setDraftShape({
      id: `draft-${nextIdRef.current}`,
      kind: tool,
      x1: point.x,
      y1: point.y,
      x2: point.x,
      y2: point.y,
      color,
      strokeWidth,
    });
  }

  function handleOverlayPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!drawDrag || drawDrag.pointerId !== event.pointerId || !natural) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const point = clientToImagePoint(event.clientX, event.clientY, rect);
    setDraftShape((current) =>
      current
        ? {
            ...current,
            x2: point.x,
            y2: point.y,
          }
        : current,
    );
  }

  function finishShapeDraw(event: React.PointerEvent<HTMLDivElement>) {
    if (!drawDrag || drawDrag.pointerId !== event.pointerId) return;

    const draft = draftShape;
    setDrawDrag(null);
    setDraftShape(null);

    if (!draft || !shapeHasDrawableSize(draft)) return;

    const id = `annotation-${nextIdRef.current++}`;
    const committed: ShapeAnnotation = { ...draft, id };
    setItems((prev) => [...prev, committed]);
    setSelectedId(id);
  }

  function getItemDragProps(item: ImageAnnotation) {
    return {
      onPointerDown: (event: React.PointerEvent<Element>) => {
        if (event.button !== 0 || isApplying) return;
        event.preventDefault();
        event.stopPropagation();

        if (editingId !== null && editingId !== item.id) stopEditing();

        (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
        selectItem(item);
        setDrag({
          id: item.id,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startItemX: isTextAnnotation(item) ? item.x : item.x1,
          startItemY: isTextAnnotation(item) ? item.y : item.y1,
          startShape: isShapeAnnotation(item)
            ? {
                x1: item.x1,
                y1: item.y1,
                x2: item.x2,
                y2: item.y2,
              }
            : undefined,
        });
      },
      onPointerMove: (event: React.PointerEvent<Element>) => {
        if (!drag || drag.pointerId !== event.pointerId || !natural) return;

        const dx = (event.clientX - drag.startX) / scale;
        const dy = (event.clientY - drag.startY) / scale;

        setItems((prev) =>
          prev.map((candidate) => {
            if (candidate.id !== drag.id) return candidate;
            if (isShapeAnnotation(candidate) && drag.startShape) {
              const nextX1 = drag.startShape.x1 + dx;
              const nextY1 = drag.startShape.y1 + dy;
              const nextX2 = drag.startShape.x2 + dx;
              const nextY2 = drag.startShape.y2 + dy;
              const minX = Math.min(nextX1, nextX2);
              const maxX = Math.max(nextX1, nextX2);
              const minY = Math.min(nextY1, nextY2);
              const maxY = Math.max(nextY1, nextY2);
              let adjustX = 0;
              let adjustY = 0;
              if (minX < 0) adjustX = -minX;
              else if (maxX > natural.w) adjustX = natural.w - maxX;
              if (minY < 0) adjustY = -minY;
              else if (maxY > natural.h) adjustY = natural.h - maxY;
              return {
                ...candidate,
                x1: nextX1 + adjustX,
                y1: nextY1 + adjustY,
                x2: nextX2 + adjustX,
                y2: nextY2 + adjustY,
              };
            }
            if (isTextAnnotation(candidate)) {
              return {
                ...candidate,
                x: clamp(drag.startItemX + dx, 0, natural.w - 4),
                y: clamp(drag.startItemY + dy, 0, natural.h - 4),
              };
            }
            return candidate;
          }),
        );
      },
      onPointerUp: (event: React.PointerEvent<Element>) => {
        if (drag?.pointerId !== event.pointerId) return;
        setDrag(null);
      },
      onPointerCancel: (event: React.PointerEvent<Element>) => {
        if (drag?.pointerId !== event.pointerId) return;
        setDrag(null);
      },
    };
  }

  function getItemTextStyle(item: TextAnnotation): React.CSSProperties {
    return {
      fontSize: natural ? annotationFontPx(item.fontSize, displayWidth) : 0,
      color: item.color,
      lineHeight: ANNOTATION_LINE_HEIGHT,
      fontWeight: ANNOTATION_FONT_WEIGHT,
      fontFamily: ANNOTATION_FONT_FAMILY,
      whiteSpace: "pre",
    };
  }

  function renderShapeSvg(
    shape: ShapeAnnotation,
    options?: { selected?: boolean; draft?: boolean },
  ) {
    const strokePx = natural
      ? annotationStrokePx(shape.strokeWidth, displayWidth)
      : 2;
    const selected = Boolean(options?.selected);
    const draft = Boolean(options?.draft);
    const dragProps = draft ? {} : getItemDragProps(shape);

    if (shape.kind === "rectangle") {
      const bounds = shapeBounds(shape);
      return (
        <g key={shape.id} className={draft ? "pointer-events-none" : undefined}>
          <rect
            x={bounds.left * scale}
            y={bounds.top * scale}
            width={(bounds.right - bounds.left) * scale}
            height={(bounds.bottom - bounds.top) * scale}
            fill="transparent"
            stroke="transparent"
            strokeWidth={Math.max(14, strokePx + 10)}
            className={draft ? undefined : "cursor-move"}
            {...dragProps}
          />
          <rect
            x={bounds.left * scale}
            y={bounds.top * scale}
            width={(bounds.right - bounds.left) * scale}
            height={(bounds.bottom - bounds.top) * scale}
            fill="transparent"
            stroke={shape.color}
            strokeWidth={strokePx}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={draft ? 0.85 : 1}
            className="pointer-events-none"
          />
          {selected ? (
            <rect
              x={bounds.left * scale - 3}
              y={bounds.top * scale - 3}
              width={(bounds.right - bounds.left) * scale + 6}
              height={(bounds.bottom - bounds.top) * scale + 6}
              fill="transparent"
              stroke="rgba(255,255,255,0.9)"
              strokeWidth={1}
              strokeDasharray="4 3"
              className="pointer-events-none"
            />
          ) : null}
        </g>
      );
    }

    const x1 = shape.x1 * scale;
    const y1 = shape.y1 * scale;
    const x2 = shape.x2 * scale;
    const y2 = shape.y2 * scale;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLength = Math.max(strokePx * 3.2, 8);
    const headWidth = headLength * 0.55;
    const tipX = x2;
    const tipY = y2;
    const leftX =
      tipX - headLength * Math.cos(angle) + headWidth * Math.sin(angle);
    const leftY =
      tipY - headLength * Math.sin(angle) - headWidth * Math.cos(angle);
    const rightX =
      tipX - headLength * Math.cos(angle) - headWidth * Math.sin(angle);
    const rightY =
      tipY - headLength * Math.sin(angle) + headWidth * Math.cos(angle);

    return (
      <g key={shape.id} className={draft ? "pointer-events-none" : undefined}>
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="transparent"
          strokeWidth={Math.max(14, strokePx + 10)}
          strokeLinecap="round"
          className={draft ? undefined : "cursor-move"}
          {...dragProps}
        />
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={shape.color}
          strokeWidth={strokePx}
          strokeLinecap="round"
          opacity={draft ? 0.85 : 1}
          className="pointer-events-none"
        />
        {shape.kind === "arrow" ? (
          <polygon
            points={`${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`}
            fill={shape.color}
            opacity={draft ? 0.85 : 1}
            className="pointer-events-none"
          />
        ) : null}
        {selected ? (
          <>
            <circle
              cx={x1}
              cy={y1}
              r={3.5}
              fill="white"
              stroke={shape.color}
              strokeWidth={1.25}
              className="pointer-events-none"
            />
            <circle
              cx={x2}
              cy={y2}
              r={3.5}
              fill="white"
              stroke={shape.color}
              strokeWidth={1.25}
              className="pointer-events-none"
            />
          </>
        ) : null}
      </g>
    );
  }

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

  function statusLabel(): string | null {
    if (appliedItems.length === 0) {
      return canRemoveAppliedText ? null : "No annotations yet";
    }
    const parts: string[] = [];
    if (filledTextItems.length > 0) {
      parts.push(
        `${filledTextItems.length} text ${
          filledTextItems.length === 1 ? "label" : "labels"
        }`,
      );
    }
    if (shapeItems.length > 0) {
      parts.push(
        `${shapeItems.length} ${shapeItems.length === 1 ? "shape" : "shapes"}`,
      );
    }
    return parts.join(" · ");
  }

  function discardSummary() {
    if (!hasUnappliedChanges) return "Close without applying your changes?";
    const label = statusLabel();
    return label
      ? `You have ${label.toLowerCase()} that have not been applied to the image.`
      : "Close without applying your changes?";
  }

  const annotationStatusLabel = statusLabel();

  return createPortal(
    <div
      className={`task-detail-image-annotate-overlay fixed inset-0 ${TASK_DETAIL_IMAGE_ANNOTATE_Z_CLASS} flex items-center justify-center bg-zinc-950/55 px-4 py-[1.5vh] backdrop-blur-[3px]`}
      role="dialog"
      aria-modal="true"
      aria-label="Annotate image"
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
          className="flex shrink-0 cursor-grab items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-150 px-5 pt-[11px] pb-1.5 active:cursor-grabbing dark:border-zinc-800"
          onPointerDown={startDialogMove}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              role="toolbar"
              aria-label="Annotation tools"
              className="flex shrink-0 items-center rounded-full border border-zinc-200/90 bg-white/90 p-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] dark:border-zinc-700 dark:bg-zinc-950/70"
            >
              {ANNOTATE_TOOLS.map((entry) => {
                const selected = tool === entry.id;
                const Icon =
                  entry.id === "text"
                    ? LuType
                    : entry.id === "rectangle"
                      ? LuSquare
                      : entry.id === "line"
                        ? LineToolIcon
                        : ArrowToolIcon;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    title={entry.label}
                    aria-label={entry.label}
                    aria-pressed={selected}
                    disabled={isApplying}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      if (editingId !== null) stopEditing();
                      setTool(entry.id);
                    }}
                    className={`flex size-[28px] cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      selected
                        ? "bg-zinc-900 text-white shadow-sm dark:bg-zinc-100 dark:text-zinc-900"
                        : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    }`}
                  >
                    <Icon className="size-[14px]" />
                  </button>
                );
              })}
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold leading-tight text-zinc-900 dark:text-zinc-50">
                Annotate image
              </h2>
              <p className="truncate text-[11px] text-zinc-400 dark:text-zinc-400">
                {activeToolMeta.hint}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close annotate dialog"
            onClick={attemptClose}
            disabled={isApplying}
            className={`flex size-[29px] -mt-[3px] -mr-[3px] shrink-0 translate-x-[5px] cursor-pointer items-center justify-center rounded-full bg-zinc-200/30 text-zinc-500 transition-colors hover:text-zinc-600 disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
          >
            <LuX className="size-[15px]" aria-hidden="true" />
          </button>
        </div>

        <div
          ref={stageRef}
          className="relative min-h-0 flex-1 select-none overflow-hidden bg-[#8f8f8a]"
        >
          <div className="absolute inset-0 overflow-auto">
            <div
              className="flex min-h-full min-w-full"
              style={{ padding: STAGE_PADDING_PX }}
            >
              <div
                className="relative m-auto shrink-0"
                style={{
                  width: natural ? displayWidth : 1,
                  height: natural ? displayHeight : 1,
                  opacity: natural ? 1 : 0,
                  backgroundColor: "#2e2e33",
                  backgroundImage:
                    "conic-gradient(#3a3a40 25%, transparent 0 50%, #3a3a40 0 75%, transparent 0)",
                  backgroundSize: "16px 16px",
                }}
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

                <div
                  ref={overlayRef}
                  className={`absolute inset-0 touch-none overflow-hidden ${
                    tool === "text" ? "cursor-crosshair" : "cursor-crosshair"
                  }`}
                  onPointerDown={handleOverlayPointerDown}
                  onPointerMove={handleOverlayPointerMove}
                  onPointerUp={finishShapeDraw}
                  onPointerCancel={() => {
                    setDrawDrag(null);
                    setDraftShape(null);
                  }}
                >
                  <svg
                    className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                    width={displayWidth || 1}
                    height={displayHeight || 1}
                  >
                    <g className="pointer-events-auto">
                      {items.filter(isShapeAnnotation).map((shape) =>
                        renderShapeSvg(shape, {
                          selected: shape.id === selectedId,
                        }),
                      )}
                      {draftShape ? renderShapeSvg(draftShape, { draft: true }) : null}
                    </g>
                  </svg>

                  {items.filter(isTextAnnotation).map((item) => {
                    const isSelected = item.id === selectedId;
                    const positionStyle = {
                      left: item.x * scale,
                      top: item.y * scale,
                    };

                    if (item.id === editingId) {
                      return (
                        <div
                          key={item.id}
                          className="absolute inline-grid min-w-[1ch] outline outline-1 outline-offset-2 outline-white/90"
                          style={{
                            ...positionStyle,
                            ...getItemTextStyle(item),
                          }}
                          onPointerDown={(event) => event.stopPropagation()}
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
                              setItems((prev) =>
                                prev.map((candidate) =>
                                  candidate.id === item.id &&
                                  isTextAnnotation(candidate)
                                    ? { ...candidate, text }
                                    : candidate,
                                ),
                              );
                            }}
                            onKeyDown={(event) => {
                              if (
                                (event.metaKey || event.ctrlKey) &&
                                (event.key === "Backspace" ||
                                  event.key === "Delete")
                              ) {
                                event.preventDefault();
                                event.stopPropagation();
                                deleteActiveAnnotation();
                              }
                            }}
                            className="col-start-1 row-start-1 m-0 w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none placeholder:text-white/50"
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
                            ? "outline outline-1 outline-offset-2 outline-white/90"
                            : "hover:outline hover:outline-1 hover:outline-offset-2 hover:outline-white/50"
                        }`}
                        style={{
                          ...positionStyle,
                          ...getItemTextStyle(item),
                        }}
                        onDoubleClick={() => startEditing(item.id)}
                        {...getItemDragProps(item)}
                      >
                        {item.text}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {!natural && !errorMessage ? (
            <p className="absolute text-sm text-zinc-400">Loading image…</p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-zinc-200 px-5 py-[10.5px] dark:border-zinc-800">
          <div className="flex items-center gap-1.5">
            <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
              Color
            </span>
            {ANNOTATION_COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Annotation color ${swatch}`}
                aria-pressed={color.toLowerCase() === swatch}
                disabled={isApplying}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setColor(swatch);
                  updateSelected({ color: swatch });
                }}
                className={`size-[21px] cursor-pointer rounded-full border border-zinc-300 transition-shadow disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-600 ${
                  color.toLowerCase() === swatch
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
                aria-label="Custom annotation color"
                value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#000000"}
                disabled={isApplying}
                onChange={(event) => {
                  setColor(event.target.value);
                  updateSelected({ color: event.target.value });
                }}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="task-detail-image-annotate-size"
              className="mr-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400"
            >
              {sizeControlIsStroke ? "Stroke" : "Size"}
            </label>
            <select
              id="task-detail-image-annotate-size"
              value={sizeControlIsStroke ? strokeWidth : fontSize}
              disabled={isApplying}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (sizeControlIsStroke) {
                  setStrokeWidth(next);
                  updateSelected({ strokeWidth: next });
                } else {
                  setFontSize(next);
                  updateSelected({ fontSize: next });
                }
              }}
              className="cursor-pointer rounded-full border border-zinc-200 bg-white px-2.5 py-[4px] text-[10.5px] font-medium leading-none text-zinc-700 outline-none transition-colors hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {(sizeControlIsStroke
                ? ANNOTATION_STROKE_WIDTHS
                : ANNOTATION_FONT_SIZES
              ).map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
              {sizeControlIsStroke
                ? ANNOTATION_STROKE_WIDTHS.includes(
                    strokeWidth as (typeof ANNOTATION_STROKE_WIDTHS)[number],
                  )
                  ? null
                  : (
                      <option value={strokeWidth}>{strokeWidth}</option>
                    )
                : ANNOTATION_FONT_SIZES.includes(
                      fontSize as (typeof ANNOTATION_FONT_SIZES)[number],
                    )
                  ? null
                  : (
                      <option value={fontSize}>{fontSize}</option>
                    )}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
              Zoom
            </span>
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => changeZoom(-ZOOM_STEP)}
              disabled={isApplying || zoom <= MIN_ZOOM}
              className="flex size-5 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <LuMinus className="size-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Reset zoom to fit"
              title="Reset zoom to fit"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setZoom(1)}
              disabled={isApplying || zoom === 1}
              className="min-w-[38px] cursor-pointer rounded-full px-1 py-[3px] text-center text-[10.5px] font-medium tabular-nums text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-default disabled:hover:bg-transparent dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => changeZoom(ZOOM_STEP)}
              disabled={isApplying || zoom >= MAX_ZOOM}
              className="flex size-5 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <LuPlus className="size-3" aria-hidden="true" />
            </button>
          </div>

          {annotationStatusLabel ? (
            <span className="min-w-0 flex-1 truncate text-[10.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
              {annotationStatusLabel}
            </span>
          ) : (
            <span className="min-w-0 flex-1" aria-hidden="true" />
          )}

          <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            {canRemoveAppliedText && onRemoveAppliedText ? (
              <button
                type="button"
                title="Revert the image to how it was before annotations were applied"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (isApplying) return;
                  onRemoveAppliedText();
                }}
                disabled={isApplying}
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
                if (isApplying || !canDeleteActiveAnnotation) return;
                deleteActiveAnnotation();
              }}
              disabled={!canDeleteActiveAnnotation || isApplying}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-[5px] text-[10.5px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <LuTrash2 className="size-3" aria-hidden="true" />
              Delete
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
              <LuCheck className="size-3" aria-hidden="true" />
              {isApplying ? "Applying…" : "Apply"}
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
            aria-labelledby="task-detail-image-annotate-discard-title"
            aria-describedby="task-detail-image-annotate-discard-desc"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <div className="w-full max-w-[360px] rounded-[18px] border border-zinc-200 bg-white p-5 shadow-[0_16px_40px_rgba(15,23,42,0.22)] dark:border-zinc-700 dark:bg-zinc-900">
              <h3
                id="task-detail-image-annotate-discard-title"
                className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50"
              >
                Discard annotations?
              </h3>
              <p
                id="task-detail-image-annotate-discard-desc"
                className="mt-1.5 text-[12px] leading-snug text-zinc-500 dark:text-zinc-400"
              >
                {discardSummary()}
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
