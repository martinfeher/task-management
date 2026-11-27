import {
  getLineCanvasWrappers,
  getLineElements,
  getLineIndex,
  isDetailLineEmpty,
  isDetailPdfPreviewWrapper,
  syncLineEmptyState,
} from "./detail-lines";

type Box = { left: number; top: number; right: number; bottom: number };

export type FreeImagePlacement = {
  x: number;
  y: number;
  /** Display width in px when known (images / PDF previews). */
  w?: number;
};

function parseFreeCoordinate(value: string | null | undefined) {
  if (value == null || value === "") return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

function readStylePx(value: string) {
  if (!value) return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

/** Prefer persisted data-free-* attrs; fall back to inline left/top/width. */
export function readFreeImagePlacement(
  wrapper: HTMLElement,
): FreeImagePlacement | null {
  const x =
    parseFreeCoordinate(wrapper.getAttribute("data-free-x")) ??
    readStylePx(wrapper.style.left);
  const y =
    parseFreeCoordinate(wrapper.getAttribute("data-free-y")) ??
    readStylePx(wrapper.style.top);

  if (x == null || y == null) {
    if (wrapper.dataset.freePosition === "true") {
      return { x: x ?? 0, y: y ?? 0 };
    }
    return null;
  }

  const image =
    wrapper.querySelector<HTMLImageElement>("img.detail-image") ??
    wrapper.querySelector<HTMLImageElement>(
      "img.detail-file-attachment-preview-image",
    );
  const w =
    parseFreeCoordinate(wrapper.getAttribute("data-free-w")) ??
    readStylePx(image?.style.width ?? "") ??
    undefined;

  return { x: Math.max(0, x), y: Math.max(0, y), w };
}

function applyFloatedAttachmentWidth(
  wrapper: HTMLElement,
  placement: FreeImagePlacement,
) {
  if (placement.w == null || !Number.isFinite(placement.w)) return;

  const width = Math.max(1, Math.round(placement.w));
  const image =
    wrapper.querySelector<HTMLImageElement>("img.detail-image") ??
    wrapper.querySelector<HTMLImageElement>(
      "img.detail-file-attachment-preview-image",
    );
  if (image) {
    image.style.width = `${width}px`;
    image.style.height = "auto";
  }
}

export function writeFreeImagePlacement(
  wrapper: HTMLElement,
  placement: FreeImagePlacement,
) {
  const x = Math.max(0, Math.round(placement.x));

  if (wrapper.classList.contains("detail-image-wrapper")) {
    clearFreeImagePlacement(wrapper);
    const inRow = wrapper.dataset.imageRow === "true";
    if (inRow) {
      wrapper.style.removeProperty("float");
      wrapper.style.display = "inline-block";
      wrapper.style.clear = "none";
      wrapper.style.verticalAlign = "top";
    } else {
      wrapper.style.float = "left";
      wrapper.style.removeProperty("display");
      wrapper.style.removeProperty("clear");
      wrapper.style.removeProperty("vertical-align");
      wrapper.style.removeProperty("margin-right");
    }
    if (!wrapper.style.marginBottom) {
      wrapper.style.marginBottom = "0.35rem";
    }
    wrapper.style.marginLeft = x > 0 ? `${x}px` : "";
    wrapper.style.marginTop = "";
    applyFloatedAttachmentWidth(wrapper, placement);
    return;
  }

  if (isDetailPdfPreviewWrapper(wrapper)) {
    clearFreeImagePlacement(wrapper);
    prepareFloatedDetailPdfAttachmentWrapper(wrapper);
    wrapper.style.marginLeft = x > 0 ? `${x}px` : "";
    wrapper.style.marginTop = "";
    applyFloatedAttachmentWidth(wrapper, placement);
    return;
  }

  const y = Math.max(0, Math.round(placement.y));

  wrapper.dataset.freePosition = "true";
  wrapper.setAttribute("data-free-x", String(x));
  wrapper.setAttribute("data-free-y", String(y));
  wrapper.style.left = `${x}px`;
  wrapper.style.top = `${y}px`;
  wrapper.style.marginLeft = "";
  wrapper.style.marginTop = "";

  applyFloatedAttachmentWidth(wrapper, placement);
  if (placement.w != null && Number.isFinite(placement.w)) {
    wrapper.setAttribute(
      "data-free-w",
      String(Math.max(1, Math.round(placement.w))),
    );
  }
}

export function clearFreeImagePlacement(wrapper: HTMLElement) {
  delete wrapper.dataset.freePosition;
  wrapper.removeAttribute("data-free-x");
  wrapper.removeAttribute("data-free-y");
  wrapper.removeAttribute("data-free-w");
  wrapper.style.removeProperty("left");
  wrapper.style.removeProperty("top");
  wrapper.style.removeProperty("position");
}

/**
 * Leave absolute left/top unset and use float + margins so text can flow
 * around moved detail images. Migrates legacy data-free-* offsets to margins.
 */
export function prepareFloatedDetailImageWrapper(wrapper: HTMLElement) {
  if (!wrapper.classList.contains("detail-image-wrapper")) return;

  const placement = readFreeImagePlacement(wrapper);
  clearFreeImagePlacement(wrapper);

  const inRow = wrapper.dataset.imageRow === "true";
  if (inRow) {
    wrapper.style.removeProperty("float");
    wrapper.style.display = "inline-block";
    wrapper.style.clear = "none";
    wrapper.style.verticalAlign = "top";
  } else {
    wrapper.style.float = "left";
    wrapper.style.removeProperty("display");
    wrapper.style.removeProperty("clear");
    wrapper.style.removeProperty("vertical-align");
    wrapper.style.removeProperty("margin-right");
  }
  if (!wrapper.style.marginBottom) {
    wrapper.style.marginBottom = "0.35rem";
  }

  const x = Math.max(0, Math.round(placement?.x ?? 0));
  wrapper.style.marginLeft = x > 0 ? `${x}px` : "";
  wrapper.style.marginTop = "";
}

/** Clears absolute free placement and floats PDF preview cards like detail images. */
export function prepareFloatedDetailPdfAttachmentWrapper(wrapper: HTMLElement) {
  if (!isDetailPdfPreviewWrapper(wrapper)) return;

  const placement = readFreeImagePlacement(wrapper);
  clearFreeImagePlacement(wrapper);

  wrapper.style.float = "left";
  wrapper.style.clear = "none";
  wrapper.style.removeProperty("position");
  wrapper.style.removeProperty("left");
  wrapper.style.removeProperty("top");
  wrapper.style.marginRight = "0.75rem";
  wrapper.style.marginBottom = "0.35rem";

  const x = Math.max(0, Math.round(placement?.x ?? 0));
  wrapper.style.marginLeft = x > 0 ? `${x}px` : "";
  wrapper.style.marginTop = "";
}

export function prepareFloatedDetailAttachmentWrapper(wrapper: HTMLElement) {
  if (wrapper.classList.contains("detail-image-wrapper")) {
    prepareFloatedDetailImageWrapper(wrapper);
    return;
  }
  if (isDetailPdfPreviewWrapper(wrapper)) {
    prepareFloatedDetailPdfAttachmentWrapper(wrapper);
  }
}

/** Reverts a free-positioned detail image to float layout (left/top stay unset). */
export function settleDetailImageInFlow(
  wrapper: HTMLElement,
  line: HTMLElement,
) {
  if (!wrapper.classList.contains("detail-image-wrapper")) return false;

  prepareFloatedDetailImageWrapper(wrapper);
  ensureContentBelowWrapper(wrapper);
  syncImageCanvasLineBounds(line);
  return true;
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

/** Body attachments use block-slot rows (images and PDF previews). */
export function canUseFreeImagePlacement(
  _editor: HTMLElement,
  _wrapper: HTMLElement,
) {
  return false;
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
  wrapper.contentEditable = "false";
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

export function applyFreeImageLinePosition(
  wrapper: HTMLElement,
  line: HTMLElement,
  x: number,
  y: number,
  width?: number,
) {
  prepareFreeImageWrapper(wrapper);

  const image =
    wrapper.querySelector<HTMLImageElement>("img.detail-image") ??
    wrapper.querySelector<HTMLImageElement>(
      "img.detail-file-attachment-preview-image",
    );
  const resolvedWidth =
    width ??
    parseFreeCoordinate(wrapper.getAttribute("data-free-w")) ??
    readStylePx(image?.style.width ?? "") ??
    undefined;

  writeFreeImagePlacement(wrapper, {
    x,
    y,
    w: resolvedWidth,
  });

  const lineEl = line;
  if (lineEl.isConnected) {
    syncImageCanvasLineBounds(lineEl);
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

  applyFreeImageLinePosition(wrapper, line, left, top);
}

/** Re-apply absolute placement from data-free-* (or legacy inline left/top). */
export function restoreFreeImagePlacement(wrapper: HTMLElement) {
  if (wrapper.dataset.dragging === "true" || wrapper.dataset.resizing === "true") {
    return false;
  }

  const placement = readFreeImagePlacement(wrapper);
  if (!placement && wrapper.dataset.freePosition !== "true") {
    return false;
  }

  const line = wrapper.closest(".detail-line");
  if (!(line instanceof HTMLElement)) return false;

  if (wrapper.classList.contains("detail-image-wrapper")) {
    return settleDetailImageInFlow(wrapper, line);
  }

  if (isDetailPdfPreviewWrapper(wrapper)) {
    prepareFloatedDetailPdfAttachmentWrapper(wrapper);
    ensureContentBelowWrapper(wrapper);
    syncImageCanvasLineBounds(line);
    return true;
  }

  prepareFreeImageWrapper(wrapper);
  writeFreeImagePlacement(wrapper, placement ?? { x: 0, y: 0 });
  syncImageCanvasLineBounds(line);
  return true;
}

export function restoreEditorFreeImagePlacements(editor: HTMLElement) {
  for (const line of getLineElements(editor)) {
    for (const wrapper of getLineCanvasWrappers(line)) {
      if (
        wrapper.dataset.freePosition === "true" ||
        wrapper.hasAttribute("data-free-x") ||
        wrapper.hasAttribute("data-free-y")
      ) {
        restoreFreeImagePlacement(wrapper);
      }
    }
    syncImageCanvasLineBounds(line);
  }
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