import {
  canMoveImageWrapperToLineSlot,
  ensureEmptyTextLineAboveAttachment,
  getEditorDraggableAttachmentWrappers,
  getLineElements,
  getLineImageWrappers,
  getLineIndex,
  isDetailDraggableAttachmentWrapper,
  isDetailPdfPreviewImage,
  isDetailPdfPreviewWrapper,
  moveImageWrapperIntoImageRow,
  moveImageWrapperToLineSlot,
  placeCaretBelowWrapper,
  placeCaretInLine,
} from "./detail-lines";
import {
  applyFreeImageViewportPosition,
  canUseImageCanvasPlacement,
  clampImageCanvasDragDelta,
  findImageCanvasLineForDrop,
  isImageCanvasLine,
  reparentImageWrapperToCanvasLine,
} from "./detail-image-canvas";
import { clampDetailImageWrapperViewportTop } from "./detail-image-text-clearance";

export const DETAIL_IMAGE_DRAG_THRESHOLD_PX = 5;

/**
 * Picks the line gap the image's top edge was dropped into, ignoring the
 * line the image currently sits in.
 */
function getImageDropSlot(
  dropTop: number,
  lines: HTMLElement[],
  sourceLine: HTMLElement,
) {
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index] === sourceLine) continue;

    const rect = lines[index].getBoundingClientRect();
    if (dropTop < rect.top + rect.height / 2) {
      return index;
    }
  }

  return lines.length;
}

type Box = { left: number; top: number; right: number; bottom: number };

type ImageSnapshot = { element: HTMLElement; rect: DOMRect };

type ImageRowTarget = { line: HTMLElement; beforeWrapper: HTMLElement | null };

function getImageWrappers(editor: HTMLElement) {
  return getEditorDraggableAttachmentWrappers(editor);
}

function horizontalOverlap(a: Box, b: Box) {
  return Math.min(a.right, b.right) - Math.max(a.left, b.left);
}

function verticalOverlap(a: Box, b: Box) {
  return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
}

function rectsOverlap(a: Box, b: Box) {
  return horizontalOverlap(a, b) > 0 && verticalOverlap(a, b) > 0;
}

function getLineContentRight(line: HTMLElement) {
  const rect = line.getBoundingClientRect();
  const paddingRight = parseFloat(getComputedStyle(line).paddingRight) || 0;
  return rect.left + line.clientLeft + line.clientWidth - paddingRight;
}

function getLineContentWidth(line: HTMLElement) {
  const style = getComputedStyle(line);
  return (
    line.clientWidth -
    (parseFloat(style.paddingLeft) || 0) -
    (parseFloat(style.paddingRight) || 0)
  );
}

/**
 * Snapshots every other image that does not overlap the drop area, so it can
 * be pinned back to its on-screen position after the dragged image is moved.
 */
function snapshotUnaffectedImages(
  editor: HTMLElement,
  wrapper: HTMLElement,
  dropRect: Box,
) {
  const snapshots: ImageSnapshot[] = [];

  for (const element of getImageWrappers(editor)) {
    if (element === wrapper) continue;
    const rect = element.getBoundingClientRect();
    if (rectsOverlap(rect, dropRect)) continue;
    snapshots.push({ element, rect });
  }

  return snapshots;
}

/**
 * When the drop area sits beside (same height, no horizontal overlap) other
 * images, returns the line to join so the images end up side by side.
 */
function getImageRowTarget(
  editor: HTMLElement,
  wrapper: HTMLElement,
  dropRect: Box,
): ImageRowTarget | null {
  if (!wrapper.classList.contains("detail-image-wrapper")) {
    return null;
  }

  const lines = getLineElements(editor);
  let anchor: { element: HTMLElement; overlap: number } | null = null;

  for (const element of getImageWrappers(editor)) {
    if (element === wrapper) continue;
    if (!element.classList.contains("detail-image-wrapper")) continue;
    const rect = element.getBoundingClientRect();
    const overlap = verticalOverlap(rect, dropRect);
    if (overlap <= 0) continue;
    if (horizontalOverlap(rect, dropRect) > 0) return null;
    if (!anchor || overlap > anchor.overlap) {
      anchor = { element, overlap };
    }
  }

  if (!anchor) return null;

  const line = anchor.element.closest(".detail-line");
  if (!(line instanceof HTMLElement) || lines.indexOf(line) <= 0) return null;

  const rowWrappers = getLineImageWrappers(line).filter(
    (element) => element !== wrapper,
  );
  const rowWidth = rowWrappers.reduce(
    (total, element) => total + element.getBoundingClientRect().width,
    0,
  );
  if (rowWidth + (dropRect.right - dropRect.left) > getLineContentWidth(line)) {
    return null;
  }

  const dropCenter = (dropRect.left + dropRect.right) / 2;
  const beforeWrapper =
    rowWrappers.find((element) => {
      const rect = element.getBoundingClientRect();
      return dropCenter < rect.left + rect.width / 2;
    }) ?? null;

  return { line, beforeWrapper };
}

function getWrapperBaseTop(wrapper: HTMLElement, fallbackTop: number) {
  const marginTop = parseFloat(wrapper.style.marginTop) || 0;
  if (!marginTop) return fallbackTop;
  return wrapper.getBoundingClientRect().top - marginTop;
}

