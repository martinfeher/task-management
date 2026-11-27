import {
  DETAIL_LINE_CLASS,
  getLineIndex,
  isDetailDraggableAttachmentWrapper,
  isDetailPdfPreviewImage,
  isDetailPdfPreviewWrapper,
  placeCaretBelowWrapper,
  syncImageRowLayout,
  syncLineEmptyState,
} from "./detail-lines";
import {
  applyFreeImageViewportPosition,
  canUseFreeImagePlacement,
  clampImageCanvasDragDelta,
  findLineForFreeImageDrop,
  prepareFloatedDetailImageWrapper,
  reparentImageWrapperToCanvasLine,
} from "./detail-image-canvas";
import {
  clearDetailImageDropPreview,
  resolveDetailImageDropSlot,
  setDetailImageDropPreview,
} from "./detail-image-drop-slot";

export const DETAIL_IMAGE_DRAG_THRESHOLD_PX = 5;

/** Adjusts horizontal margin so the image's left edge lands on `left`. */
function pinImageHorizontal(element: HTMLElement, left: number) {
  const line = element.closest(".detail-line");
  let rect = element.getBoundingClientRect();

  const currentLeft = parseFloat(element.style.marginLeft) || 0;
  let nextLeft = currentLeft + (left - rect.left);
  if (line instanceof HTMLElement) {
    const style = getComputedStyle(line);
    const paddingRight = parseFloat(style.paddingRight) || 0;
    const contentRight =
      line.getBoundingClientRect().left +
      line.clientLeft +
      line.clientWidth -
      paddingRight;
    nextLeft = Math.min(
      nextLeft,
      currentLeft + (contentRight - rect.right),
    );
  }
  nextLeft = Math.max(0, Math.round(nextLeft));
  if (Math.abs(nextLeft - currentLeft) >= 1) {
    element.style.marginLeft = nextLeft > 0 ? `${nextLeft}px` : "";
  }
}

function placeDetailImageAfterDrop(
  editor: HTMLElement,
  wrapper: HTMLElement,
  dropTop: number,
  dropLeft: number,
  sourceLine: HTMLElement,
  startTop: number,
) {
  const slot = resolveDetailImageDropSlot(
    editor,
    sourceLine,
    startTop,
    dropTop,
  );
  const targetLine = slot.targetLine;
  const currentLine = wrapper.closest(`.${DETAIL_LINE_CLASS}`);

  if (
    currentLine instanceof HTMLElement &&
    currentLine !== targetLine
  ) {
    reparentImageWrapperToCanvasLine(editor, wrapper, targetLine);
  }

  prepareFloatedDetailImageWrapper(wrapper);
  wrapper.style.marginTop = "";
  pinImageHorizontal(wrapper, dropLeft);
  syncImageRowLayout(targetLine);
  syncLineEmptyState(editor);
}

/**
 * Drags an image inside the editor. Body-line images use block-slot row moves
 * (no margin-top). PDF previews may use absolute free placement.
 */
export function startImagePointerInteraction(
  event: PointerEvent,
  wrapper: HTMLElement,
  line: HTMLElement,
  editor: HTMLElement,
  onComplete: () => void,
  onTap?: () => void,
) {
  window.getSelection()?.removeAllRanges();

  const startX = event.clientX;
  const startY = event.clientY;
  const startRect = wrapper.getBoundingClientRect();
  const startTop = startRect.top;
  const canMoveBetweenLines = getLineIndex(editor, line) > 0;
  let dragging = false;
  let finished = false;
  let lastDeltaX = 0;
  let lastDeltaY = 0;

  function beginDragging() {
    dragging = true;
    wrapper.dataset.dragging = "true";
    wrapper.dataset.dragAxis = "free";
    wrapper.setPointerCapture(event.pointerId);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
  }

  function cleanupPointerListeners() {
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerUp);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    clearDetailImageDropPreview(editor);
  }

  function onPointerMove(moveEvent: PointerEvent) {
    if (finished) return;

    const deltaX = moveEvent.clientX - startX;
    const deltaY = moveEvent.clientY - startY;

    if (!dragging && Math.hypot(deltaX, deltaY) < DETAIL_IMAGE_DRAG_THRESHOLD_PX) {
      return;
    }

    if (!dragging) {
      beginDragging();
    }

    const clamped = clampImageCanvasDragDelta(
      editor,
      startRect,
      deltaX,
      deltaY,
      { allowVertical: canMoveBetweenLines },
    );
    lastDeltaX = clamped.deltaX;
    lastDeltaY = clamped.deltaY;

    wrapper.style.transform = `translate(${Math.round(lastDeltaX)}px, ${Math.round(lastDeltaY)}px)`;

    if (canUseFreeImagePlacement(editor, wrapper)) {
      clearDetailImageDropPreview(editor);
      return;
    }

    const dropTop = startTop + lastDeltaY;
    const previewSlot = resolveDetailImageDropSlot(
      editor,
      line,
      startTop,
      dropTop,
      { preview: true },
    );
    setDetailImageDropPreview(editor, previewSlot);
  }

  function onPointerUp() {
    // Detach first so blur/focus work in onTap cannot re-enter via pointercancel
    // and open a second overlay that blocks the editor after the first is closed.
    if (finished) return;
    finished = true;
    cleanupPointerListeners();

    if (dragging) {
      if (wrapper.hasPointerCapture(event.pointerId)) {
        wrapper.releasePointerCapture(event.pointerId);
      }

      const dropLeft = startRect.left + lastDeltaX;
      const dropTop = startTop + lastDeltaY;

      wrapper.style.transform = "";
      delete wrapper.dataset.dragging;
      delete wrapper.dataset.dragAxis;

      if (canUseFreeImagePlacement(editor, wrapper)) {
        const targetLine =
          findLineForFreeImageDrop(editor, dropTop, line) ?? line;
        if (targetLine !== line) {
          reparentImageWrapperToCanvasLine(editor, wrapper, targetLine);
        }
        applyFreeImageViewportPosition(
          wrapper,
          targetLine,
          dropLeft,
          dropTop,
        );
        onComplete();
        return;
      }

      placeDetailImageAfterDrop(
        editor,
        wrapper,
        dropTop,
        dropLeft,
        line,
        startTop,
      );
      onComplete();
    } else if (onTap) {
      window.getSelection()?.removeAllRanges();
      onTap();
    } else {
      placeCaretBelowWrapper(wrapper);
      editor.focus();
    }
  }

  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerUp);
}

export function getImageDragTarget(element: EventTarget | null) {
  if (!(element instanceof HTMLElement)) return null;
  if (
    element.closest(
      ".detail-image-delete, .detail-image-crop, .detail-image-annotate, .detail-pdf-open-tab, [data-resize]",
    )
  ) {
    return null;
  }

  const fileWrapper = element.closest(".detail-file-attachment-wrapper");
  if (fileWrapper instanceof HTMLElement && isDetailPdfPreviewWrapper(fileWrapper)) {
    const line = fileWrapper.closest(".detail-line");
    if (line instanceof HTMLElement) {
      return { wrapper: fileWrapper, line };
    }
    return null;
  }

  const wrapper = element.closest(".detail-image-wrapper");
  if (!(wrapper instanceof HTMLElement)) return null;

  const image = wrapper.querySelector("img");
  if (image instanceof HTMLImageElement && isDetailPdfPreviewImage(image)) {
    return null;
  }

  if (!isDetailDraggableAttachmentWrapper(wrapper)) return null;

  const line = wrapper.closest(".detail-line");
  if (!(line instanceof HTMLElement)) return null;

  return { wrapper, line };
}