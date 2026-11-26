import { getLineElements, getLineIndex } from "./detail-lines";

/** Minimum vertical space between floated detail images and adjacent text. */
export const DETAIL_IMAGE_TEXT_CLEARANCE_PX = 14;

export function getNonemptyTextRectsFromNode(node: Node): DOMRect[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent ?? "").replace(/\u200B/g, "").trim();
    if (!text) return [];
  }

  const range = document.createRange();
  if (node.nodeType === Node.TEXT_NODE) {
    range.selectNodeContents(node);
  } else if (node instanceof HTMLElement) {
    range.selectNode(node);
  } else {
    return [];
  }

  return Array.from(range.getClientRects()).filter(
    (rect) => rect.width > 0 && rect.height > 0,
  );
}

/** Viewport Y for the wrapper's top edge (includes clearance above inline text). */
export function getMinAllowedWrapperTop(
  line: HTMLElement,
  wrapper: HTMLElement,
): number {
  const lineRect = line.getBoundingClientRect();
  let minTop = lineRect.top;
  let hasInlineContentAbove = false;

  for (const node of Array.from(line.childNodes)) {
    if (node === wrapper) break;

    const text =
      node.nodeType === Node.TEXT_NODE
        ? (node.textContent ?? "").replace(/\u200B/g, "").trim()
        : "";
    if (node.nodeType === Node.TEXT_NODE && !text) continue;

    hasInlineContentAbove = true;

    for (const rect of getNonemptyTextRectsFromNode(node)) {
      minTop = Math.max(minTop, rect.bottom);
    }
  }

  if (!hasInlineContentAbove) {
    const previousLine = line.previousElementSibling;
    if (previousLine instanceof HTMLElement) {
      minTop = Math.max(minTop, previousLine.getBoundingClientRect().bottom);
    }
  }

  return minTop + DETAIL_IMAGE_TEXT_CLEARANCE_PX;
}

/**
 * Viewport Y for the wrapper's top edge so text below the float keeps clearance.
 * `baseTop` is the wrapper top if marginTop were cleared.
 */
export function getMaxAllowedWrapperTop(
  line: HTMLElement,
  wrapper: HTMLElement,
  wrapperHeight: number,
  baseTop: number,
  wrapperWidth: number,
): number {
  const lineRect = line.getBoundingClientRect();
  let maxTop = lineRect.bottom - wrapperHeight;

  const children = Array.from(line.childNodes);
  const index = children.indexOf(wrapper);
  if (index === -1) return maxTop;

  const baseBottom = baseTop + wrapperHeight;
  const marginLeft = parseFloat(wrapper.style.marginLeft) || 0;
  const wrapperLeft =
    lineRect.left + line.clientLeft + marginLeft + (parseFloat(getComputedStyle(line).paddingLeft) || 0);

  for (const node of children.slice(index + 1)) {
    for (const rect of getNonemptyTextRectsFromNode(node)) {
      const besideFloat =
        rect.left >= wrapperLeft + wrapperWidth - 2 &&
        rect.top < baseBottom - DETAIL_IMAGE_TEXT_CLEARANCE_PX;
      if (besideFloat) continue;

      if (rect.top >= baseBottom - 1) {
        const candidate =
          rect.top - DETAIL_IMAGE_TEXT_CLEARANCE_PX - wrapperHeight;
        maxTop = Math.min(maxTop, candidate);
      }
    }
  }

  return Math.max(lineRect.top, maxTop);
}

export function getEditorTextBlockRects(editor: HTMLElement) {
  const rects: DOMRect[] = [];

  for (const line of getLineElements(editor)) {
    if (getLineIndex(editor, line) <= 0) continue;
    if (
      isLineTextEmpty(line) &&
      (line.querySelector(".detail-image-wrapper") ||
        line.querySelector(".detail-file-attachment-wrapper"))
    ) {
      continue;
    }

    for (const node of Array.from(line.childNodes)) {
      if (
        node instanceof HTMLElement &&
        (node.classList.contains("detail-image-wrapper") ||
          node.classList.contains("detail-file-attachment-wrapper"))
      ) {
        continue;
      }
      rects.push(...getNonemptyTextRectsFromNode(node));
    }
  }

  return rects;
}

function isLineTextEmpty(line: HTMLElement) {
  const clone = line.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(".detail-image-wrapper, .detail-file-attachment-wrapper")
    .forEach((node) => node.remove());
  return !(clone.textContent ?? "").replace(/\u00a0|\u200B/g, " ").trim();
}

export function clampDetailImageWrapperViewportTop(
  line: HTMLElement,
  wrapper: HTMLElement,
  proposedTop: number,
  wrapperHeight: number,
  wrapperWidth: number,
  baseTop: number,
): number {
  const minTop = getMinAllowedWrapperTop(line, wrapper);
  const maxTop = getMaxAllowedWrapperTop(
    line,
    wrapper,
    wrapperHeight,
    baseTop,
    wrapperWidth,
  );

  if (maxTop < minTop) {
    return minTop;
  }

  return Math.max(minTop, Math.min(maxTop, proposedTop));
}