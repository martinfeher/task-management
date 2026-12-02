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
  clampImageCanvasDragDelta,
  prepareFloatedDetailAttachmentWrapper,
  reparentImageWrapperToCanvasLine,
} from "./detail-image-canvas";
import {
  clearDetailImageDropPreview,
  resolveDetailImageDropSlot,
  setDetailImageDropPreview,
} from "./detail-image-drop-slot";

export const DETAIL_IMAGE_DRAG_THRESHOLD_PX = 5;

const DETAIL_IMAGE_DRAG_AUTO_SCROLL_EDGE_PX = 72;
const DETAIL_IMAGE_DRAG_AUTO_SCROLL_MAX_PX = 18;
const DETAIL_IMAGE_DROP_SCROLL_PADDING_PX = 28;

function getTaskDetailsEditorScrollContainer(editor: HTMLElement): HTMLElement {
  if (editor.scrollHeight > editor.clientHeight + 1) {
    return editor;
  }

  let node: HTMLElement | null = editor.parentElement;
  while (node) {
    if (node.scrollHeight > node.clientHeight + 1) {
      const overflowY = window.getComputedStyle(node).overflowY;
      if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
        return node;
      }
    }
    if (node.hasAttribute("data-task-details-panel")) {
      break;
    }
    node = node.parentElement;
  }

  return editor;
}

/** Positive when scrolled downward. */
function tickDetailImageDragAutoScroll(
  editor: HTMLElement,
  clientY: number,
): number {
  const container = getTaskDetailsEditorScrollContainer(editor);
  if (container.scrollHeight <= container.clientHeight + 1) {
    return 0;
  }

  const rect = container.getBoundingClientRect();
  let delta = 0;

  if (clientY > rect.bottom - DETAIL_IMAGE_DRAG_AUTO_SCROLL_EDGE_PX) {
    const depth =
      (clientY - (rect.bottom - DETAIL_IMAGE_DRAG_AUTO_SCROLL_EDGE_PX)) /
      DETAIL_IMAGE_DRAG_AUTO_SCROLL_EDGE_PX;
    delta = Math.ceil(
      DETAIL_IMAGE_DRAG_AUTO_SCROLL_MAX_PX * Math.min(1, Math.max(0, depth)),
    );
  } else if (clientY < rect.top + DETAIL_IMAGE_DRAG_AUTO_SCROLL_EDGE_PX) {
    const depth =
      (rect.top + DETAIL_IMAGE_DRAG_AUTO_SCROLL_EDGE_PX - clientY) /
      DETAIL_IMAGE_DRAG_AUTO_SCROLL_EDGE_PX;
    delta = -Math.ceil(
      DETAIL_IMAGE_DRAG_AUTO_SCROLL_MAX_PX * Math.min(1, Math.max(0, depth)),
    );
  }

  if (delta === 0) return 0;

  const before = container.scrollTop;
  const maxScroll = container.scrollHeight - container.clientHeight;
  container.scrollTop = Math.min(maxScroll, Math.max(0, before + delta));
  return container.scrollTop - before;
}

function scrollDetailAttachmentIntoEditorView(
  editor: HTMLElement,
  wrapper: HTMLElement,
) {
  const container = getTaskDetailsEditorScrollContainer(editor);
  if (container.scrollHeight <= container.clientHeight + 1) {
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const rect = wrapper.getBoundingClientRect();
  const padding = DETAIL_IMAGE_DROP_SCROLL_PADDING_PX;
  let scrollDelta = 0;

  if (rect.bottom > containerRect.bottom - padding) {
    scrollDelta += rect.bottom - containerRect.bottom + padding;
  }
  if (rect.top < containerRect.top + padding) {
    scrollDelta -= containerRect.top + padding - rect.top;
  }

  if (scrollDelta === 0) return;

  const maxScroll = container.scrollHeight - container.clientHeight;
  container.scrollTop = Math.min(
    maxScroll,
    Math.max(0, container.scrollTop + scrollDelta),
  );
}

function pointerInDetailImageDragAutoScrollEdge(
  editor: HTMLElement,
  clientY: number,
): boolean {
  const container = getTaskDetailsEditorScrollContainer(editor);
  if (container.scrollHeight <= container.clientHeight + 1) {
    return false;
  }

  const rect = container.getBoundingClientRect();
  return (
    clientY > rect.bottom - DETAIL_IMAGE_DRAG_AUTO_SCROLL_EDGE_PX ||
    clientY < rect.top + DETAIL_IMAGE_DRAG_AUTO_SCROLL_EDGE_PX
  );
}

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

  prepareFloatedDetailAttachmentWrapper(wrapper);
  wrapper.style.marginTop = "";
  pinImageHorizontal(wrapper, dropLeft);
  syncImageRowLayout(targetLine);
  syncLineEmptyState(editor);
}

/**
 * Drags images and in-editor PDF preview cards. Body-line attachments use
 * block-slot row moves (no margin-top / absolute top).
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
  let lastPointerY = startY;
  let autoScrollFrameId: number | null = null;

  function syncDragPreview() {
    wrapper.style.transform = `translate(${Math.round(lastDeltaX)}px, ${Math.round(lastDeltaY)}px)`;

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

  function applyAutoScrollForPointer(clientY: number) {
    const scrollDelta = tickDetailImageDragAutoScroll(editor, clientY);
    if (scrollDelta === 0) return;

    lastDeltaY += scrollDelta;
    syncDragPreview();
  }

  function stopDragAutoScrollLoop() {
    if (autoScrollFrameId !== null) {
      window.cancelAnimationFrame(autoScrollFrameId);
      autoScrollFrameId = null;
    }
  }

  function dragAutoScrollLoop() {
    autoScrollFrameId = null;
    if (finished || !dragging) return;

    applyAutoScrollForPointer(lastPointerY);

    if (pointerInDetailImageDragAutoScrollEdge(editor, lastPointerY)) {
      autoScrollFrameId = window.requestAnimationFrame(dragAutoScrollLoop);
    }
  }

  function scheduleDragAutoScrollLoop() {
    if (autoScrollFrameId !== null) return;
    autoScrollFrameId = window.requestAnimationFrame(dragAutoScrollLoop);
  }

  function beginDragging() {
    dragging = true;
    wrapper.dataset.dragging = "true";
    wrapper.dataset.dragAxis = "free";
    wrapper.setPointerCapture(event.pointerId);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
  }

  function cleanupPointerListeners() {
    stopDragAutoScrollLoop();
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerUp);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    clearDetailImageDropPreview(editor);
  }

  function onPointerMove(moveEvent: PointerEvent) {
    if (finished) return;

    lastPointerY = moveEvent.clientY;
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

    syncDragPreview();
    applyAutoScrollForPointer(lastPointerY);
    scheduleDragAutoScrollLoop();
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

      placeDetailImageAfterDrop(
        editor,
        wrapper,
        dropTop,
        dropLeft,
        line,
        startTop,
      );
      scrollDetailAttachmentIntoEditorView(editor, wrapper);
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
      ".detail-image-controls-toolbar, .detail-image-delete, .detail-image-crop, .detail-image-annotate, .detail-image-extract-text, .detail-image-gif-toggle, .detail-image-more, .detail-pdf-open-tab, .detail-pdf-annotate, .detail-pdf-download, [data-resize], [data-pdf-preview-resize], .detail-pdf-preview-resize-handle",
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