import {
  getLineIndex,
  isDetailDraggableAttachmentWrapper,
  isDetailPdfPreviewImage,
  isDetailPdfPreviewWrapper,
  placeCaretBelowWrapper,
} from "./detail-lines";
import {
  applyFreeImageViewportPosition,
  canUseFreeImagePlacement,
  clampImageCanvasDragDelta,
  findLineForFreeImageDrop,
  reparentImageWrapperToCanvasLine,
} from "./detail-image-canvas";

export const DETAIL_IMAGE_DRAG_THRESHOLD_PX = 5;

/** Adjusts an image's margins so its top-left corner lands on (left, top). */
function pinImageTo(element: HTMLElement, left: number, top: number) {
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
    rect = element.getBoundingClientRect();
  }

  const currentTop = parseFloat(element.style.marginTop) || 0;
  const nextTop = Math.max(0, Math.round(currentTop + (top - rect.top)));
  if (Math.abs(nextTop - currentTop) >= 1) {
    element.style.marginTop = nextTop > 0 ? `${nextTop}px` : "";
  }
}

/**
 * Drags an image freely inside the editor. On drop, body-line images are
 * placed with absolute free positioning and may overlap text or other images.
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
      const dropTop = startRect.top + lastDeltaY;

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

      // Title-line attachments: keep a simple pin without free overlay placement.
      wrapper.style.marginLeft = "";
      wrapper.style.marginTop = "";
      pinImageTo(wrapper, dropLeft, dropTop);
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