/** Adjusts an image's margins so its top-left corner lands on (left, top). */
function pinImageTo(element: HTMLElement, left: number, top: number) {
  const line = element.closest(".detail-line");
  let rect = element.getBoundingClientRect();

  const currentLeft = parseFloat(element.style.marginLeft) || 0;
  let nextLeft = currentLeft + (left - rect.left);
  if (line instanceof HTMLElement) {
    nextLeft = Math.min(
      nextLeft,
      currentLeft + (getLineContentRight(line) - rect.right),
    );
  }
  nextLeft = Math.max(0, Math.round(nextLeft));
  if (Math.abs(nextLeft - currentLeft) >= 1) {
    element.style.marginLeft = nextLeft > 0 ? `${nextLeft}px` : "";
    rect = element.getBoundingClientRect();
  }

  let targetTop = top;
  if (
    line instanceof HTMLElement &&
    element.classList.contains("detail-image-wrapper")
  ) {
    const baseTop = getWrapperBaseTop(element, rect.top);
    targetTop = clampDetailImageWrapperViewportTop(
      line,
      element,
      top,
      rect.height,
      rect.width,
      baseTop,
    );
  }

  const currentTop = parseFloat(element.style.marginTop) || 0;
  const nextTop = Math.max(0, Math.round(currentTop + (targetTop - rect.top)));
  if (Math.abs(nextTop - currentTop) >= 1) {
    element.style.marginTop = nextTop > 0 ? `${nextTop}px` : "";
  }
}

/**
 * Drags an image freely inside the editor; on drop it is moved to the nearest
 * line gap and offset with margins so it stays exactly where it was released.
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
  const startMarginTop = parseFloat(wrapper.style.marginTop) || 0;
  const startBaseTop = startRect.top - startMarginTop;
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

    const editorRect = editor.getBoundingClientRect();
    const minDeltaX = editorRect.left - startRect.left;
    const maxDeltaX = editorRect.right - startRect.right;
    const minDeltaY = editorRect.top - startRect.top;

    const useCanvasDrag =
      wrapper.classList.contains("detail-image-wrapper") &&
      isImageCanvasLine(line);

    if (useCanvasDrag) {
      const clamped = clampImageCanvasDragDelta(
        editor,
        startRect,
        deltaX,
        deltaY,
      );
      lastDeltaX = clamped.deltaX;
      lastDeltaY = clamped.deltaY;
    } else {
      lastDeltaX = Math.max(minDeltaX, Math.min(maxDeltaX, deltaX));
      let nextDeltaY = canMoveBetweenLines ? Math.max(minDeltaY, deltaY) : 0;

      if (
        wrapper.classList.contains("detail-image-wrapper") &&
        canMoveBetweenLines
      ) {
        const proposedTop = startRect.top + nextDeltaY;
        const clampedTop = clampDetailImageWrapperViewportTop(
          line,
          wrapper,
          proposedTop,
          startRect.height,
          startRect.width,
          startBaseTop,
        );
        nextDeltaY = clampedTop - startRect.top;
      }

      lastDeltaY = nextDeltaY;
    }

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

      const dropRect: Box = {
        left: dropLeft,
        top: dropTop,
        right: dropLeft + startRect.width,
        bottom: dropTop + startRect.height,
      };

      if (
        wrapper.classList.contains("detail-image-wrapper") &&
        canUseImageCanvasPlacement(editor, wrapper, dropRect)
      ) {
        const targetLine =
          findImageCanvasLineForDrop(editor, dropTop, line) ?? line;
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

      const unaffectedImages = snapshotUnaffectedImages(
        editor,
        wrapper,
        dropRect,
      );

      let movedToLowerSlot = false;

      if (canMoveBetweenLines) {
        const rowTarget = getImageRowTarget(editor, wrapper, dropRect);
        const sourceLine = wrapper.closest(".detail-line");

        if (rowTarget) {
          moveImageWrapperIntoImageRow(
            editor,
            wrapper,
            rowTarget.line,
            rowTarget.beforeWrapper,
          );
        } else if (sourceLine instanceof HTMLElement) {
          const sourceIndex = getLineIndex(editor, sourceLine);
          const slot = getImageDropSlot(
            dropTop,
            getLineElements(editor),
            sourceLine,
          );
          if (canMoveImageWrapperToLineSlot(editor, wrapper, slot)) {
            movedToLowerSlot = slot > sourceIndex;
            moveImageWrapperToLineSlot(editor, wrapper, slot);
          }
        }
      }

      wrapper.style.marginLeft = "";
      wrapper.style.marginTop = "";

      const snapshotRects = new Map(
        unaffectedImages.map(({ element, rect }) => [element, rect]),
      );
      for (const element of getImageWrappers(editor)) {
        if (element === wrapper) {
          if (isDetailPdfPreviewWrapper(wrapper)) {
            // Prefer real empty lines above a PDF over margin-only offset so
            // the gap stays editable after drop.
            if (!movedToLowerSlot && lastDeltaY > 12) {
              const emptyAbove = ensureEmptyTextLineAboveAttachment(
                editor,
                wrapper,
              );
              if (emptyAbove) {
                placeCaretInLine(emptyAbove);
              }
            }
            continue;
          }

          if (movedToLowerSlot) {
            continue;
          }

          const verticalOffset = dropTop - startBaseTop;
          if (verticalOffset > 12) {
            const emptyAbove = ensureEmptyTextLineAboveAttachment(
              editor,
              wrapper,
            );
            if (emptyAbove) {
              pinImageTo(wrapper, dropLeft, startBaseTop);
              placeCaretInLine(emptyAbove);
              continue;
            }
          }

          pinImageTo(wrapper, dropLeft, dropTop);
          continue;
        }
        const rect = snapshotRects.get(element);
        if (rect) pinImageTo(element, rect.left, rect.top);
      }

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
