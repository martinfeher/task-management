import {
  getLineCanvasWrappers,
  getLineElements,
  getLineIndex,
  isDetailLineEmpty,
  isDetailPdfPreviewWrapper,
  syncLineEmptyState,
} from "./detail-lines";

type Box = { left: number; top: number; right: number; bottom: number };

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

/**
 * Free absolute placement is allowed for any body-line image/PDF preview.
 * Overlap with text or other images is intentional (not blocked).
 */
export function canUseFreeImagePlacement(
  editor: HTMLElement,
  wrapper: HTMLElement,
) {
  if (!isDetailCanvasAttachmentWrapper(wrapper)) return false;

  const line = wrapper.closest(".detail-line");
  if (!(line instanceof HTMLElement)) return false;

  return getLineIndex(editor, line) > 0;
}

/** @deprecated Prefer canUseFreeImagePlacement — kept for call-site compatibility. */
export function canUseImageCanvasPlacement(
  editor: HTMLElement,
  wrapper: HTMLElement,
  _dropRect?: Box,
) {
  return canUseFreeImagePlacement(editor, wrapper);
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

/**
 * Pick the body line that best contains the drop point (text or image lines).
 * Free images may sit on text lines and overlap their content.
 */
export function findLineForFreeImageDrop(
  editor: HTMLElement,
  dropTop: number,
  sourceLine: HTMLElement,
) {
  const lines = getLineElements(editor);
  let best: HTMLElement | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const line of lines) {
    if (getLineIndex(editor, line) <= 0) continue;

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

  if (best) return best;
  return getLineIndex(editor, sourceLine) > 0 ? sourceLine : null;
}

/** @deprecated Prefer findLineForFreeImageDrop. */
export function findImageCanvasLineForDrop(
  editor: HTMLElement,
  dropTop: number,
  sourceLine: HTMLElement,
) {
  return findLineForFreeImageDrop(editor, dropTop, sourceLine);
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

/** Clamp drag deltas to the editor box only — text/image overlap is allowed. */
export function clampImageCanvasDragDelta(
  editor: HTMLElement,
  startRect: DOMRect,
  deltaX: number,
  deltaY: number,
  options?: { allowVertical?: boolean },
) {
  const allowVertical = options?.allowVertical !== false;
  const editorRect = editor.getBoundingClientRect();
  const minDeltaX = editorRect.left - startRect.left;
  const maxDeltaX = editorRect.right - startRect.right;
  const nextDeltaX = Math.max(minDeltaX, Math.min(maxDeltaX, deltaX));
  const nextDeltaY = allowVertical
    ? Math.max(editorRect.top - startRect.top, deltaY)
    : 0;

  return { deltaX: nextDeltaX, deltaY: nextDeltaY };
}

export function syncEditorAttachmentCanvasLineBounds(editor: HTMLElement) {
  for (const line of getLineElements(editor)) {
    syncImageCanvasLineBounds(line);
  }
}