import {
  getEditorTextBlockRects,
} from "./detail-image-text-clearance";
import {
  getLineCanvasWrappers,
  getLineElements,
  getLineImageWrappers,
  getLineIndex,
  isDetailLineEmpty,
  isDetailPdfPreviewWrapper,
  syncLineEmptyState,
} from "./detail-lines";

type Box = { left: number; top: number; right: number; bottom: number };

function horizontalOverlap(a: Box, b: Box) {
  return Math.min(a.right, b.right) - Math.max(a.left, b.left);
}

function verticalOverlap(a: Box, b: Box) {
  return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
}

function boxOverlapsRect(box: Box, rect: DOMRect) {
  return horizontalOverlap(box, rect) > 0 && verticalOverlap(box, rect) > 0;
}

function ensureContentBelowWrapper(wrapper: HTMLElement) {
  let next = wrapper.nextSibling;

  while (
    next?.nodeType === Node.TEXT_NODE &&
    !(next.textContent ?? "").replace(/\u200B/g, "").trim()
  ) {
    const toRemove = next;
    next = next.nextSibling;
    toRemove.remove();
  }

  if (!next) {
    wrapper.after(document.createElement("br"));
  }
}

/** Line holds image(s) and/or PDF preview(s) but no editable text (title excluded). */
export function isImageCanvasLine(line: HTMLElement) {
  if (line.dataset.lineType === "h1") return false;
  if (!isDetailLineEmpty(line)) return false;
  return getLineCanvasWrappers(line).length > 0;
}

export function isDetailCanvasAttachmentWrapper(wrapper: HTMLElement) {
  return (
    wrapper.classList.contains("detail-image-wrapper") ||
    isDetailPdfPreviewWrapper(wrapper)
  );
}

export function canUseImageCanvasPlacement(
  editor: HTMLElement,
  wrapper: HTMLElement,
  dropRect: Box,
) {
  const line = wrapper.closest(".detail-line");
  if (!(line instanceof HTMLElement) || !isImageCanvasLine(line)) {
    return false;
  }

  const textRects = getEditorTextBlockRects(editor);
  return !textRects.some((rect) => boxOverlapsRect(dropRect, rect));
}

export function prepareFreeImageWrapper(wrapper: HTMLElement) {
  delete wrapper.dataset.imageRow;
  wrapper.dataset.freePosition = "true";
  wrapper.style.float = "none";
  wrapper.style.removeProperty("display");
  wrapper.style.removeProperty("clear");
  wrapper.style.removeProperty("vertical-align");
  wrapper.style.removeProperty("margin-right");
  wrapper.style.marginBottom = "0";
  wrapper.style.position = "absolute";
  if (isDetailPdfPreviewWrapper(wrapper)) {
    wrapper.style.margin = "0";
  }
}

export function applyFreeImageViewportPosition(
  wrapper: HTMLElement,
  line: HTMLElement,
  viewportLeft: number,
  viewportTop: number,
) {
  prepareFreeImageWrapper(wrapper);

  const lineRect = line.getBoundingClientRect();
  const style = getComputedStyle(line);
  const padLeft = parseFloat(style.paddingLeft) || 0;
  const padTop = parseFloat(style.paddingTop) || 0;

  const left = Math.max(
    0,
    Math.round(viewportLeft - lineRect.left - line.clientLeft - padLeft),
  );
  const top = Math.max(
    0,
    Math.round(viewportTop - lineRect.top - line.clientTop - padTop),
  );

  wrapper.style.marginLeft = "";
  wrapper.style.marginTop = "";
  wrapper.style.left = `${left}px`;
  wrapper.style.top = `${top}px`;

  syncImageCanvasLineBounds(line);
}

export function syncImageCanvasLineBounds(line: HTMLElement) {
  const wrappers = getLineCanvasWrappers(line);
  const hasFree = wrappers.some(
    (wrapper) => wrapper.dataset.freePosition === "true",
  );

  if (!isImageCanvasLine(line) && !hasFree) {
    line.style.removeProperty("position");
    line.style.removeProperty("min-height");
    return;
  }

  line.style.position = "relative";

  let maxBottom = 0;
  const lineRect = line.getBoundingClientRect();
  for (const wrapper of wrappers) {
    const rect = wrapper.getBoundingClientRect();
    maxBottom = Math.max(maxBottom, rect.bottom - lineRect.top);
  }

  const padBottom = parseFloat(getComputedStyle(line).paddingBottom) || 0;
  line.style.minHeight = `${Math.ceil(maxBottom + padBottom + 8)}px`;
}

/** Pick the image canvas line that best contains the drop point. */
export function findImageCanvasLineForDrop(
  editor: HTMLElement,
  dropTop: number,
  sourceLine: HTMLElement,
) {
  const lines = getLineElements(editor);
  let best: HTMLElement | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const line of lines) {
    if (getLineIndex(editor, line) <= 0) continue;
    if (!isImageCanvasLine(line)) continue;

    const rect = line.getBoundingClientRect();
    if (dropTop >= rect.top && dropTop <= rect.bottom) {
      return line;
    }

    const distance = Math.min(
      Math.abs(dropTop - rect.top),
      Math.abs(dropTop - rect.bottom),
    );
    if (distance < bestDistance) {
      bestDistance = distance;
      best = line;
    }
  }

  return best ?? (isImageCanvasLine(sourceLine) ? sourceLine : null);
}

export function reparentImageWrapperToCanvasLine(
  editor: HTMLElement,
  wrapper: HTMLElement,
  targetLine: HTMLElement,
) {
  const sourceLine = wrapper.closest(".detail-line");
  if (!(sourceLine instanceof HTMLElement) || sourceLine === targetLine) {
    return;
  }

  wrapper.remove();
  targetLine.appendChild(wrapper);
  ensureContentBelowWrapper(wrapper);

  if (
    isImageCanvasLine(sourceLine) &&
    getLineCanvasWrappers(sourceLine).length === 0
  ) {
    sourceLine.remove();
  } else {
    syncImageCanvasLineBounds(sourceLine);
  }

  syncImageCanvasLineBounds(targetLine);
  syncLineEmptyState(editor);
}

export function clampImageCanvasDragDelta(
  editor: HTMLElement,
  startRect: DOMRect,
  deltaX: number,
  deltaY: number,
) {
  const editorRect = editor.getBoundingClientRect();
  const minDeltaX = editorRect.left - startRect.left;
  const maxDeltaX = editorRect.right - startRect.right;
  let nextDeltaX = Math.max(minDeltaX, Math.min(maxDeltaX, deltaX));
  let nextDeltaY = Math.max(editorRect.top - startRect.top, deltaY);

  const textRects = getEditorTextBlockRects(editor);
  if (textRects.length === 0) {
    return { deltaX: nextDeltaX, deltaY: nextDeltaY };
  }

  const proposed: Box = {
    left: startRect.left + nextDeltaX,
    top: startRect.top + nextDeltaY,
    right: startRect.right + nextDeltaX,
    bottom: startRect.bottom + nextDeltaY,
  };

  if (textRects.some((rect) => boxOverlapsRect(proposed, rect))) {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      nextDeltaY += 4;
      proposed.top = startRect.top + nextDeltaY;
      proposed.bottom = startRect.bottom + nextDeltaY;
      if (!textRects.some((rect) => boxOverlapsRect(proposed, rect))) {
        break;
      }
    }
  }

  return { deltaX: nextDeltaX, deltaY: nextDeltaY };
}

export function syncEditorAttachmentCanvasLineBounds(editor: HTMLElement) {
  for (const line of getLineElements(editor)) {
    syncImageCanvasLineBounds(line);
  }
}