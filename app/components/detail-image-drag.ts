import {
  DETAIL_LINE_CLASS,
  getLineElements,
  getLineIndex,
  insertEmptyBodyLineBelow,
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

export const DETAIL_IMAGE_DRAG_THRESHOLD_PX = 5;

const LINE_SNAP_THRESHOLD_PX = 10;

/** Adjusts horizontal margin so the image's left edge lands on `left`. */
function pinImageHorizontal(
  element: HTMLElement,
  left: number,
) {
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

function lineHasTextBesideImage(line: HTMLElement) {
  const clone = line.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(".detail-image-wrapper, .detail-file-attachment-wrapper")
    .forEach((node) => node.remove());
  return Boolean(
    (clone.textContent ?? "").replace(/\u00a0|\u200B/g, " ").trim(),
  );
}

function getLineFirstRowBottom(line: HTMLElement) {
  const rect = line.getBoundingClientRect();
  const style = getComputedStyle(line);
  const paddingTop = parseFloat(style.paddingTop) || 0;
  const fontSize = parseFloat(style.fontSize) || 16;
  const rawLineHeight = style.lineHeight;
  const lineHeight =
    rawLineHeight === "normal" || !rawLineHeight
      ? fontSize * 1.7
      : parseFloat(rawLineHeight) || fontSize * 1.7;

  return rect.top + line.clientTop + paddingTop + lineHeight;
}

/**
 * Picks the body line for an image drop. Vertical position is which row holds
 * the image (never margin-top). Inserts new rows when dropping in a gap or
 * below text on a shared line.
 */
function resolveDetailImageDropLine(
  editor: HTMLElement,
  dropTop: number,
  sourceLine: HTMLElement,
) {
  const bodyLines = getLineElements(editor).filter(
    (line) => getLineIndex(editor, line) > 0,
  );
  if (bodyLines.length === 0) return sourceLine;

  for (let index = 0; index < bodyLines.length; index += 1) {
    const line = bodyLines[index];
    const rect = line.getBoundingClientRect();
    const next = bodyLines[index + 1];

    if (dropTop >= rect.top - LINE_SNAP_THRESHOLD_PX && dropTop <= rect.bottom) {
      if (
        lineHasTextBesideImage(line) &&
        dropTop > getLineFirstRowBottom(line) + LINE_SNAP_THRESHOLD_PX
      ) {
        const below = line.nextElementSibling;
        if (
          below instanceof HTMLElement &&
          below.classList.contains(DETAIL_LINE_CLASS) &&
          !lineHasTextBesideImage(below)
        ) {
          return below;
        }
        return insertEmptyBodyLineBelow(editor, line);
      }
      return line;
    }

    if (next) {
      const nextRect = next.getBoundingClientRect();
      if (dropTop > rect.bottom && dropTop < nextRect.top) {
        return insertEmptyBodyLineBelow(editor, line);
      }
    }
  }

  const last = bodyLines[bodyLines.length - 1];
  const lastRect = last.getBoundingClientRect();
  if (dropTop > lastRect.bottom - LINE_SNAP_THRESHOLD_PX) {
    if (!lineHasTextBesideImage(last) && dropTop <= lastRect.bottom) {
      return last;
    }
    return insertEmptyBodyLineBelow(editor, last);
  }

  return findLineForFreeImageDrop(editor, dropTop, sourceLine) ?? sourceLine;
}

function placeDetailImageAfterDrop(
  editor: HTMLElement,
  wrapper: HTMLElement,
  dropTop: number,
  dropLeft: number,
  sourceLine: HTMLElement,
) {
  const targetLine = resolveDetailImageDropLine(editor, dropTop, sourceLine);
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
 * Drags an image inside the editor. Body-line images use row changes for
 * vertical moves (no margin-top). PDF previews may use absolute free placement.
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

      placeDetailImageAfterDrop(
        editor,
        wrapper,
        dropTop,
        dropLeft,
        line,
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