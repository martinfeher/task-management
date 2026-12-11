import {
  applyInitialImageDisplaySize,
  ensureImageResizeHandles,
  normalizeDetailImageDisplaySize,
  waitForInitialImageDisplaySize,
} from "./detail-image-resize";
import {
  bindDetailImageControlButtons,
  ensureDetailImageControlsToolbar,
  ensurePdfPreviewControlsToolbar,
  isDetailImageControlPointerTarget,
  syncAllDetailImageControlLayouts,
  syncDetailImageControlLayout,
} from "./detail-image-control-layout";
import {
  choosePasteLineParts,
  DETAIL_CLIPBOARD_ROOT_ATTR,
  prepareDetailLinesClipboardLineHtml,
  htmlToPasteLineParts,
  normalizeTitlePasteText,
  plainTextToPasteLineParts,
  sanitizePastedHtmlForCodeLine,
  spanHasOnlySafeSyntaxColor,
  type PasteLinePart,
} from "./detail-paste";
import {
  isDefaultDetailLineHeight,
  normalizeDetailLineHeight,
} from "./detail-line-height";
import {
  logEditorEnterDebug,
  traceEditorEnterDebug,
} from "./detail-enter-debug";
import { runWithDetailLineFlip } from "./detail-line-flip";
import {
  applyPdfPreviewDisplaySize,
  ensurePdfPreviewResizeHandle,
  readPdfPreviewDisplayHeight,
} from "./detail-pdf-preview-resize";
import {
  prepareFloatedDetailAttachmentWrapper,
  prepareFloatedDetailImageWrapper,
  restoreEditorFreeImagePlacements,
  restoreFreeImagePlacement,
} from "./detail-image-canvas";
import { applyLineBodyPlaceholderOffset } from "./line-control-icons";
import {
  prepareEditorHtmlForPersistence,
  stripDetailTableLines,
  stripDetailTableLinesFromHtml,
} from "@/lib/strip-detail-table-lines";

export {
  prepareEditorHtmlForPersistence,
  stripDetailTableLines,
  stripDetailTableLinesFromHtml,
};

export const DETAIL_LINE_CLASS = "detail-line";
export const MAX_LIST_INDENT_LEVEL = 16;
export const MAX_TEXT_BLOCK_INDENT_LEVEL = 12;
export const TEXT_BLOCK_INDENT_STEP_REM = 1.5;

export type LineBlockType =
  | "text"
  | "h1"
  | "h2"
  | "h3"
  | "bullet"
  | "numbered"
  | "checklist"
  | "image"
  | "code";

function generateLineId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  return `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
}

function createLineElement(html = "<br>", type: LineBlockType = "text") {
  const line = document.createElement("div");
  line.className = DETAIL_LINE_CLASS;
  line.dataset.lineId = generateLineId();
  if (type !== "text") {
    line.dataset.lineType = type;
  }
  line.innerHTML = html;
  return line;
}

/** Set on rows inserted by Enter; cleared after `syncLineEmptyState`. */
const DETAIL_LINE_RECENT_ENTER_SPLIT_ATTR = "data-recent-enter-split";

function markLineFromRecentEnterSplit(line: HTMLElement) {
  line.dataset.recentEnterSplit = "true";
}

function isLineFromRecentEnterSplit(line: HTMLElement) {
  return line.dataset.recentEnterSplit === "true";
}

function editorHasRecentEnterSplitLines(editor: HTMLElement) {
  return getLineElements(editor).some(isLineFromRecentEnterSplit);
}

function clearRecentEnterSplitMarks(editor: HTMLElement) {
  for (const line of getLineElements(editor)) {
    delete line.dataset.recentEnterSplit;
  }
}

let pendingClearRecentEnterSplitEditor: HTMLElement | null = null;

function scheduleClearRecentEnterSplitMarks(editor: HTMLElement) {
  pendingClearRecentEnterSplitEditor = editor;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (pendingClearRecentEnterSplitEditor !== editor) return;
      clearRecentEnterSplitMarks(editor);
      pendingClearRecentEnterSplitEditor = null;
    });
  });
}

function isBlankLinePart(part: string) {
  const trimmed = part.trim();
  if (!trimmed) return true;

  return (
    /^<br\s*\/?>$/i.test(trimmed) ||
    /^<div>\s*<br\s*\/?>\s*<\/div>$/i.test(trimmed) ||
    /^<div>\s*<\/div>$/i.test(trimmed)
  );
}

function isEffectivelyEmptyLinePart(part: string) {
  if (isBlankLinePart(part)) return true;

  const probe = document.createElement("div");
  probe.innerHTML = part;
  return !(probe.textContent ?? "")
    .replace(/[\u200B\uFEFF]/g, "")
    .replace(/\u00a0/g, " ")
    .trim();
}

function stripTrailingLineBreakMarkup(html: string) {
  let result = html;
  let previous = "";

  while (result !== previous) {
    previous = result;
    result = result
      .replace(/(<br\s*\/?>\s*)+$/gi, "")
      .replace(/(<div>\s*<br\s*\/?>\s*<\/div>\s*)+$/gi, "")
      .trimEnd();
  }

  return result;
}

const LINE_BREAK_SENTINEL = "\u0000";

export function normalizeClipboardPlainText(plainText: string) {
  return plainText.replace(/\r\n?|\n/g, "\n");
}

export function splitClipboardPlainTextIntoLines(plainText: string) {
  const lines = normalizeClipboardPlainText(plainText).split("\n");

  // A single trailing newline is usually a paragraph terminator, not an extra
  // blank line. Without this, "hello\n" becomes two lines: "hello" and "".
  if (lines.length > 1 && lines.at(-1) === "") {
    lines.pop();
  }

  return lines;
}

export function clipboardPlainTextHasLineBreaks(plainText: string) {
  return /\r\n|\n|\r/.test(plainText);
}

const CLIPBOARD_LIST_MARKER_LINE = /^\s*[-*•⁃]\s/;

export function clipboardPlainTextHasListMarkers(plainText: string) {
  if (!plainText.trim()) return false;

  return normalizeClipboardPlainText(plainText)
    .split("\n")
    .some((line) => CLIPBOARD_LIST_MARKER_LINE.test(line));
}

/** Prefer plain text when list markers are present — HTML paste drops "-" prefixes. */
export function shouldPreferPlainTextPaste(plainText: string, html: string) {
  if (!clipboardPlainTextHasListMarkers(plainText)) return false;
  if (/<img[\s>]/i.test(html)) return false;

  return true;
}

function normalizeBlockBreaksInHtml(html: string) {
  return html
    .replace(/\r\n/g, "\n")
    // Clipboard HTML often pretty-prints tags on separate lines; those newlines
    // are not blank lines and must not become extra breaks on top of <p>/<br>.
    .replace(/>\s*\n+\s*</g, "><")
    .replace(/<p[^>]*>\s*<br\b[^>]*>\s*<\/p>/gi, LINE_BREAK_SENTINEL)
    .replace(/<div[^>]*>\s*<br\b[^>]*>\s*<\/div>/gi, LINE_BREAK_SENTINEL)
    .replace(/<br\b[^>]*>/gi, LINE_BREAK_SENTINEL)
    .replace(/<\/p>\s*/gi, LINE_BREAK_SENTINEL)
    .replace(/<p[^>]*>/gi, "")
    .replace(/<\/div>\s*<div[^>]*>/gi, LINE_BREAK_SENTINEL)
    .replace(/<\/div>/gi, LINE_BREAK_SENTINEL)
    .replace(/<div[^>]*>/gi, "")
    .replace(/<\/li>\s*<li\b[^>]*>/gi, LINE_BREAK_SENTINEL)
    .replace(/<\/li>/gi, LINE_BREAK_SENTINEL)
    .replace(/<li\b[^>]*>/gi, "")
    .replace(/<\/ul>\s*/gi, LINE_BREAK_SENTINEL)
    .replace(/<ul\b[^>]*>/gi, "")
    .replace(/<\/ol>\s*/gi, LINE_BREAK_SENTINEL)
    .replace(/<ol\b[^>]*>/gi, "")
    .replace(/\n/g, LINE_BREAK_SENTINEL);
}

function htmlToLineParts(html: string) {
  if (!html.trim()) return ["<br>"];

  const withoutTrailingBreaks = stripTrailingLineBreakMarkup(html);
  if (!withoutTrailingBreaks.trim()) return ["<br>"];

  const normalized = normalizeBlockBreaksInHtml(withoutTrailingBreaks);

  const parts = normalized.split(LINE_BREAK_SENTINEL).map((part) => part.trim());

  while (parts.length > 1 && isBlankLinePart(parts[parts.length - 1])) {
    parts.pop();
  }

  if (parts.length > 1 && parts.every(isEffectivelyEmptyLinePart)) {
    return ["<br>"];
  }

  return parts.length > 0 ? parts.map((part) => part || "<br>") : ["<br>"];
}

export function getLineElements(editor: HTMLElement) {
  return Array.from(
    editor.querySelectorAll(`:scope > .${DETAIL_LINE_CLASS}`),
  ) as HTMLElement[];
}

export function getLineById(editor: HTMLElement, lineId: string) {
  return (
    getLineElements(editor).find((line) => line.dataset.lineId === lineId) ??
    null
  );
}

function cleanupEmptyPastedListContainers(editor: HTMLElement) {
  for (const list of editor.querySelectorAll("ul, ol")) {
    if (!(list instanceof HTMLElement)) continue;
    if ((list.textContent ?? "").replace(/\u00a0|\u200B/g, " ").trim()) {
      continue;
    }
    list.remove();
  }
}

export function repairPastedEditorStructure(editor: HTMLElement) {
  absorbOrphanEditorNodes(editor);
  cleanupEmptyPastedListContainers(editor);
}

function absorbOrphanEditorNodes(editor: HTMLElement) {
  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const orphanNodes: Node[] = [];

  for (const child of [...editor.childNodes]) {
    if (
      child instanceof HTMLElement &&
      child.classList.contains(DETAIL_LINE_CLASS)
    ) {
      continue;
    }

    if (
      child.nodeType === Node.TEXT_NODE &&
      !(child.textContent ?? "").replace(/\u00a0|\u200B/g, " ").trim()
    ) {
      child.remove();
      continue;
    }

    orphanNodes.push(child);
  }

  if (orphanNodes.length === 0) {
    return false;
  }

  const wrapper = document.createElement("div");
  for (const node of orphanNodes) {
    wrapper.appendChild(node);
  }

  const parts = htmlToLineParts(wrapper.innerHTML);
  const lines = getLineElements(editor);
  let previousLine = lines[lines.length - 1] ?? lines[0];

  if (!previousLine) {
    previousLine = createLineElement("<br>", "text");
    editor.appendChild(previousLine);
  }

  for (const part of parts) {
    const newLine = createLineElement(part, "text");
    previousLine.after(newLine);
    previousLine = newLine;
  }

  splitBlockLinesOnBreaks(editor);
  return true;
}

export function ensureBlockLines(editor: HTMLElement) {
  const existingLines = getLineElements(editor);

  if (existingLines.length > 0) {
    existingLines.forEach((line) => {
      if (!line.dataset.lineId) {
        line.dataset.lineId = generateLineId();
      }
    });
    flattenNestedDetailLines(editor);
    normalizePdfAttachmentPreviews(editor);
    normalizeImageLines(editor);
    stripDetailTableLines(editor);
    return;
  }

  const parts = htmlToLineParts(editor.innerHTML);
  editor.innerHTML = "";
  parts.forEach((part) => {
    editor.appendChild(createLineElement(part));
  });
}

export function splitBlockLinesOnBreaks(editor: HTMLElement) {
  ensureBlockLines(editor);

  const lines = getLineElements(editor);
  let changed = false;

  for (const line of [...lines]) {
    if (
      line.querySelector(".detail-image-wrapper") ||
      line.querySelector(".detail-file-attachment-wrapper") ||
      line.querySelector(
        "a.detail-file-attachment img.detail-file-attachment-preview-image",
      ) ||
      isCodeLine(line)
    ) {
      continue;
    }

    if (isListBlockLine(line)) {
      if (isLineEmpty(line)) {
        line.innerHTML = "<br>";
        if (isChecklistLine(line)) {
          ensureChecklistTextWrapper(line);
        }
        changed = true;
      }
      // List items manage Enter/split explicitly; breaking on <br> here creates
      // extra blank rows between checklist/bullet/numbered items.
      continue;
    }

    const parts = htmlToLineParts(line.innerHTML);
    if (parts.length <= 1) continue;

    if (parts.every(isEffectivelyEmptyLinePart)) {
      line.innerHTML = "<br>";
      if (isChecklistLine(line)) {
        ensureChecklistTextWrapper(line);
      }
      changed = true;
      continue;
    }

    const lineType = (line.dataset.lineType as LineBlockType | undefined) ?? "text";
    line.innerHTML = parts[0];

    let previousLine = line;
    for (let index = 1; index < parts.length; index += 1) {
      const newLine = createLineElement(parts[index], "text");

      if (lineType !== "text" && lineType !== "h1") {
        applyBlockTypeToLine(newLine, lineType, getLineElements(editor));
      }

      previousLine.after(newLine);
      previousLine = newLine;
    }

    changed = true;
  }

  if (changed) {
    syncLineEmptyState(editor);
  }

  return changed;
}

function getDetailLineAncestor(
  editor: HTMLElement,
  start: Node | null,
): HTMLElement | null {
  let node: Node | null = start;

  while (node && node !== editor) {
    if (
      node instanceof HTMLElement &&
      node.classList.contains(DETAIL_LINE_CLASS)
    ) {
      return node;
    }
    node = node.parentNode;
  }

  return null;
}

export function getActiveLineElement(editor: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.rangeCount) {
    return null;
  }

  const range = selection.getRangeAt(0);
  const candidates = [
    selection.focusNode,
    selection.anchorNode,
    range.startContainer,
    range.endContainer,
  ];

  for (const candidate of candidates) {
    if (!candidate || !editor.contains(candidate)) {
      continue;
    }

    const line = getDetailLineAncestor(editor, candidate);
    if (line) {
      return line;
    }
  }

  return null;
}

export type DetailTextBlockType = "text" | "h1" | "h2" | "h3";

export function getActiveTextBlockType(
  editor: HTMLElement,
): DetailTextBlockType {
  const line = getActiveLineElement(editor);
  if (!line) return "text";

  if (isTitleLine(editor, line)) {
    return "h1";
  }

  const type = line.dataset.lineType;
  if (type === "h1" || type === "h2" || type === "h3") {
    return type;
  }

  return "text";
}

export function getLineElementAtPoint(editor: HTMLElement, clientY: number) {
  const lines = getLineElements(editor);

  for (const line of lines) {
    const rect = line.getBoundingClientRect();
    if (clientY >= rect.top && clientY <= rect.bottom) {
      return line;
    }
  }

  return null;
}

function mapFilteredDropIndex(
  filteredIndex: number,
  sourceIndex: number | null,
) {
  if (sourceIndex === null) return filteredIndex;

  return filteredIndex >= sourceIndex ? filteredIndex + 1 : filteredIndex;
}

export function getDropIndex(
  clientY: number,
  lines: HTMLElement[],
  draggingIndex: number | null = null,
  draggingEndIndex: number | null = null,
) {
  const blockStart = draggingIndex;
  const blockEnd = draggingEndIndex ?? draggingIndex;

  if (
    blockStart !== null &&
    blockEnd !== null &&
    blockEnd > blockStart
  ) {
    const blockLength = blockEnd - blockStart + 1;

    for (let index = 0; index < lines.length; index += 1) {
      if (index >= blockStart && index <= blockEnd) continue;

      const rect = lines[index].getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        return index > blockEnd ? index - blockLength + 1 : index;
      }
    }

    const filteredLines = lines.filter(
      (_, index) => index < blockStart || index > blockEnd,
    );

    for (let index = 0; index < filteredLines.length; index += 1) {
      const rect = filteredLines[index].getBoundingClientRect();
      const midpoint = rect.top + rect.height / 2;
      if (clientY < midpoint) {
        const originalIndex = lines.indexOf(filteredLines[index]);
        if (originalIndex === -1) continue;
        return originalIndex > blockEnd
          ? originalIndex - blockLength + 1
          : originalIndex;
      }
    }

    return lines.length;
  }

  if (draggingIndex !== null) {
    for (let index = 0; index < lines.length; index += 1) {
      if (index === draggingIndex) continue;

      const rect = lines[index].getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        return index > draggingIndex ? index + 1 : index;
      }
    }

    const filteredLines = lines.filter((_, index) => index !== draggingIndex);

    for (let index = 0; index < filteredLines.length; index += 1) {
      const rect = filteredLines[index].getBoundingClientRect();
      const midpoint = rect.top + rect.height / 2;
      if (clientY < midpoint) {
        return mapFilteredDropIndex(index, draggingIndex);
      }
    }

    return mapFilteredDropIndex(filteredLines.length, draggingIndex);
  }

  for (let index = 0; index < lines.length; index += 1) {
    const rect = lines[index].getBoundingClientRect();
    const midpoint = rect.top + rect.height / 2;
    if (clientY < midpoint) {
      return index;
    }
  }

  return lines.length;
}

export function reorderLine(
  editor: HTMLElement,
  sourceIndex: number,
  dropIndex: number,
) {
  const lines = getLineElements(editor);
  if (sourceIndex < 0 || sourceIndex >= lines.length) return false;

  let targetIndex = dropIndex;
  if (sourceIndex < dropIndex) {
    targetIndex -= 1;
  }

  if (targetIndex === sourceIndex) return false;

  const moved = lines[sourceIndex];
  moved.remove();

  const remaining = getLineElements(editor);

  if (targetIndex >= remaining.length) {
    editor.appendChild(moved);
  } else {
    remaining[targetIndex].before(moved);
  }

  return true;
}

export function reorderLineBlock(
  editor: HTMLElement,
  startIndex: number,
  endIndex: number,
  dropIndex: number,
) {
  if (startIndex < 1 || startIndex > endIndex) return false;

  const lines = getLineElements(editor);
  if (endIndex >= lines.length) return false;

  let targetIndex = dropIndex;
  const blockLength = endIndex - startIndex + 1;

  if (targetIndex > startIndex) {
    targetIndex -= blockLength;
  }

  if (targetIndex === startIndex) return false;
  if (targetIndex < 1) targetIndex = 1;

  const fragment = document.createDocumentFragment();
  for (let index = startIndex; index <= endIndex; index += 1) {
    fragment.appendChild(lines[index]);
  }

  const remaining = getLineElements(editor);
  if (targetIndex >= remaining.length) {
    editor.appendChild(fragment);
  } else {
    remaining[targetIndex].before(fragment);
  }

  return true;
}

export function getLineIndex(editor: HTMLElement, line: HTMLElement) {
  return getLineElements(editor).indexOf(line);
}

export function isTitleLine(
  editor: HTMLElement,
  line: HTMLElement | null | undefined,
) {
  if (!line || !editor.contains(line)) return false;
  return getLineIndex(editor, line) === 0;
}

function getNumberForLine(lines: HTMLElement[], lineIndex: number) {
  if (
    lineIndex > 0 &&
    lines[lineIndex - 1].dataset.lineType === "numbered"
  ) {
    const previous = Number(lines[lineIndex - 1].dataset.listNumber ?? "1");
    return Number.isFinite(previous) ? previous + 1 : 1;
  }

  return 1;
}

function clearLineBlockType(line: HTMLElement) {
  unwrapChecklistTextWrapper(line);
  delete line.dataset.lineType;
  delete line.dataset.listNumber;
  delete line.dataset.listIndent;
  delete line.dataset.checked;
}

export function isListBlockLine(line: HTMLElement | null | undefined) {
  if (!line) return false;

  const type = line.dataset.lineType;
  return type === "bullet" || type === "numbered" || type === "checklist";
}

export function getListIndentLevel(line: HTMLElement) {
  const parsed = Number.parseInt(line.dataset.listIndent ?? "0", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }

  return Math.min(MAX_LIST_INDENT_LEVEL, parsed);
}

export function setListIndentLevel(line: HTMLElement, level: number) {
  const clamped = Math.max(0, Math.min(MAX_LIST_INDENT_LEVEL, level));

  if (clamped === 0) {
    delete line.dataset.listIndent;
    return;
  }

  line.dataset.listIndent = String(clamped);
}

export function copyListIndent(fromLine: HTMLElement, toLine: HTMLElement) {
  setListIndentLevel(toLine, getListIndentLevel(fromLine));
}

/** Keep bullet/number markers aligned when inline font sizes differ on the line. */
export function syncListLineMarkerMetrics(line: HTMLElement) {
  if (!isListBlockLine(line)) return;

  if (line.dataset.lineType === "bullet") {
    line.style.removeProperty("--detail-list-marker-font-size");
    return;
  }

  let maxFontSizePx = Number.parseFloat(getComputedStyle(line).fontSize);
  if (!Number.isFinite(maxFontSizePx)) {
    maxFontSizePx = 0;
  }

  const walker = document.createTreeWalker(line, NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const element = walker.currentNode;
    if (!(element instanceof HTMLElement)) continue;
    if (element.classList.contains("detail-image-wrapper")) continue;
    if (element.hasAttribute("data-text-color-preview")) continue;

    const size = Number.parseFloat(getComputedStyle(element).fontSize);
    if (Number.isFinite(size) && size > maxFontSizePx) {
      maxFontSizePx = size;
    }
  }

  const lineDefault = Number.parseFloat(getComputedStyle(line).fontSize);
  const usesCustomMarkerSize =
    Number.isFinite(lineDefault) && maxFontSizePx > lineDefault + 0.5;

  if (usesCustomMarkerSize) {
    line.style.setProperty(
      "--detail-list-marker-font-size",
      `${maxFontSizePx}px`,
    );
  } else {
    line.style.removeProperty("--detail-list-marker-font-size");
  }
}

export function syncListLineMarkerMetricsForRange(
  editor: HTMLElement,
  range: Range,
) {
  for (const line of getSelectedBlockLinesInRange(editor, range)) {
    syncListLineMarkerMetrics(line);
  }
}

function canIncreaseListIndent(editor: HTMLElement, line: HTMLElement) {
  if (!isListBlockLine(line) || isTitleLine(editor, line)) {
    return false;
  }

  const currentLevel = getListIndentLevel(line);
  if (currentLevel >= MAX_LIST_INDENT_LEVEL) {
    return false;
  }

  const lines = getLineElements(editor);
  const index = lines.indexOf(line);
  if (index <= 0) {
    return false;
  }

  const previousLine = lines[index - 1];
  if (isTitleLine(editor, previousLine)) {
    return false;
  }

  const previousLevel = isListBlockLine(previousLine)
    ? getListIndentLevel(previousLine)
    : 0;

  return currentLevel < previousLevel + 1;
}

export function indentListLines(
  editor: HTMLElement,
  lines: HTMLElement[],
  delta: number,
) {
  if (lines.length === 0 || delta === 0) {
    return false;
  }

  const ordered = [...lines].sort(
    (left, right) => getLineIndex(editor, left) - getLineIndex(editor, right),
  );

  let changed = false;

  if (delta > 0) {
    for (const line of ordered) {
      if (!isListBlockLine(line)) continue;

      if (canIncreaseListIndent(editor, line)) {
        setListIndentLevel(line, getListIndentLevel(line) + 1);
        changed = true;
      }
    }
    return changed;
  }

  for (const line of [...ordered].reverse()) {
    if (!isListBlockLine(line)) continue;

    const currentLevel = getListIndentLevel(line);
    if (currentLevel > 0) {
      setListIndentLevel(line, currentLevel - 1);
      changed = true;
    }
  }

  return changed;
}

function parseBlockIndentDataset(value: string | undefined) {
  const parsed = Number.parseInt(value ?? "0", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }
  return Math.min(MAX_TEXT_BLOCK_INDENT_LEVEL, parsed);
}

export function getTextBlockIndentStart(line: HTMLElement) {
  return parseBlockIndentDataset(line.dataset.textIndent);
}

export function getTextBlockIndentEnd(line: HTMLElement) {
  return parseBlockIndentDataset(line.dataset.textIndentEnd);
}

function syncTextBlockIndentStyle(line: HTMLElement) {
  const start = getTextBlockIndentStart(line);
  const end = getTextBlockIndentEnd(line);

  if (start > 0) {
    line.style.paddingInlineStart = `${start * TEXT_BLOCK_INDENT_STEP_REM}rem`;
  } else {
    line.style.removeProperty("padding-inline-start");
  }

  if (end > 0) {
    line.style.paddingInlineEnd = `${end * TEXT_BLOCK_INDENT_STEP_REM}rem`;
  } else {
    line.style.removeProperty("padding-inline-end");
  }
}

export function setTextBlockIndentStart(line: HTMLElement, level: number) {
  const clamped = Math.max(0, Math.min(MAX_TEXT_BLOCK_INDENT_LEVEL, level));
  if (clamped === 0) {
    delete line.dataset.textIndent;
  } else {
    line.dataset.textIndent = String(clamped);
  }
  syncTextBlockIndentStyle(line);
}

export function setTextBlockIndentEnd(line: HTMLElement, level: number) {
  const clamped = Math.max(0, Math.min(MAX_TEXT_BLOCK_INDENT_LEVEL, level));
  if (clamped === 0) {
    delete line.dataset.textIndentEnd;
  } else {
    line.dataset.textIndentEnd = String(clamped);
  }
  syncTextBlockIndentStyle(line);
}

export function clearTextBlockIndent(line: HTMLElement) {
  delete line.dataset.textIndent;
  delete line.dataset.textIndentEnd;
  line.style.removeProperty("padding-inline-start");
  line.style.removeProperty("padding-inline-end");
}

export function copyTextBlockIndent(fromLine: HTMLElement, toLine: HTMLElement) {
  setTextBlockIndentStart(toLine, getTextBlockIndentStart(fromLine));
  setTextBlockIndentEnd(toLine, getTextBlockIndentEnd(fromLine));
}

export function isBlockIndentableLine(
  editor: HTMLElement,
  line: HTMLElement,
): boolean {
  if (isTitleLine(editor, line) || isCodeLine(line) || isListBlockLine(line)) {
    return false;
  }
  return getLineIndex(editor, line) > 0;
}

export function canAdjustTextBlockIndent(
  line: HTMLElement,
  side: "start" | "end",
  delta: number,
) {
  const current =
    side === "start"
      ? getTextBlockIndentStart(line)
      : getTextBlockIndentEnd(line);
  const next = current + delta;
  return next >= 0 && next <= MAX_TEXT_BLOCK_INDENT_LEVEL;
}

export function getSelectedBlockIndentableLines(
  editor: HTMLElement,
  range?: Range | null,
) {
  const selection = window.getSelection();
  const activeRange =
    range ?? (selection?.rangeCount ? selection.getRangeAt(0) : null);
  if (!activeRange) {
    return [];
  }

  return getSelectedBlockLinesInRange(editor, activeRange).filter((line) =>
    isBlockIndentableLine(editor, line),
  );
}

export function indentTextBlockLines(
  editor: HTMLElement,
  lines: HTMLElement[],
  side: "start" | "end",
  delta: number,
) {
  if (lines.length === 0 || delta === 0) {
    return false;
  }

  const ordered = [...lines].sort(
    (left, right) => getLineIndex(editor, left) - getLineIndex(editor, right),
  );

  let changed = false;
  const setter =
    side === "start" ? setTextBlockIndentStart : setTextBlockIndentEnd;
  const getter =
    side === "start" ? getTextBlockIndentStart : getTextBlockIndentEnd;

  if (delta > 0) {
    for (const line of ordered) {
      if (!isBlockIndentableLine(editor, line)) continue;
      const current = getter(line);
      if (!canAdjustTextBlockIndent(line, side, delta)) continue;
      setter(line, current + delta);
      changed = true;
    }
    return changed;
  }

  for (const line of [...ordered].reverse()) {
    if (!isBlockIndentableLine(editor, line)) continue;
    const current = getter(line);
    if (current <= 0) continue;
    setter(line, current + delta);
    changed = true;
  }

  return changed;
}

export function getSelectedListBlockLines(
  editor: HTMLElement,
  range?: Range | null,
) {
  const selection = window.getSelection();
  const activeRange =
    range ?? (selection?.rangeCount ? selection.getRangeAt(0) : null);

  if (!activeRange) {
    return [];
  }

  return getSelectedBlockLinesInRange(editor, activeRange).filter((line) =>
    isListBlockLine(line),
  );
}

export function clearListBlockTypesFromLines(lines: HTMLElement[]) {
  let changed = false;

  for (const line of lines) {
    const type = line.dataset.lineType;
    if (type === "bullet" || type === "numbered" || type === "checklist") {
      clearLineBlockType(line);
      changed = true;
    }
  }

  return changed;
}

export function renumberNumberedLines(editor: HTMLElement) {
  const lines = getLineElements(editor);
  // One counter per list indent level, so `1.` / nested bullets / `2.`
  // continues at 2 instead of restarting after the nested lines.
  const counters: number[] = [];

  for (const line of lines) {
    const type = line.dataset.lineType;
    if (type !== "numbered" && type !== "bullet" && type !== "checklist") {
      counters.length = 0;
      continue;
    }

    const level = getListIndentLevel(line);
    if (type === "numbered") {
      counters.length = Math.min(counters.length, level + 1);
      while (counters.length <= level) counters.push(0);
      counters[level] += 1;
      line.dataset.listNumber = String(counters[level]);
    } else {
      counters.length = Math.min(counters.length, level);
    }
  }
}

function applyBlockTypeToLine(
  line: HTMLElement,
  type: LineBlockType,
  lines: HTMLElement[],
  numberedStart?: number,
) {
  if (type === "text") {
    clearLineBlockType(line);
    return;
  }

  if (isListBlockType(type) || type === "code") {
    clearTextBlockIndent(line);
  }

  line.dataset.lineType = type;

  if (type === "numbered") {
    const lineIndex = lines.indexOf(line);
    line.dataset.listNumber = String(
      numberedStart ?? getNumberForLine(lines, lineIndex),
    );
    delete line.dataset.checked;
    return;
  }

  delete line.dataset.listNumber;

  if (type === "checklist") {
    line.dataset.checked = line.dataset.checked ?? "false";
    ensureChecklistTextWrapper(line);
    return;
  }

  delete line.dataset.checked;
}

const CODE_LINE_DISALLOWED_SELECTOR =
  "b, strong, i, em, u, mark, s, strike, a, div, p, img, script, style, font";

function codeLineHasDisallowedMarkup(line: HTMLElement) {
  if (line.querySelector(CODE_LINE_DISALLOWED_SELECTOR)) {
    return true;
  }

  for (const node of line.querySelectorAll("span")) {
    if (
      node instanceof HTMLElement &&
      !spanHasOnlySafeSyntaxColor(node)
    ) {
      return true;
    }
  }

  return false;
}

function codeLineNeedsNormalization(line: HTMLElement) {
  return codeLineHasDisallowedMarkup(line);
}

export function isCodeLine(line: HTMLElement | null) {
  return line?.dataset.lineType === "code";
}

export function isChecklistLine(line: HTMLElement | null) {
  return line?.dataset.lineType === "checklist";
}

const CHECKLIST_TEXT_CLASS = "detail-checklist-text";

const CHECKLIST_NOISE_INLINE_TEXT_COLORS = new Set([
  "#555555",
  "#b4b4b4",
  "#79799d",
  "#575757",
]);

function normalizeInlineColorKey(color: string) {
  return color.trim().toLowerCase().replace(/\s/g, "");
}

function inlineTextColorToHex(color: string): string | null {
  const trimmed = color.trim();
  if (trimmed.startsWith("#")) {
    return normalizeInlineColorKey(trimmed);
  }

  const match = trimmed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return null;

  const [r, g, b] = match.slice(1, 4).map((value) => Number(value));
  return `#${[r, g, b]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

function isChecklistNoiseInlineTextColor(color: string) {
  const hex = inlineTextColorToHex(color);
  return hex ? CHECKLIST_NOISE_INLINE_TEXT_COLORS.has(hex) : false;
}

function stripChecklistTextColorNoise(wrapper: HTMLElement) {
  wrapper.querySelectorAll("[style]").forEach((node) => {
    if (!(node instanceof HTMLElement)) return;

    const inlineColor = node.style.getPropertyValue("color");
    if (!inlineColor || !isChecklistNoiseInlineTextColor(inlineColor)) return;

    node.style.removeProperty("color");
    if (!node.style.cssText.trim()) {
      node.removeAttribute("style");
    }
  });
}

function ensureChecklistTextWrapper(line: HTMLElement) {
  if (!isChecklistLine(line)) return;

  const existing = line.querySelector(`:scope > .${CHECKLIST_TEXT_CLASS}`);
  if (existing instanceof HTMLElement) return;

  const wrapper = document.createElement("span");
  wrapper.className = CHECKLIST_TEXT_CLASS;

  while (line.firstChild) {
    wrapper.appendChild(line.firstChild);
  }

  if (!wrapper.childNodes.length) {
    wrapper.innerHTML = "<br>";
  }

  line.appendChild(wrapper);
}

function unwrapChecklistTextWrapper(line: HTMLElement) {
  const wrapper = line.querySelector(`:scope > .${CHECKLIST_TEXT_CLASS}`);
  if (!(wrapper instanceof HTMLElement)) return;

  while (wrapper.firstChild) {
    line.insertBefore(wrapper.firstChild, wrapper);
  }

  wrapper.remove();
}

function normalizeChecklistLine(line: HTMLElement) {
  if (!isChecklistLine(line)) return false;

  ensureChecklistTextWrapper(line);
  const wrapper = line.querySelector(`:scope > .${CHECKLIST_TEXT_CLASS}`);
  if (wrapper instanceof HTMLElement) {
    stripChecklistTextColorNoise(wrapper);
  }
  return true;
}

function normalizeChecklistLines(editor: HTMLElement) {
  getLineElements(editor).forEach((line) => {
    normalizeChecklistLine(line);
  });
}

export function toggleChecklistLine(line: HTMLElement) {
  if (!isChecklistLine(line)) return false;

  line.dataset.checked = line.dataset.checked === "true" ? "false" : "true";
  return true;
}

const CHECKLIST_TOGGLE_WIDTH_PX = 24;

export function isChecklistToggleClick(line: HTMLElement, clientX: number) {
  if (!isChecklistLine(line)) return false;

  const rect = line.getBoundingClientRect();
  return clientX - rect.left <= CHECKLIST_TOGGLE_WIDTH_PX;
}

function isChecklistTextPointerTarget(
  line: HTMLElement,
  target: EventTarget | null,
) {
  if (!target || !(target instanceof Node)) return false;

  const wrapper = line.querySelector(`:scope > .${CHECKLIST_TEXT_CLASS}`);
  if (!(wrapper instanceof HTMLElement) || !wrapper.contains(target)) {
    return false;
  }

  if (target instanceof HTMLElement && target.closest("a")) {
    return false;
  }

  return true;
}

export function shouldToggleChecklistLine(
  line: HTMLElement,
  clientX: number,
  target: EventTarget | null,
) {
  if (!isChecklistLine(line)) return false;

  return (
    isChecklistToggleClick(line, clientX) ||
    isChecklistTextPointerTarget(line, target)
  );
}

function unwrapElementPreservingChildren(element: HTMLElement) {
  const parent = element.parentNode;
  if (!parent) return;

  while (element.firstChild) {
    parent.insertBefore(element.firstChild, element);
  }
  parent.removeChild(element);
}

export function normalizeCodeLine(line: HTMLElement) {
  if (line.dataset.lineType !== "code") return false;
  if (!codeLineNeedsNormalization(line)) return false;

  line
    .querySelectorAll(CODE_LINE_DISALLOWED_SELECTOR)
    .forEach((node) => {
      if (node instanceof HTMLElement) {
        unwrapElementPreservingChildren(node);
      } else {
        node.remove();
      }
    });

  for (const node of [...line.querySelectorAll("span")]) {
    if (node instanceof HTMLElement && !spanHasOnlySafeSyntaxColor(node)) {
      unwrapElementPreservingChildren(node);
    }
  }

  const sanitized = sanitizePastedHtmlForCodeLine(line.innerHTML).trim() || "<br>";
  line.innerHTML = sanitized;

  return true;
}

function normalizeCodeLines(editor: HTMLElement) {
  getLineElements(editor).forEach((line) => {
    normalizeCodeLine(line);
  });
}

/** Normalize block structure and code lines before persisting editor HTML to the server. */
export function prepareDetailEditorHtmlForPersistence(root: HTMLElement) {
  ensureBlockLines(root);
  normalizeCodeLines(root);
  prepareEditorHtmlForPersistence(root);
}

function getLineElementForNode(
  editor: HTMLElement,
  node: Node,
): HTMLElement | null {
  let current: Node | null = node;

  while (current && current !== editor) {
    if (
      current instanceof HTMLElement &&
      current.classList.contains(DETAIL_LINE_CLASS)
    ) {
      return current;
    }
    current = current.parentNode;
  }

  return null;
}

function lineMatchesListSelection(line: HTMLElement, editor: HTMLElement) {
  if (isTitleLine(editor, line)) return false;
  if (isCodeLine(line)) return false;
  if (line.querySelector(".detail-image-wrapper")) return false;
  return true;
}

function getLineElementForRangeBoundary(
  editor: HTMLElement,
  range: Range,
  boundary: "start" | "end",
) {
  const container =
    boundary === "start" ? range.startContainer : range.endContainer;
  const offset = boundary === "start" ? range.startOffset : range.endOffset;

  if (container === editor) {
    const childCount = editor.childNodes.length;
    if (childCount === 0) return null;

    const childIndex =
      boundary === "start"
        ? Math.min(offset, childCount - 1)
        : Math.max(0, Math.min(offset - 1, childCount - 1));
    const child = editor.childNodes[childIndex];

    if (child instanceof HTMLElement) {
      if (child.classList.contains(DETAIL_LINE_CLASS)) {
        return child;
      }

      return getLineElementForNode(editor, child);
    }

    return null;
  }

  return getLineElementForNode(editor, container);
}

function getFullLinesInRange(editor: HTMLElement, range: Range) {
  ensureBlockLines(editor);

  if (range.collapsed) {
    const activeLine = getActiveLineElement(editor);
    if (!activeLine || !lineMatchesListSelection(activeLine, editor)) {
      return [];
    }

    return [activeLine];
  }

  const intersectingLines = getLineElements(editor).filter((line) => {
    if (!lineMatchesListSelection(line, editor)) return false;

    try {
      return range.intersectsNode(line);
    } catch {
      return false;
    }
  });

  if (intersectingLines.length > 0) {
    return intersectingLines;
  }

  const startLine = getLineElementForRangeBoundary(editor, range, "start");
  const endLine = getLineElementForRangeBoundary(editor, range, "end");
  if (!startLine || !endLine) {
    return [];
  }

  const lines = getLineElements(editor);
  const startIndex = lines.indexOf(startLine);
  const endIndex = lines.indexOf(endLine);
  if (startIndex === -1 || endIndex === -1) {
    return [];
  }

  const from = Math.min(startIndex, endIndex);
  const to = Math.max(startIndex, endIndex);

  return lines.slice(from, to + 1).filter((line) => lineMatchesListSelection(line, editor));
}

export function getSelectedBlockLinesInRange(editor: HTMLElement, range: Range) {
  return getFullLinesInRange(editor, range);
}

function isListBlockType(type: LineBlockType) {
  return type === "bullet" || type === "numbered" || type === "checklist";
}

export function isHeadingBlockType(type: LineBlockType) {
  return type === "h1" || type === "h2" || type === "h3";
}

export function getBlockLinesContentsRange(editor: HTMLElement, range: Range) {
  const lines = getFullLinesInRange(editor, range);
  if (lines.length === 0) return null;

  const startRange = document.createRange();
  startRange.selectNodeContents(lines[0]);
  const endRange = document.createRange();
  endRange.selectNodeContents(lines[lines.length - 1]);

  const merged = document.createRange();
  merged.setStart(startRange.startContainer, startRange.startOffset);
  merged.setEnd(endRange.endContainer, endRange.endOffset);
  return merged;
}

function rangeToInnerHtml(range: Range) {
  const fragment = range.cloneContents();
  const wrapper = document.createElement("div");
  wrapper.appendChild(fragment);
  const html = wrapper.innerHTML.trim();
  return html || "<br>";
}

function isWholeLineSelected(line: HTMLElement, range: Range) {
  const lineRange = document.createRange();
  lineRange.selectNodeContents(line);

  return (
    range.compareBoundaryPoints(Range.START_TO_START, lineRange) <= 0 &&
    range.compareBoundaryPoints(Range.END_TO_END, lineRange) >= 0
  );
}

/** True when the range covers every non-title line it intersects (per line, not only one word). */
export function isTextLinesRangeFullySelected(
  editor: HTMLElement,
  range: Range,
) {
  if (range.collapsed) return false;

  const lines = getFullLinesInRange(editor, range).filter(
    (line) =>
      !line.querySelector(".detail-image-wrapper") &&
      !isCodeLine(line) &&
      !isTitleLine(editor, line),
  );

  if (lines.length === 0) return false;

  return lines.every((line) => isWholeLineSelected(line, range));
}

export function getLineSelectionRange(line: HTMLElement, range: Range) {
  const lineRange = document.createRange();
  lineRange.selectNodeContents(line);

  const selectedRange = document.createRange();
  selectedRange.setStart(
    range.compareBoundaryPoints(Range.START_TO_START, lineRange) <= 0
      ? lineRange.startContainer
      : range.startContainer,
    range.compareBoundaryPoints(Range.START_TO_START, lineRange) <= 0
      ? lineRange.startOffset
      : range.startOffset,
  );
  selectedRange.setEnd(
    range.compareBoundaryPoints(Range.END_TO_END, lineRange) >= 0
      ? lineRange.endContainer
      : range.endContainer,
    range.compareBoundaryPoints(Range.END_TO_END, lineRange) >= 0
      ? lineRange.endOffset
      : range.endOffset,
  );

  return selectedRange;
}

function lineSelectionRange(line: HTMLElement, range: Range) {
  return getLineSelectionRange(line, range);
}

function isEmptySplitHtml(html: string) {
  return isLineEmpty(createLineElement(html));
}

function createLineFromSplit(
  html: string,
  sourceLine: HTMLElement,
  preserveBlockType: boolean,
) {
  const sourceType =
    (sourceLine.dataset.lineType as LineBlockType | undefined) ?? "text";
  const type = preserveBlockType && sourceType !== "text" ? sourceType : "text";
  const line = createLineElement(html, type);

  if (preserveBlockType && sourceType === "checklist") {
    line.dataset.checked = sourceLine.dataset.checked ?? "false";
  }

  if (preserveBlockType && sourceType === "numbered") {
    const editor = sourceLine.parentElement;
    const lines = editor ? getLineElements(editor) : [];
    line.dataset.listNumber = String(
      getNumberForLine(lines, Math.max(0, lines.indexOf(sourceLine))),
    );
  }

  if (preserveBlockType && isListBlockLine(sourceLine)) {
    copyListIndent(sourceLine, line);
  } else if (preserveBlockType && !isCodeLine(sourceLine)) {
    copyTextBlockIndent(sourceLine, line);
  }

  return line;
}

function splitLineForBlockTypeRange(
  line: HTMLElement,
  range: Range,
): HTMLElement[] {
  if (isWholeLineSelected(line, range)) {
    return [line];
  }

  const lineRange = document.createRange();
  lineRange.selectNodeContents(line);

  const beforeRange = document.createRange();
  beforeRange.setStart(lineRange.startContainer, lineRange.startOffset);
  beforeRange.setEnd(range.startContainer, range.startOffset);

  const selectedRange = lineSelectionRange(line, range);

  const afterRange = document.createRange();
  afterRange.setStart(range.endContainer, range.endOffset);
  afterRange.setEnd(lineRange.endContainer, lineRange.endOffset);

  const beforeHtml = rangeToInnerHtml(beforeRange);
  const selectedHtml = rangeToInnerHtml(selectedRange);
  const afterHtml = rangeToInnerHtml(afterRange);

  const beforeLine = isEmptySplitHtml(beforeHtml)
    ? null
    : createLineFromSplit(beforeHtml, line, true);
  const selectedLine = createLineElement(selectedHtml);
  const afterLine = isEmptySplitHtml(afterHtml)
    ? null
    : createLineFromSplit(afterHtml, line, true);

  const replacementLines: HTMLElement[] = [];
  if (beforeLine) {
    replacementLines.push(beforeLine);
  }
  replacementLines.push(selectedLine);
  if (afterLine) {
    replacementLines.push(afterLine);
  }

  line.replaceWith(...replacementLines);

  return [selectedLine];
}

function getTargetLinesForBlockType(editor: HTMLElement, range: Range) {
  ensureBlockLines(editor);

  if (range.collapsed) {
    const activeLine = getActiveLineElement(editor);
    return activeLine ? [activeLine] : [];
  }

  const intersectingLines = getLineElements(editor).filter((line) =>
    range.intersectsNode(line),
  );
  const targetLines: HTMLElement[] = [];

  for (let index = intersectingLines.length - 1; index >= 0; index -= 1) {
    const line = intersectingLines[index];

    if (line.querySelector(".detail-image-wrapper") || isCodeLine(line)) {
      continue;
    }

    if (isTitleLine(editor, line)) {
      continue;
    }

    targetLines.unshift(...splitLineForBlockTypeRange(line, range));
  }

  return targetLines;
}

export function getLinesInSelection(editor: HTMLElement) {
  ensureBlockLines(editor);

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return [];

  const activeLine = getActiveLineElement(editor);
  if (!activeLine) return [];

  if (selection.isCollapsed) {
    return [activeLine];
  }

  return getTargetLinesForBlockType(editor, selection.getRangeAt(0));
}

export function applyBlockTypeToSelection(
  editor: HTMLElement,
  type: LineBlockType,
  selectionRange?: Range | null,
  explicitLines?: HTMLElement[],
) {
  // Heading / list changes apply instantly; lines below glide into place (FLIP).
  runWithDetailLineFlip(editor, () =>
    applyBlockTypeToSelectionImmediate(
      editor,
      type,
      selectionRange,
      explicitLines,
    ),
  );
}

function applyBlockTypeToSelectionImmediate(
  editor: HTMLElement,
  type: LineBlockType,
  selectionRange?: Range | null,
  explicitLines?: HTMLElement[],
) {
  ensureBlockLines(editor);

  let selectedLines: HTMLElement[];
  const useFullLines = isListBlockType(type);

  if (explicitLines && explicitLines.length > 0) {
    selectedLines = explicitLines.filter((line) =>
      editor.contains(line) && lineMatchesListSelection(line, editor),
    );
  } else if (
    selectionRange &&
    editor.contains(selectionRange.commonAncestorContainer)
  ) {
    selectedLines = useFullLines
      ? getFullLinesInRange(editor, selectionRange)
      : getTargetLinesForBlockType(editor, selectionRange);
  } else {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      selectedLines = [];
    } else if (useFullLines) {
      selectedLines = getFullLinesInRange(editor, selection.getRangeAt(0));
    } else {
      selectedLines = getLinesInSelection(editor);
    }
  }

  if (selectedLines.length === 0) return;

  const allAlreadyType = selectedLines.every(
    (line) => line.dataset.lineType === type,
  );

  if (allAlreadyType) {
    selectedLines.forEach((line) => {
      clearLineBlockType(line);
    });
    return;
  }

  const allLines = getLineElements(editor);
  let nextNumber =
    type === "numbered"
      ? getNumberForLine(allLines, allLines.indexOf(selectedLines[0]))
      : 1;

  selectedLines.forEach((line) => {
    if (line.querySelector(".detail-image-wrapper")) return;

    if (type === "numbered") {
      applyBlockTypeToLine(line, type, allLines, nextNumber);
      nextNumber += 1;
      return;
    }

    applyBlockTypeToLine(line, type, allLines);
    if (type === "code") {
      normalizeCodeLine(line);
    }
  });
}

export function insertLineBelowLine(editor: HTMLElement, line: HTMLElement) {
  insertTypedLineBelowLine(editor, line, "text");
}

/** Inserts an empty body row below `line` and returns it (no caret focus). */
export function insertEmptyBodyLineBelow(
  editor: HTMLElement,
  line: HTMLElement,
): HTMLElement {
  ensureBlockLines(editor);
  const newLine = createLineElement("<br>", "text");
  insertLineAfterLine(line, newLine);
  return newLine;
}

export function insertLineBeforeBodyPlaceholder(
  editor: HTMLElement,
  placeholderLine: HTMLElement,
) {
  ensureBlockLines(editor);

  const lineType =
    (placeholderLine.dataset.lineType as LineBlockType | undefined) ?? "text";
  const newLine = createLineElement(
    "<br>",
    lineType === "h1" ? "text" : lineType,
  );

  if (lineType === "numbered") {
    newLine.dataset.listNumber = String(
      getNextListNumber(editor, placeholderLine),
    );
  }

  if (lineType === "checklist") {
    newLine.dataset.checked = "false";
    ensureChecklistTextWrapper(newLine);
  }

  markLineFromRecentEnterSplit(newLine);
  placeholderLine.before(newLine);
  focusDetailLine(editor, newLine);
}

export function handleClickBelowLastLine(
  editor: HTMLElement,
  clientY: number,
): "inserted" | "focused" | null {
  ensureBlockLines(editor);

  const lines = getLineElements(editor);
  const lastLine = lines[lines.length - 1];
  if (!lastLine) return null;

  const lastRect = lastLine.getBoundingClientRect();
  const editorRect = editor.getBoundingClientRect();

  if (clientY <= lastRect.bottom || clientY > editorRect.bottom) {
    return null;
  }

  if (
    isDetailLineEmpty(lastLine) &&
    !lastLine.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)
  ) {
    editor.focus();
    placeCaretInLine(lastLine);
    return "focused";
  }

  if (isBodyLineWithContent(lastLine)) {
    editor.focus();
    const newLine = insertEmptyBodyLineBelow(editor, lastLine);
    markLineFromRecentEnterSplit(newLine);
    focusDetailLine(editor, newLine);
    return "inserted";
  }

  return null;
}

function getNextListNumber(editor: HTMLElement, afterLine: HTMLElement) {
  const lines = getLineElements(editor);
  const afterIndex = lines.indexOf(afterLine);

  if (afterIndex >= 0 && lines[afterIndex].dataset.lineType === "numbered") {
    const current = Number(lines[afterIndex].dataset.listNumber ?? "1");
    return Number.isFinite(current) ? current + 1 : 1;
  }

  return 1;
}

function getTrailingBodyPlaceholderLine(editor: HTMLElement) {
  const lines = getLineElements(editor);
  if (lines.length <= 1) return null;

  const lastLine = lines.at(-1);
  if (lastLine && isTextBodyPlaceholderLine(lastLine)) {
    return lastLine;
  }

  return null;
}

function insertLineAfterLine(line: HTMLElement, newLine: HTMLElement) {
  const nextSibling = line.nextElementSibling;
  if (
    nextSibling instanceof HTMLElement &&
    isTextBodyPlaceholderLine(nextSibling)
  ) {
    traceEditorEnterDebug("insertLineAfterLine: before trailing placeholder", {
      newLineHtml: newLine.outerHTML,
    });
    nextSibling.before(newLine);
    return;
  }

  traceEditorEnterDebug("insertLineAfterLine: after line", {
    lineText: line.textContent,
    nextSiblingHtml:
      nextSibling instanceof HTMLElement ? nextSibling.outerHTML : null,
    newLineHtml: newLine.outerHTML,
  });
  line.after(newLine);
}

function removeTrailingEmptyNonListLines(editor: HTMLElement) {
  while (true) {
    const lines = getLineElements(editor);
    if (lines.length <= 1) return;

    const lastLine = lines.at(-1);
    if (!lastLine) return;
    if (isListBlockLine(lastLine)) return;
    if (isCodeLine(lastLine)) return;
    if (lastLine.querySelector(".detail-image-wrapper")) return;
    if (!isLineEmpty(lastLine)) return;

    lastLine.remove();
  }
}

export function insertTypedLineBelowLine(
  editor: HTMLElement,
  line: HTMLElement,
  type: LineBlockType,
) {
  ensureBlockLines(editor);

  const newLine = createLineElement("<br>", type);

  if (type === "numbered") {
    newLine.dataset.listNumber = String(getNextListNumber(editor, line));
  }

  if (type === "checklist") {
    newLine.dataset.checked = "false";
    ensureChecklistTextWrapper(newLine);
  }

  markLineFromRecentEnterSplit(newLine);
  insertLineAfterLine(line, newLine);
  if (isListBlockLine(line)) {
    copyListIndent(line, newLine);
  }
  if (isListBlockLine(newLine)) {
    removeTrailingEmptyNonListLines(editor);
  }
  focusDetailLine(editor, newLine);
}

export function insertLineBelow(editor: HTMLElement) {
  ensureBlockLines(editor);

  const activeLine = getActiveLineElement(editor);
  if (activeLine) {
    insertLineBelowLine(editor, activeLine);
    return;
  }

  const newLine = createLineElement("<br>");
  markLineFromRecentEnterSplit(newLine);
  editor.appendChild(newLine);
  focusDetailLine(editor, newLine);
}

export function enterFromTitleLine(editor: HTMLElement) {
  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const lines = getLineElements(editor);
  const titleLine = lines[0];
  if (!titleLine) return;

  const firstBodyLine = lines[1];
  if (!firstBodyLine) {
    insertLineBelowLine(editor, titleLine);
  } else if (isBodyPlaceholderLine(firstBodyLine)) {
    insertLineBeforeBodyPlaceholder(editor, firstBodyLine);
  } else if (isLineEmpty(firstBodyLine)) {
    const hasContentBelowFirstBody = lines
      .slice(2)
      .some((line) => isBodyLineWithContent(line));
    if (hasContentBelowFirstBody) {
      insertLineBelowLine(editor, titleLine);
    } else if (isTextBodyPlaceholderLine(firstBodyLine)) {
      insertLineBeforeBodyPlaceholder(editor, firstBodyLine);
    } else {
      // New empty note/task: first Enter from the title should create a row,
      // not only move the caret onto the existing empty body line.
      insertLineBelowLine(editor, titleLine);
    }
  } else {
    insertLineBelowLine(editor, titleLine);
  }

  const focusedLine = getActiveLineElement(editor);
  syncLineEmptyState(editor);
  syncEditorBodyPlaceholderVisibility(editor, {
    focusedLine:
      focusedLine && isEmptyEditableBodyLine(editor, focusedLine)
        ? focusedLine
        : undefined,
  });
}

function getListLineEditableRoot(line: HTMLElement) {
  if (isChecklistLine(line)) {
    ensureChecklistTextWrapper(line);
    const wrapper = line.querySelector(`:scope > .${CHECKLIST_TEXT_CLASS}`);
    if (wrapper instanceof HTMLElement) {
      return wrapper;
    }
  }

  return line;
}

function rangeFragmentHtml(range: Range) {
  const wrapper = document.createElement("div");
  wrapper.appendChild(range.cloneContents());
  return wrapper.innerHTML.trim() || "<br>";
}

function splitListLineAtCursor(
  editor: HTMLElement,
  activeLine: HTMLElement,
  lineType: Extract<LineBlockType, "bullet" | "numbered" | "checklist">,
  range: Range,
) {
  if (isLineEmpty(activeLine)) {
    const lines = getLineElements(editor);
    const lineIndex = lines.indexOf(activeLine);
    const hasContentBelow =
      lineIndex >= 0 && hasNonPlaceholderBodyContentBelow(editor, lineIndex);
    logEditorEnterDebug("splitListLineAtCursor: empty list item -> new item", editor, {
      lineType,
      hasContentBelow,
    });

    insertTypedLineBelowLine(editor, activeLine, lineType);
    renumberNumberedLines(editor);
    return;
  }

  const contentRoot = getListLineEditableRoot(activeLine);
  if (!contentRoot.contains(range.startContainer)) {
    logEditorEnterDebug(
      "splitListLineAtCursor: caret outside editable root (no split)",
      editor,
      { lineType, contentRootHtml: contentRoot.outerHTML },
    );
    placeCaretInLine(activeLine);
    return;
  }

  const afterRange = range.cloneRange();
  afterRange.selectNodeContents(contentRoot);
  afterRange.setStart(range.endContainer, range.endOffset);
  const afterHtml = rangeFragmentHtml(afterRange);

  const beforeRange = range.cloneRange();
  beforeRange.selectNodeContents(contentRoot);
  beforeRange.setEnd(range.startContainer, range.startOffset);
  const beforeHtml = rangeFragmentHtml(beforeRange);

  const afterIsEmpty = isEmptySplitHtml(afterHtml);
  const beforeIsEmpty = isEmptySplitHtml(beforeHtml);
  logEditorEnterDebug("splitListLineAtCursor: split", editor, {
    lineType,
    branch:
      afterIsEmpty && !beforeIsEmpty
        ? "caret at end"
        : beforeIsEmpty && !afterIsEmpty
          ? "caret at start"
          : "middle split",
    beforeHtml,
    afterHtml,
    activeLineHtml: activeLine.outerHTML,
  });

  if (afterIsEmpty && !beforeIsEmpty) {
    normalizeNonEmptyLineInlineContent(activeLine);
    insertTypedLineBelowLine(editor, activeLine, lineType);
    renumberNumberedLines(editor);
    return;
  }

  if (beforeIsEmpty && !afterIsEmpty) {
    const newLine = createLineElement(afterHtml);
    applyBlockTypeToLine(newLine, lineType, getLineElements(editor));
    if (lineType === "checklist") {
      newLine.dataset.checked = "false";
      ensureChecklistTextWrapper(newLine);
    }
    markLineFromRecentEnterSplit(newLine);
    copyListIndent(activeLine, newLine);
    insertLineAfterLine(activeLine, newLine);
    removeTrailingEmptyNonListLines(editor);
    contentRoot.innerHTML = "<br>";
    placeCaretInLine(newLine);
    renumberNumberedLines(editor);
    return;
  }

  contentRoot.innerHTML = beforeIsEmpty ? "<br>" : beforeHtml;
  if (isChecklistLine(activeLine)) {
    ensureChecklistTextWrapper(activeLine);
  }

  const newLine = createLineElement(afterHtml);
  applyBlockTypeToLine(newLine, lineType, getLineElements(editor));
  if (lineType === "checklist") {
    newLine.dataset.checked = "false";
    ensureChecklistTextWrapper(newLine);
  }
  markLineFromRecentEnterSplit(newLine);
  copyListIndent(activeLine, newLine);
  insertLineAfterLine(activeLine, newLine);
  removeTrailingEmptyNonListLines(editor);
  placeCaretInLine(newLine);
  renumberNumberedLines(editor);
}

/**
 * Enter with a multi-line selection: drop only the selected span, keep lines
 * above/below untouched, then insert the continuation row at the caret.
 */
function deleteMultiLineSelectionAndInsertLine(
  editor: HTMLElement,
  range: Range,
  selectedLines: HTMLElement[],
) {
  const ordered = [...selectedLines].sort(
    (left, right) => getLineIndex(editor, left) - getLineIndex(editor, right),
  );
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  if (!first || !last) return;

  const firstLineRange = document.createRange();
  firstLineRange.selectNodeContents(first);
  const beforeRange = document.createRange();
  beforeRange.setStart(firstLineRange.startContainer, firstLineRange.startOffset);
  if (first.contains(range.startContainer) || first === range.startContainer) {
    beforeRange.setEnd(range.startContainer, range.startOffset);
  } else {
    beforeRange.collapse(true);
  }
  const beforeHtml = rangeFragmentHtml(beforeRange);

  const lastLineRange = document.createRange();
  lastLineRange.selectNodeContents(last);
  const afterRange = document.createRange();
  if (last.contains(range.endContainer) || last === range.endContainer) {
    afterRange.setStart(range.endContainer, range.endOffset);
  } else {
    afterRange.setStart(lastLineRange.endContainer, lastLineRange.endOffset);
  }
  afterRange.setEnd(lastLineRange.endContainer, lastLineRange.endOffset);
  const afterHtml = rangeFragmentHtml(afterRange);

  first.innerHTML = isEmptySplitHtml(beforeHtml) ? "<br>" : beforeHtml;
  if (isChecklistLine(first)) {
    ensureChecklistTextWrapper(first);
  }

  for (const line of ordered.slice(1)) {
    line.remove();
  }

  const newLine = createLineFromSplit(
    isEmptySplitHtml(afterHtml) ? "<br>" : afterHtml,
    first,
    true,
  );
  markLineFromRecentEnterSplit(newLine);
  if (isLineEmpty(first)) {
    markLineFromRecentEnterSplit(first);
  }
  insertLineAfterLine(first, newLine);
  placeCaretInLine(newLine);
  renumberNumberedLines(editor);
}

export function splitLineAtCursor(editor: HTMLElement) {
  ensureBlockLines(editor);

  let activeLine = getActiveLineElement(editor);

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    if (
      activeLine &&
      !isTitleLine(editor, activeLine) &&
      isEmptyEditableBodyLine(editor, activeLine)
    ) {
      insertLineBelowLine(editor, activeLine);
    }
    return;
  }

  let range = selection.getRangeAt(0);
  if (!activeLine) {
    activeLine =
      getDetailLineFromNode(range.startContainer, editor) ??
      getDetailLineFromNode(range.endContainer, editor);
    if (!activeLine) return;
  } else if (!activeLine.contains(range.startContainer)) {
    const lineFromRange = getDetailLineFromNode(range.startContainer, editor);
    if (
      lineFromRange &&
      editor.contains(lineFromRange) &&
      lineFromRange.contains(range.startContainer)
    ) {
      activeLine = lineFromRange;
    } else if (!ensureSelectionInDetailLine(editor, activeLine)) {
      if (isTextBodyPlaceholderLine(activeLine)) {
        insertLineBeforeBodyPlaceholder(editor, activeLine);
      } else if (isLineEmpty(activeLine)) {
        insertLineBelowLine(editor, activeLine);
      } else {
        insertLineBelowLine(editor, activeLine);
      }
      return;
    } else if (selection.rangeCount > 0) {
      range = selection.getRangeAt(0);
    }
  }

  if (!activeLine.contains(range.startContainer)) {
    if (isTextBodyPlaceholderLine(activeLine)) {
      insertLineBeforeBodyPlaceholder(editor, activeLine);
    } else {
      insertLineBelowLine(editor, activeLine);
    }
    return;
  }

  if (isTitleLine(editor, activeLine)) {
    enterFromTitleLine(editor);
    return;
  }

  if (isLineEmpty(activeLine)) {
    const lines = getLineElements(editor);
    const lineIndex = lines.indexOf(activeLine);
    if (
      lineIndex >= 0 &&
      hasNonPlaceholderBodyContentBelow(editor, lineIndex)
    ) {
      logEditorEnterDebug(
        "splitLineAtCursor: empty line with content below -> insert below",
        editor,
      );
      markLineFromRecentEnterSplit(activeLine);
      insertLineBelowLine(editor, activeLine);
      return;
    }

    if (isTextBodyPlaceholderLine(activeLine) || lineIndex === lines.length - 1) {
      logEditorEnterDebug(
        "splitLineAtCursor: empty trailing line -> insert before/below",
        editor,
      );
      if (isTextBodyPlaceholderLine(activeLine)) {
        insertLineBeforeBodyPlaceholder(editor, activeLine);
      } else {
        insertLineBelowLine(editor, activeLine);
      }
      return;
    }
  }

  const lineType = activeLine.dataset.lineType as LineBlockType | undefined;
  if (
    lineType === "bullet" ||
    lineType === "numbered" ||
    lineType === "checklist"
  ) {
    splitListLineAtCursor(editor, activeLine, lineType, range);
    return;
  }

  // Keep the split strictly inside `activeLine` so Enter never deletes siblings.
  if (!selection.isCollapsed) {
    const selectedLines = getSelectedBlockLinesInRange(editor, range);
    if (selectedLines.length > 1) {
      logEditorEnterDebug(
        "splitLineAtCursor: multi-line selection -> delete then insert",
        editor,
      );
      deleteMultiLineSelectionAndInsertLine(editor, range, selectedLines);
      return;
    }

    if (
      activeLine.contains(range.startContainer) &&
      activeLine.contains(range.endContainer)
    ) {
      range.deleteContents();
    }
  }

  const lineRange = document.createRange();
  lineRange.selectNodeContents(activeLine);

  const splitStartContainer = activeLine.contains(range.endContainer)
    ? range.endContainer
    : lineRange.endContainer;
  const splitStartOffset = activeLine.contains(range.endContainer)
    ? range.endOffset
    : lineRange.endOffset;

  const afterRange = document.createRange();
  afterRange.setStart(splitStartContainer, splitStartOffset);
  afterRange.setEnd(lineRange.endContainer, lineRange.endOffset);
  const afterHtml = rangeFragmentHtml(afterRange);

  const beforeRange = document.createRange();
  beforeRange.setStart(lineRange.startContainer, lineRange.startOffset);
  beforeRange.setEnd(splitStartContainer, splitStartOffset);
  const beforeHtml = rangeFragmentHtml(beforeRange);

  activeLine.innerHTML = isEmptySplitHtml(beforeHtml) ? "<br>" : beforeHtml;
  if (isChecklistLine(activeLine)) {
    ensureChecklistTextWrapper(activeLine);
  }

  const newLine = createLineFromSplit(
    isEmptySplitHtml(afterHtml) ? "<br>" : afterHtml,
    activeLine,
    true,
  );

  if (lineType === "code") {
    normalizeCodeLine(activeLine);
    normalizeCodeLine(newLine);
  }

  markLineFromRecentEnterSplit(newLine);
  if (isLineEmpty(activeLine)) {
    markLineFromRecentEnterSplit(activeLine);
  }
  insertLineAfterLine(activeLine, newLine);
  placeCaretInLine(newLine);
}

function hasNonPlaceholderBodyContentBelow(
  editor: HTMLElement,
  fromIndex: number,
) {
  const lines = getLineElements(editor);
  return lines
    .slice(fromIndex + 1)
    .some(
      (line) => !isBodyPlaceholderLine(line) && isBodyLineWithContent(line),
    );
}

export function editorSelectionHasTextForNativeDeletion(
  editor: HTMLElement,
): boolean {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return false;
  if (!selection.anchorNode || !editor.contains(selection.anchorNode)) {
    return false;
  }

  const range = selection.getRangeAt(0);
  return (
    range.toString().replace(/[\u200B\uFEFF]/g, "").replace(/\u00a0/g, " ").trim()
      .length > 0
  );
}

function selectionTextWithoutZwsp(range: Range) {
  return range
    .toString()
    .replace(/[\u200B\uFEFF]/g, "")
    .replace(/\u00a0/g, " ")
    .trim();
}

function listLineTypeUsesTextMarker(line: HTMLElement) {
  const type = line.dataset.lineType;
  return type === "bullet" || type === "numbered";
}

export function getListLineContentStartClientX(line: HTMLElement): number {
  const root = getListLineEditableRoot(line);
  const range = document.createRange();
  try {
    range.selectNodeContents(root);
    range.collapse(true);
    const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
    return rect.left;
  } catch {
    return line.getBoundingClientRect().left;
  }
}

/** True when the pointer is over the bullet/number gutter (not the item text). */
export function isPointerInListLineMarkerBand(
  line: HTMLElement,
  clientX: number,
  clientY: number,
): boolean {
  if (!listLineTypeUsesTextMarker(line)) return false;

  const lineRect = line.getBoundingClientRect();
  if (
    clientY < lineRect.top - LINE_END_CLICK_PADDING_PX ||
    clientY > lineRect.bottom + LINE_END_CLICK_PADDING_PX
  ) {
    return false;
  }

  const textStart = getListLineContentStartClientX(line);
  return clientX >= lineRect.left - 1 && clientX < textStart - 1;
}

export function getListLineMarkerBandSelectionAnchor(line: HTMLElement) {
  const root = getListLineEditableRoot(line);
  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(true);
  return { node: range.startContainer, offset: range.startOffset };
}

/** True when deleting the selection would leave this list line with no text. */
function selectionCoversAllListLineText(line: HTMLElement, range: Range) {
  const contentRoot = getListLineEditableRoot(line);
  const ancestor = range.commonAncestorContainer;
  if (ancestor !== contentRoot && !contentRoot.contains(ancestor)) {
    if (ancestor !== line && !line.contains(ancestor)) {
      return false;
    }
  }

  try {
    const before = document.createRange();
    before.selectNodeContents(contentRoot);
    before.setEnd(range.startContainer, range.startOffset);

    const after = document.createRange();
    after.selectNodeContents(contentRoot);
    after.setStart(range.endContainer, range.endOffset);

    return (
      selectionTextWithoutZwsp(before) === "" &&
      selectionTextWithoutZwsp(after) === ""
    );
  } catch {
    return false;
  }
}

export function selectionIncludesListLineMarker(
  line: HTMLElement,
  range: Range,
): boolean {
  if (!listLineTypeUsesTextMarker(line)) return false;

  const lineSelection = getLineSelectionRange(line, range);
  const root = getListLineEditableRoot(line);
  const contentStart = document.createRange();
  contentStart.selectNodeContents(root);
  contentStart.collapse(true);

  try {
    return (
      lineSelection.compareBoundaryPoints(
        Range.START_TO_START,
        contentStart,
      ) <= 0
    );
  } catch {
    return false;
  }
}

/** Non-text selection that still covers whole list item rows (e.g. empty bullets). */
export function editorRangeSelectsOnlyListLineBlocks(
  editor: HTMLElement,
  range: Range,
): boolean {
  if (range.collapsed) return false;

  const lines = getFullLinesInRange(editor, range).filter(
    (line) =>
      isListBlockLine(line) &&
      listLineTypeUsesTextMarker(line) &&
      !isTitleLine(editor, line),
  );
  if (lines.length === 0) return false;

  return lines.every((line) => selectionCoversAllListLineText(line, range));
}

/**
 * When the entire text of one or more list items is selected, Backspace/Delete
 * removes those list lines instead of leaving empty bullets.
 */
export function removeFullySelectedListLinesOnDelete(
  editor: HTMLElement,
): boolean {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return false;
  if (!selection.anchorNode || !editor.contains(selection.anchorNode)) {
    return false;
  }

  const range = selection.getRangeAt(0);
  const hasSelectedText = selectionTextWithoutZwsp(range) !== "";
  if (!hasSelectedText && !editorRangeSelectsOnlyListLineBlocks(editor, range)) {
    return false;
  }

  const lines = getFullLinesInRange(editor, range).filter(
    (line) =>
      isListBlockLine(line) &&
      !isTitleLine(editor, line) &&
      !line.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR),
  );

  if (lines.length === 0) return false;

  // Only when every selected list line would be emptied by the deletion.
  if (!lines.every((line) => selectionCoversAllListLineText(line, range))) {
    return false;
  }

  // Selection must not also cover non-list content outside these lines.
  const startLine = getDetailLineFromNode(range.startContainer, editor);
  const endLine = getDetailLineFromNode(range.endContainer, editor);
  if (!startLine || !endLine) return false;
  if (!lines.includes(startLine) || !lines.includes(endLine)) return false;

  const allLines = getLineElements(editor);
  const firstIndex = allLines.indexOf(lines[0]);
  const lastIndex = allLines.indexOf(lines[lines.length - 1]);
  const previousLine = firstIndex > 0 ? allLines[firstIndex - 1] : null;
  const nextLine =
    lastIndex >= 0 && lastIndex < allLines.length - 1
      ? allLines[lastIndex + 1]
      : null;

  for (const line of lines) {
    line.remove();
  }

  ensureTitleLine(editor);
  renumberNumberedLines(editor);

  if (previousLine && editor.contains(previousLine) && !isTitleLine(editor, previousLine)) {
    placeCaretAtEndOfLine(previousLine);
  } else if (nextLine && editor.contains(nextLine)) {
    placeCaretInLine(nextLine);
  } else {
    const remaining = getLineElements(editor);
    const bodyLine = remaining[1] ?? remaining[0];
    if (bodyLine) {
      placeCaretInLine(bodyLine);
    }
  }

  return true;
}

export function removeLeadingEmptyBodyLineOnBackspace(
  editor: HTMLElement,
): boolean {
  const selection = window.getSelection();
  if (!selection?.isCollapsed) return false;

  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const activeLine = getActiveLineElement(editor);
  if (!activeLine || isTitleLine(editor, activeLine)) {
    return false;
  }

  if (
    activeLine.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)
  ) {
    return false;
  }

  const lines = getLineElements(editor);
  const lineIndex = lines.indexOf(activeLine);
  if (lineIndex !== 1) {
    return false;
  }

  if (!isEmptyEditableBodyLine(editor, activeLine)) {
    return false;
  }

  if (!hasNonPlaceholderBodyContentBelow(editor, lineIndex)) {
    return false;
  }

  const nextLine = lines[2];
  if (!nextLine) {
    return false;
  }

  activeLine.remove();
  placeCaretInLine(nextLine);
  renumberNumberedLines(editor);
  return true;
}

function isCaretAtVisualStartOfLine(line: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed) return false;

  const caret = selection.getRangeAt(0);
  if (!line.contains(caret.startContainer)) return false;

  const beforeCaret = document.createRange();
  beforeCaret.selectNodeContents(line);
  beforeCaret.setEnd(caret.startContainer, caret.startOffset);

  if (beforeCaret.toString().replace(/[\u200B\uFEFF]/g, "") !== "") {
    return false;
  }

  return !beforeCaret
    .cloneContents()
    .querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR);
}

/**
 * Backspace at the start of a text line whose previous line is empty removes
 * that empty line, so the current line (and everything below it) moves up.
 */
export function removeEmptyLineAboveOnBackspace(editor: HTMLElement): boolean {
  const selection = window.getSelection();
  if (!selection?.isCollapsed) return false;

  const activeLine = getActiveLineElement(editor);
  if (!activeLine || isTitleLine(editor, activeLine)) return false;
  if (isCodeLine(activeLine) || isListBlockLine(activeLine)) return false;
  if (activeLine.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)) {
    return false;
  }

  const lines = getLineElements(editor);
  const lineIndex = lines.indexOf(activeLine);
  if (lineIndex < 2) return false;

  const previousLine = lines[lineIndex - 1];
  if (
    !isEmptyEditableBodyLine(editor, previousLine) ||
    previousLine.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)
  ) {
    return false;
  }

  if (!isCaretAtVisualStartOfLine(activeLine)) return false;

  previousLine.remove();
  renumberNumberedLines(editor);
  return true;
}

/**
 * Cut with a collapsed caret on an empty body line removes that line (Cmd/Ctrl+X).
 * Leaves the sole trailing text placeholder when the note has no other body content.
 */
export function removeEmptyEditableBodyLineOnCut(
  editor: HTMLElement,
  targetLine?: HTMLElement | null,
): boolean {
  const selection = window.getSelection();
  if (!selection?.isCollapsed) return false;

  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const activeLine = targetLine ?? getActiveLineElement(editor);
  if (!activeLine || !editor.contains(activeLine)) return false;
  if (isTitleLine(editor, activeLine)) return false;
  if (isCodeLine(activeLine)) return false;
  if (activeLine.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)) {
    return false;
  }
  if (!isEmptyEditableBodyLine(editor, activeLine)) return false;

  const lines = getLineElements(editor);
  const lineIndex = lines.indexOf(activeLine);
  if (lineIndex <= 0) return false;

  const bodyLines = lines.slice(1);
  const otherBodyContent = bodyLines.some(
    (line) => line !== activeLine && isBodyLineWithContent(line),
  );
  if (!otherBodyContent && isTextBodyPlaceholderLine(activeLine)) {
    return false;
  }

  const nextLine = lines[lineIndex + 1] ?? null;
  const previousLine = lineIndex > 1 ? lines[lineIndex - 1] : null;

  activeLine.remove();
  renumberNumberedLines(editor);

  if (nextLine && editor.contains(nextLine)) {
    placeCaretInLine(nextLine);
  } else if (
    previousLine &&
    editor.contains(previousLine) &&
    !isTitleLine(editor, previousLine)
  ) {
    placeCaretAtEndOfLine(previousLine);
  } else {
    const remaining = getLineElements(editor);
    const bodyLine = remaining[1] ?? remaining[0];
    if (bodyLine) {
      placeCaretInLine(bodyLine);
    }
  }

  return true;
}

function mergeLineHtml(existingHtml: string, appendedHtml: string) {
  const left = existingHtml.trim();
  const right = appendedHtml.trim();

  if (!left || left === "<br>") {
    return right || "<br>";
  }

  if (!right || right === "<br>") {
    return left;
  }

  return left + right;
}

function inheritLineBlockTypeFromSource(
  newLine: HTMLElement,
  sourceLine: HTMLElement,
  editor: HTMLElement,
) {
  const sourceLineType =
    (sourceLine.dataset.lineType as LineBlockType | undefined) ?? "text";

  if (sourceLineType === "text" || sourceLineType === "h1") {
    return;
  }

  applyBlockTypeToLine(newLine, sourceLineType, getLineElements(editor));

  if (sourceLineType === "checklist") {
    newLine.dataset.checked = "false";
  }
}

function createLineFromPastePart(
  part: PasteLinePart,
  sourceLine: HTMLElement,
  editor: HTMLElement,
) {
  const line = createLineElement(part.html);

  if (part.lineType && part.lineType !== "text") {
    applyBlockTypeToLine(line, part.lineType, getLineElements(editor));

    if (part.lineType === "checklist") {
      line.dataset.checked = part.checked ? "true" : "false";
    }

    if (part.listIndent && part.listIndent > 0) {
      setListIndentLevel(line, part.listIndent);
    }
  } else {
    inheritLineBlockTypeFromSource(line, sourceLine, editor);
  }

  if (part.textIndent && part.textIndent > 0) {
    const blockType = line.dataset.lineType ?? "text";
    if (blockType !== "code" && !isListBlockLine(line)) {
      setTextBlockIndentStart(line, part.textIndent);
    }
  }

  applyPastePartLineHeight(line, part);

  return line;
}

function applyPastePartLineHeight(line: HTMLElement, part: PasteLinePart) {
  if (!part.lineHeight || part.lineType === "code" || isCodeLine(line)) return;
  const normalized = normalizeDetailLineHeight(part.lineHeight);
  if (!isDefaultDetailLineHeight(normalized)) {
    line.style.setProperty("--detail-line-height", String(normalized));
    line.style.lineHeight = String(normalized);
  }
}

/**
 * Applies a pasted part's block type and indentation to an existing line
 * (the line the caret was in). Indentation is only taken over when the paste
 * starts the line, so pasting mid-sentence never shifts existing text.
 */
function applyPastePartToExistingLine(
  line: HTMLElement,
  part: PasteLinePart,
  editor: HTMLElement,
  pasteStartsLine: boolean,
) {
  if (part.lineType && part.lineType !== "text") {
    applyBlockTypeToLine(line, part.lineType, getLineElements(editor));
    if (part.lineType === "checklist") {
      line.dataset.checked = part.checked ? "true" : "false";
    }
  }

  if (!pasteStartsLine) return;

  applyPastePartLineHeight(line, part);

  if (isListBlockLine(line)) {
    if (part.listIndent && part.listIndent > 0) {
      setListIndentLevel(line, part.listIndent);
    }
    return;
  }

  if (
    part.textIndent &&
    part.textIndent > 0 &&
    (line.dataset.lineType ?? "text") !== "code"
  ) {
    setTextBlockIndentStart(line, part.textIndent);
  }
}

function htmlHasVisibleText(html: string) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = html;
  return Boolean(wrapper.textContent?.replace(/\u00a0/g, " ").trim());
}

function markPasteBatchSubtree(root: HTMLElement, pasteId: string) {
  root.dataset.pasteBatch = pasteId;

  for (const element of root.querySelectorAll("*")) {
    if (element instanceof HTMLElement) {
      element.dataset.pasteBatch = pasteId;
    }
  }
}

export function resolveBodyPasteTarget(editor: HTMLElement) {
  ensureBlockLines(editor);
  ensureTitleLine(editor);

  let activeLine = getActiveLineElement(editor);
  const lines = getLineElements(editor);

  if (activeLine && (isTitleLine(editor, activeLine) || isCodeLine(activeLine))) {
    activeLine = null;
  }

  if (!activeLine) {
    const bodyLines = lines.slice(1).filter((line) => !isCodeLine(line));
    const selection = window.getSelection();
    const focusNode = selection?.focusNode ?? null;

    activeLine =
      bodyLines.find(
        (line) => focusNode && line.contains(focusNode),
      ) ??
      bodyLines.find((line) => isBodyPlaceholderLine(line)) ??
      bodyLines[0] ??
      null;

    if (activeLine) {
      editor.focus();
      placeCaretInLine(activeLine);
    }
  }

  if (!activeLine || isTitleLine(editor, activeLine) || isCodeLine(activeLine)) {
    return null;
  }

  const selection = window.getSelection();
  if (!selection) return null;

  if (selection.rangeCount === 0) {
    placeCaretInLine(activeLine);
  }

  if (!selection.rangeCount) return null;

  let range = selection.getRangeAt(0);
  if (!activeLine.contains(range.commonAncestorContainer)) {
    placeCaretInLine(activeLine);
    if (!selection.rangeCount) return null;
    range = selection.getRangeAt(0);
    if (!activeLine.contains(range.commonAncestorContainer)) {
      return null;
    }
  }

  return { line: activeLine, range: range.cloneRange() };
}

const INLINE_PASTE_FORMAT_TAGS = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "MARK",
]);

/** Stop HTML paste from inheriting bold/italic at the collapsed caret. */
function prepareRangeForHtmlPaste(range: Range) {
  if (!range.collapsed) {
    return range;
  }

  const { startContainer, startOffset } = range;

  if (startContainer.nodeType === Node.TEXT_NODE) {
    const parent = startContainer.parentElement;
    if (!parent || !INLINE_PASTE_FORMAT_TAGS.has(parent.tagName)) {
      return range;
    }

    const text = startContainer.textContent ?? "";
    if (startOffset > 0 && startOffset < text.length) {
      const trailing = text.slice(startOffset);
      startContainer.textContent = text.slice(0, startOffset);
      const trailingNode = document.createTextNode(trailing);
      parent.after(trailingNode);
    }

    const next = document.createRange();
    next.setStartAfter(parent);
    next.collapse(true);
    return next;
  }

  if (
    startContainer instanceof HTMLElement &&
    INLINE_PASTE_FORMAT_TAGS.has(startContainer.tagName)
  ) {
    const next = document.createRange();
    next.setStartAfter(startContainer);
    next.collapse(true);
    return next;
  }

  return range;
}

function insertHtmlFragmentAtRange(range: Range, html: string) {
  const insertionRange = prepareRangeForHtmlPaste(range);
  insertionRange.deleteContents();

  const temp = document.createElement("div");
  temp.innerHTML = html;
  const fragment = document.createDocumentFragment();

  while (temp.firstChild) {
    fragment.appendChild(temp.firstChild);
  }

  insertionRange.insertNode(fragment);
  insertionRange.collapse(false);
}

export function insertTitleLinePaste(editor: HTMLElement, plainText: string) {
  ensureTitleLine(editor);

  const titleLine = getLineElements(editor)[0];
  if (!titleLine) return false;

  const normalized = normalizeTitlePasteText(plainText);
  if (!normalized) return false;

  editor.focus();

  const selection = window.getSelection();
  if (!selection) return false;

  const selectionIsInTitle =
    selection.rangeCount > 0 &&
    (() => {
      const ancestor = selection.getRangeAt(0).commonAncestorContainer;
      return ancestor === titleLine || titleLine.contains(ancestor);
    })();

  if (!selectionIsInTitle) {
    placeCaretAtEndOfLine(titleLine);
  }

  // Insert at the caret / replace only the selection — never rewrite the whole
  // title line (that wiped existing title text on paste).
  if (document.execCommand("insertText", false, normalized)) {
    return true;
  }

  const range = selection.rangeCount ? selection.getRangeAt(0) : null;
  if (
    range &&
    (range.commonAncestorContainer === titleLine ||
      titleLine.contains(range.commonAncestorContainer))
  ) {
    range.deleteContents();
    const textNode = document.createTextNode(normalized);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  if (isLineEmpty(titleLine)) {
    titleLine.textContent = normalized;
  } else {
    titleLine.appendChild(document.createTextNode(normalized));
  }
  placeCaretAtEndOfLine(titleLine);
  return true;
}

export function captureEditorSelectionRange(editor: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;

  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) {
    return null;
  }

  return range.cloneRange();
}

function insertLinePartsAtSelection(
  editor: HTMLElement,
  parts: PasteLinePart[],
  pasteId?: string,
  savedRange?: Range | null,
  useHtmlPasteRange = false,
) {
  if (parts.length === 0) return false;

  let target: { line: HTMLElement; range: Range } | null = null;

  if (savedRange && editor.contains(savedRange.commonAncestorContainer)) {
    const line =
      getDetailLineFromNode(savedRange.startContainer, editor) ??
      getDetailLineFromNode(savedRange.endContainer, editor);

    if (line && !isTitleLine(editor, line) && !isCodeLine(line)) {
      target = { line, range: savedRange.cloneRange() };
    }
  }

  if (!target) {
    target = resolveBodyPasteTarget(editor);
  }

  if (!target) return false;

  const selection = window.getSelection();
  if (!selection) return false;

  selection.removeAllRanges();
  selection.addRange(target.range);

  const range = useHtmlPasteRange
    ? prepareRangeForHtmlPaste(target.range)
    : target.range;
  if (useHtmlPasteRange) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
  const selectedLines = getFullLinesInRange(editor, range).filter(
    (line) => !isTitleLine(editor, line) && !isCodeLine(line),
  );
  const activeLine = selectedLines[0] ?? target.line;
  const sourceLine = activeLine;

  if (selectedLines.length <= 1) {
    if (parts.length === 1) {
      const lineStartRange = document.createRange();
      lineStartRange.selectNodeContents(activeLine);
      lineStartRange.setEnd(range.startContainer, range.startOffset);
      const pasteStartsLine = !lineStartRange
        .toString()
        .replace(/\u00a0/g, " ")
        .trim();
      insertHtmlFragmentAtRange(range, parts[0].html);
      selection.removeAllRanges();
      selection.addRange(range);
      applyPastePartToExistingLine(
        activeLine,
        parts[0],
        editor,
        pasteStartsLine,
      );
      if (pasteId) {
        markPasteBatchSubtree(activeLine, pasteId);
      }
      return true;
    }

    const beforeRange = document.createRange();
    beforeRange.selectNodeContents(activeLine);
    beforeRange.setEnd(range.startContainer, range.startOffset);

    const afterRange = document.createRange();
    afterRange.selectNodeContents(activeLine);
    afterRange.setStart(range.endContainer, range.endOffset);

    const beforeWrapper = document.createElement("div");
    beforeWrapper.appendChild(beforeRange.cloneContents());
    const beforeHtml = beforeWrapper.innerHTML;

    const afterWrapper = document.createElement("div");
    afterWrapper.appendChild(afterRange.cloneContents());
    const afterHtml = afterWrapper.innerHTML.trim() || "<br>";

    range.deleteContents();

    activeLine.innerHTML = mergeLineHtml(beforeHtml, parts[0].html);
    applyPastePartToExistingLine(
      activeLine,
      parts[0],
      editor,
      !htmlHasVisibleText(beforeHtml),
    );
    if (pasteId) {
      markPasteBatchSubtree(activeLine, pasteId);
    }

    let previousLine = activeLine;

    for (let index = 1; index < parts.length - 1; index += 1) {
      const newLine = createLineFromPastePart(parts[index], sourceLine, editor);
      if (pasteId) {
        markPasteBatchSubtree(newLine, pasteId);
      }
      previousLine.after(newLine);
      previousLine = newLine;
    }

    const lastLine = createLineFromPastePart(
      {
        ...parts[parts.length - 1],
        html: mergeLineHtml(parts[parts.length - 1].html, afterHtml),
      },
      sourceLine,
      editor,
    );
    if (pasteId) {
      markPasteBatchSubtree(lastLine, pasteId);
    }
    previousLine.after(lastLine);
    placeCaretInLine(lastLine);
    return true;
  }

  const firstLine = selectedLines[0];
  const lastLine = selectedLines[selectedLines.length - 1];

  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(firstLine);
  beforeRange.setEnd(range.startContainer, range.startOffset);

  const afterRange = document.createRange();
  afterRange.selectNodeContents(lastLine);
  afterRange.setStart(range.endContainer, range.endOffset);

  const beforeWrapper = document.createElement("div");
  beforeWrapper.appendChild(beforeRange.cloneContents());
  const beforeHtml = beforeWrapper.innerHTML;

  const afterWrapper = document.createElement("div");
  afterWrapper.appendChild(afterRange.cloneContents());
  const afterHtml = afterWrapper.innerHTML.trim() || "<br>";

  const allLines = getLineElements(editor);
  const firstIdx = allLines.indexOf(firstLine);
  const lastIdx = allLines.indexOf(lastLine);

  for (let index = lastIdx; index > firstIdx; index -= 1) {
    allLines[index]?.remove();
  }

  if (parts.length === 1) {
    firstLine.innerHTML = mergeLineHtml(
      mergeLineHtml(beforeHtml, parts[0].html),
      afterHtml,
    );
    applyPastePartToExistingLine(
      firstLine,
      parts[0],
      editor,
      !htmlHasVisibleText(beforeHtml),
    );
    if (pasteId) {
      markPasteBatchSubtree(firstLine, pasteId);
    }
    placeCaretInLine(firstLine);
    return true;
  }

  firstLine.innerHTML = mergeLineHtml(beforeHtml, parts[0].html);
  applyPastePartToExistingLine(
    firstLine,
    parts[0],
    editor,
    !htmlHasVisibleText(beforeHtml),
  );
  if (pasteId) {
    markPasteBatchSubtree(firstLine, pasteId);
  }

  let previousLine = firstLine;

  for (let index = 1; index < parts.length - 1; index += 1) {
    const newLine = createLineFromPastePart(parts[index], sourceLine, editor);
    if (pasteId) {
      markPasteBatchSubtree(newLine, pasteId);
    }
    previousLine.after(newLine);
    previousLine = newLine;
  }

  const trailingLine = createLineFromPastePart(
    {
      ...parts[parts.length - 1],
      html: mergeLineHtml(parts[parts.length - 1].html, afterHtml),
    },
    sourceLine,
    editor,
  );
  if (pasteId) {
    markPasteBatchSubtree(trailingLine, pasteId);
  }
  previousLine.after(trailingLine);
  placeCaretInLine(trailingLine);
  return true;
}

export function insertPlainTextAtSelection(
  editor: HTMLElement,
  plainText: string,
  savedRange?: Range | null,
) {
  return insertLinePartsAtSelection(
    editor,
    plainTextToPasteLineParts(plainText),
    undefined,
    savedRange,
  );
}

export function insertHtmlAtSelection(
  editor: HTMLElement,
  html: string,
  pasteId?: string,
  savedRange?: Range | null,
  plainText?: string | null,
) {
  return insertLinePartsAtSelection(
    editor,
    choosePasteLineParts(html, plainText),
    pasteId,
    savedRange,
    true,
  );
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const DETAIL_IMAGE_CONTROL_TOOLTIP_CLASS =
  "add-task-date-tooltip app-hover-tooltip app-hover-tooltip-above-center pointer-events-none absolute bottom-[calc(100%+8px)] z-[60] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium";

let detailImageControlTooltipId = 0;

function nextDetailImageControlTooltipId(kind: string) {
  detailImageControlTooltipId += 1;
  return `detail-image-${kind}-tooltip-${detailImageControlTooltipId}`;
}

function appendDetailImageControlTooltip(
  button: HTMLButtonElement,
  kind: string,
  label: string,
) {
  button.classList.add("group", "detail-image-control");
  button.removeAttribute("title");

  const tooltipId = nextDetailImageControlTooltipId(kind);
  button.setAttribute("aria-describedby", tooltipId);

  const tooltip = document.createElement("span");
  tooltip.id = tooltipId;
  tooltip.setAttribute("role", "tooltip");
  tooltip.className = DETAIL_IMAGE_CONTROL_TOOLTIP_CLASS;
  tooltip.textContent = label;
  button.appendChild(tooltip);
}

function ensureDetailImageControlTooltip(
  button: HTMLButtonElement,
  kind: string,
  label: string,
) {
  if (button.querySelector('[role="tooltip"]')) {
    return;
  }
  appendDetailImageControlTooltip(button, kind, label);
}

function createImageDeleteButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className =
    "detail-image-delete task-detail-image-control-surface";
  button.setAttribute("aria-label", "Delete image");
  button.contentEditable = "false";
  button.innerHTML =
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M4 4l8 8M12 4 4 12" stroke-linecap="round" /></svg>';
  appendDetailImageControlTooltip(button, "delete", "Delete");
  return button;
}

function createImageCropButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "detail-image-crop task-detail-image-control-surface";
  button.setAttribute("aria-label", "Crop image");
  button.contentEditable = "false";
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14" /><path d="M18 22V8a2 2 0 0 0-2-2H2" /></svg>';
  appendDetailImageControlTooltip(button, "crop", "Crop");
  return button;
}

function createImageAnnotateButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "detail-image-annotate task-detail-image-control-surface";
  button.setAttribute("aria-label", "Annotate image");
  button.contentEditable = "false";
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 7 4 4 20 4 20 7" /><line x1="9" x2="15" y1="20" y2="20" /><line x1="12" x2="12" y1="4" y2="20" /></svg>';
  appendDetailImageControlTooltip(button, "annotate", "Annotate");
  return button;
}

function createImageExtractTextButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className =
    "detail-image-extract-text task-detail-image-control-surface";
  button.setAttribute("aria-label", "Extract text from image");
  button.contentEditable = "false";
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M7 8h8" /><path d="M7 12h10" /><path d="M7 16h6" /></svg>';
  appendDetailImageControlTooltip(
    button,
    "extract-text",
    "Transcribe/extract Text",
  );
  return button;
}

function createPdfOpenInNewTabButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className =
    "detail-pdf-open-tab detail-image-crop task-detail-image-control-surface";
  button.setAttribute("aria-label", "Open PDF in new tab");
  button.contentEditable = "false";
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>';
  appendDetailImageControlTooltip(button, "pdf-open-tab", "Open in new tab");
  return button;
}

function createPdfAnnotateButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className =
    "detail-pdf-annotate task-detail-image-control-surface";
  button.setAttribute("aria-label", "Annotate PDF");
  button.contentEditable = "false";
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 7 4 4 20 4 20 7" /><line x1="9" x2="15" y1="20" y2="20" /><line x1="12" x2="12" y1="4" y2="20" /></svg>';
  appendDetailImageControlTooltip(button, "pdf-annotate", "Annotate PDF");
  return button;
}

function createPdfDownloadButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className =
    "detail-pdf-download task-detail-image-control-surface";
  button.setAttribute("aria-label", "Download PDF");
  button.contentEditable = "false";
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" /></svg>';
  appendDetailImageControlTooltip(button, "pdf-download", "Download PDF");
  return button;
}

const GIF_PLAY_ICON =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>';

const GIF_PAUSE_ICON =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z" /></svg>';

function createImageGifPlayPauseButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "detail-image-gif-toggle task-detail-image-control-surface";
  button.setAttribute("aria-label", "Pause GIF");
  button.setAttribute("aria-pressed", "false");
  button.contentEditable = "false";
  button.innerHTML = GIF_PAUSE_ICON;
  appendDetailImageControlTooltip(button, "gif-toggle", "Pause GIF");
  return button;
}

function createImageGifTitleLabel(title: string) {
  const label = document.createElement("span");
  label.className = "detail-image-gif-title";
  label.textContent = title;
  label.contentEditable = "false";
  return label;
}

function getDetailImageDisplayName(image: HTMLImageElement) {
  const storedName = image.getAttribute("data-detail-image-name")?.trim();
  if (storedName) return storedName;

  const alt = image.getAttribute("alt")?.trim();
  if (alt && alt !== "Embedded image") return alt;

  const src = image.currentSrc || image.getAttribute("src") || "";
  if (!src) return "GIF";

  try {
    const url = new URL(src, window.location.origin);
    const segment = url.pathname.split("/").pop() ?? "";
    if (segment) return decodeURIComponent(segment);
  } catch {
  /* use fallback */
  }

  const withoutQuery = src.split(/[?#]/)[0];
  const lastSlash = withoutQuery.lastIndexOf("/");
  const name = lastSlash >= 0 ? withoutQuery.slice(lastSlash + 1) : withoutQuery;
  return decodeURIComponent(name || "GIF");
}

function updateDetailGifPlayPauseButton(
  button: HTMLButtonElement,
  paused: boolean,
) {
  button.setAttribute("aria-label", paused ? "Play GIF" : "Pause GIF");
  button.setAttribute("aria-pressed", paused ? "true" : "false");
  const tooltip = button.querySelector('[role="tooltip"]');
  button.innerHTML = paused ? GIF_PLAY_ICON : GIF_PAUSE_ICON;
  if (tooltip) {
    tooltip.textContent = paused ? "Play GIF" : "Pause GIF";
    button.appendChild(tooltip);
  }
}

export function setDetailGifPaused(image: HTMLImageElement, paused: boolean) {
  const wrapper = image.closest(".detail-image-wrapper");
  const button = wrapper?.querySelector(".detail-image-gif-toggle");
  if (!(button instanceof HTMLButtonElement)) return;

  if (!paused) {
    const playSrc = image.dataset.gifPlaySrc;
    if (playSrc) {
      image.src = "";
      image.src = playSrc;
    }
    delete image.dataset.gifPausedSrc;
    wrapper?.removeAttribute("data-gif-paused");
    updateDetailGifPlayPauseButton(button, false);
    return;
  }

  const capturePauseFrame = () => {
    if (!image.complete || image.naturalWidth === 0) {
      image.addEventListener("load", capturePauseFrame, { once: true });
      return;
    }

    const currentSrc = image.currentSrc || image.getAttribute("src") || "";
    if (
      !image.dataset.gifPlaySrc &&
      currentSrc &&
      !currentSrc.startsWith("data:")
    ) {
      image.dataset.gifPlaySrc = currentSrc;
    }

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    try {
      ctx.drawImage(image, 0, 0);
      image.dataset.detailAnimated = "true";
      image.dataset.gifPausedSrc = canvas.toDataURL("image/png");
      image.src = image.dataset.gifPausedSrc;
      wrapper?.setAttribute("data-gif-paused", "true");
      updateDetailGifPlayPauseButton(button, true);
    } catch {
    /* tainted canvas */
    }
  };

  capturePauseFrame();
}

export function toggleDetailGifPlayback(image: HTMLImageElement) {
  const wrapper = image.closest(".detail-image-wrapper");
  const paused = wrapper?.getAttribute("data-gif-paused") === "true";
  setDetailGifPaused(image, !paused);
}

function ensureAnimatedImageChrome(wrapper: HTMLElement, image: HTMLImageElement) {
  const animated = isAnimatedDetailImage(image);

  if (!animated) {
    wrapper
      .querySelectorAll(".detail-image-gif-toggle, .detail-image-gif-title")
      .forEach((node) => node.remove());
    wrapper.removeAttribute("data-gif-paused");
    delete image.dataset.gifPlaySrc;
    delete image.dataset.gifPausedSrc;
    return;
  }

  let toggle = wrapper.querySelector(".detail-image-gif-toggle");
  if (!(toggle instanceof HTMLButtonElement)) {
    toggle = createImageGifPlayPauseButton();
    wrapper.appendChild(toggle);
  } else {
    ensureDetailImageControlTooltip(
      toggle,
      "gif-toggle",
      wrapper.getAttribute("data-gif-paused") === "true"
        ? "Play GIF"
        : "Pause GIF",
    );
    updateDetailGifPlayPauseButton(
      toggle,
      wrapper.getAttribute("data-gif-paused") === "true",
    );
  }

  let title = wrapper.querySelector(".detail-image-gif-title");
  const displayName = getDetailImageDisplayName(image);
  if (!(title instanceof HTMLElement)) {
    title = createImageGifTitleLabel(displayName);
    wrapper.appendChild(title);
  } else {
    title.textContent = displayName;
  }

  if (!imageControlsPaintAboveResizeHandles(wrapper)) {
    wrapper.appendChild(toggle);
    wrapper.appendChild(title);
  }

  ensureDetailImageControlsToolbar(wrapper);
  syncDetailImageControlLayout(wrapper);
}

function imageControlsPaintAboveResizeHandles(wrapper: HTMLElement) {
  const handles = wrapper.querySelector(".detail-image-resize-handles");
  if (!handles) return true;

  return Array.from(
    wrapper.querySelectorAll(
      ".detail-image-controls-toolbar, .detail-image-delete, .detail-image-restore-original, .detail-image-crop, .detail-image-annotate, .detail-image-extract-text, .detail-image-gif-toggle, .detail-image-gif-title",
    ),
  ).every(
    (control) =>
      (handles.compareDocumentPosition(control) &
        Node.DOCUMENT_POSITION_FOLLOWING) !==
      0,
  );
}

function wrapImageWithControls(image: HTMLImageElement) {
  let wrapper = image.parentElement;

  if (!wrapper?.classList.contains("detail-image-wrapper")) {
    wrapper = document.createElement("div");
    wrapper.className = "detail-image-wrapper";
    image.replaceWith(wrapper);
    wrapper.appendChild(image);
  }

  prepareBlockImageWrapper(wrapper);

  ensureImageResizeHandles(wrapper);

  if (!wrapper.querySelector(".detail-image-delete")) {
    wrapper.appendChild(createImageDeleteButton());
  }

  if (!wrapper.querySelector(".detail-image-crop")) {
    wrapper.appendChild(createImageCropButton());
  }

  if (!wrapper.querySelector(".detail-image-annotate")) {
    wrapper.appendChild(createImageAnnotateButton());
  }

  if (!wrapper.querySelector(".detail-image-extract-text")) {
    wrapper.appendChild(createImageExtractTextButton());
  }

  const imageControls = wrapper.querySelectorAll(
    ".detail-image-delete, .detail-image-crop, .detail-image-annotate, .detail-image-extract-text",
  );
  imageControls.forEach((control) => {
    control.classList.add("task-detail-image-control-surface");
    if (!(control instanceof HTMLButtonElement)) {
      return;
    }
    if (control.classList.contains("detail-image-delete")) {
      ensureDetailImageControlTooltip(control, "delete", "Delete");
    } else if (control.classList.contains("detail-image-crop")) {
      ensureDetailImageControlTooltip(control, "crop", "Crop");
    } else if (control.classList.contains("detail-image-annotate")) {
      ensureDetailImageControlTooltip(control, "annotate", "Annotate");
    } else if (control.classList.contains("detail-image-extract-text")) {
      ensureDetailImageControlTooltip(
        control,
        "extract-text",
        "Transcribe/extract Text",
      );
    }
  });

  // Paint above the resize overlay (resize handles use z-index 2). Re-parenting
  // on every editor sync (e.g. mousemove) drops hover and blinks tooltips.
  if (!imageControlsPaintAboveResizeHandles(wrapper)) {
    const toolbar = wrapper.querySelector(
      ":scope > .detail-image-controls-toolbar",
    );
    if (toolbar instanceof HTMLElement) {
      wrapper.appendChild(toolbar);
    } else {
      Array.from(wrapper.children)
        .filter(
          (node): node is HTMLButtonElement =>
            node instanceof HTMLButtonElement &&
            (node.classList.contains("detail-image-delete") ||
              node.classList.contains("detail-image-restore-original") ||
              node.classList.contains("detail-image-crop") ||
              node.classList.contains("detail-image-annotate") ||
              node.classList.contains("detail-image-extract-text")),
        )
        .forEach((control) => wrapper.appendChild(control));
    }
  }

  ensureAnimatedImageChrome(wrapper, image);

  ensureDetailImageControlsToolbar(wrapper);
  syncDetailImageControlLayout(wrapper);

  return wrapper;
}

function prepareBlockImageWrapper(wrapper: HTMLElement) {
  wrapper.contentEditable = "false";
  wrapper.classList.add("detail-image-wrapper");
  if (
    wrapper.dataset.freePosition === "true" ||
    wrapper.hasAttribute("data-free-x") ||
    wrapper.hasAttribute("data-free-y")
  ) {
    prepareFloatedDetailImageWrapper(wrapper);
    return;
  }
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
  if (!inRow) {
    wrapper.style.marginTop = "";
  }
}

function isAnimatedDetailImageSrc(src: string) {
  return /\.gif(?:$|[?#])/i.test(src) || /image\/gif/i.test(src);
}

export function isAnimatedDetailImage(image: HTMLImageElement) {
  if (image.dataset.detailAnimated === "true") return true;

  const playSrc = image.dataset.gifPlaySrc ?? "";
  const src = image.currentSrc || image.getAttribute("src") || "";
  return isAnimatedDetailImageSrc(playSrc) || isAnimatedDetailImageSrc(src);
}

export function configureDetailImageElement(image: HTMLImageElement) {
  image.loading = "eager";
  image.decoding = "async";
  const playSrc = image.dataset.gifPlaySrc ?? "";
  const src = image.currentSrc || image.getAttribute("src") || "";
  if (isAnimatedDetailImageSrc(src) || isAnimatedDetailImageSrc(playSrc)) {
    image.dataset.detailAnimated = "true";
  } else if (!playSrc) {
    delete image.dataset.detailAnimated;
  }
}

export function refreshAnimatedDetailImages(root: ParentNode) {
  root.querySelectorAll("img.detail-image").forEach((node) => {
    if (!(node instanceof HTMLImageElement)) return;

    const wrapper = node.closest(".detail-image-wrapper");
    if (wrapper?.getAttribute("data-gif-paused") === "true") return;

    configureDetailImageElement(node);
    if (!isAnimatedDetailImage(node)) return;

    const attributeSrc = node.getAttribute("src") || "";
    const playSrc = node.dataset.gifPlaySrc;
    if (!isAnimatedDetailImageSrc(playSrc || attributeSrc)) return;

    const reloadSrc = playSrc || attributeSrc;
    if (!reloadSrc || reloadSrc.startsWith("data:")) return;

    node.src = "";
    node.src = reloadSrc;
  });
}

function createImageWrapper(src: string) {
  const image = document.createElement("img");
  image.src = src;
  image.alt = "Embedded image";
  image.className = "detail-image";
  image.draggable = false;
  configureDetailImageElement(image);

  const wrapper = document.createElement("div");
  wrapper.className = "detail-image-wrapper";
  wrapper.appendChild(image);
  ensureImageResizeHandles(wrapper);
  wrapper.appendChild(createImageDeleteButton());
  wrapper.appendChild(createImageCropButton());
  wrapper.appendChild(createImageAnnotateButton());
  prepareBlockImageWrapper(wrapper);
  ensureAnimatedImageChrome(wrapper, image);

  return wrapper;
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

export function placeCaretBelowWrapper(wrapper: HTMLElement) {
  ensureContentBelowWrapper(wrapper);

  const line = wrapper.parentElement;
  const selection = window.getSelection();
  if (!line || !selection) return;

  const range = document.createRange();
  range.setStartAfter(wrapper);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

/** Inserts plain text on new body line(s) directly below the image’s line (not beside a float). */
export function insertPlainTextBelowImageWrapper(
  editor: HTMLElement,
  wrapper: HTMLElement,
  plainText: string,
) {
  const line = wrapper.closest(`.${DETAIL_LINE_CLASS}`);
  if (!(line instanceof HTMLElement) || isTitleLine(editor, line)) {
    return false;
  }

  ensureBlockLines(editor);
  const parts = plainTextToPasteLineParts(plainText);
  if (parts.length === 0) return false;

  const firstLine = createLineFromPastePart(parts[0], line, editor);
  insertLineAfterLine(line, firstLine);

  let previousLine = firstLine;
  for (let index = 1; index < parts.length; index += 1) {
    const newLine = createLineFromPastePart(parts[index], line, editor);
    insertLineAfterLine(previousLine, newLine);
    previousLine = newLine;
  }

  editor.focus();
  placeCaretAtEndOfLine(previousLine);
  syncLineEmptyState(editor);
  return true;
}

/** Screen rect for the first body line where OCR text will be inserted below an image. */
export function getImageExtractTextInsertionLineRect(
  wrapper: HTMLElement,
): DOMRect {
  const imageLine = wrapper.closest(`.${DETAIL_LINE_CLASS}`);
  if (!(imageLine instanceof HTMLElement)) {
    return wrapper.getBoundingClientRect();
  }

  let nextLine = imageLine.nextElementSibling;
  while (
    nextLine &&
    !(nextLine instanceof HTMLElement && nextLine.classList.contains(DETAIL_LINE_CLASS))
  ) {
    nextLine = nextLine.nextElementSibling;
  }
  if (nextLine instanceof HTMLElement) {
    return nextLine.getBoundingClientRect();
  }

  const lineRect = imageLine.getBoundingClientRect();
  const editor = wrapper.closest(".task-details-editor");
  const editorStyle =
    editor instanceof HTMLElement ? window.getComputedStyle(editor) : null;
  const fontSize = editorStyle
    ? Number.parseFloat(editorStyle.fontSize) || 16
    : 16;
  const rawLineHeight = editorStyle
    ? Number.parseFloat(editorStyle.lineHeight)
    : Number.NaN;
  const lineHeight =
    Number.isFinite(rawLineHeight) && rawLineHeight > 4
      ? rawLineHeight
      : fontSize *
        Number.parseFloat(
          editorStyle?.getPropertyValue("--detail-line-height") || "1.7",
        );

  const width = Math.max(lineRect.width, wrapper.getBoundingClientRect().width);
  return new DOMRect(lineRect.left, lineRect.bottom, width, lineHeight);
}

function lineHasEditableTextBeforeNode(line: HTMLElement, node: ChildNode) {
  for (const child of line.childNodes) {
    if (child === node) break;

    if (child.nodeType === Node.TEXT_NODE) {
      if ((child.textContent ?? "").replace(/\u200B/g, "").trim()) {
        return true;
      }
      continue;
    }

    if (child instanceof HTMLBRElement) continue;

    if (
      child instanceof HTMLElement &&
      (child.classList.contains("detail-image-wrapper") ||
        child.classList.contains(DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS))
    ) {
      continue;
    }

    if ((child.textContent ?? "").replace(/\u200B/g, "").trim()) {
      return true;
    }
  }

  return false;
}

/** Ensures a caret can land before a block attachment (PDF preview, image row). */
export function ensureEditableContentBeforeAttachmentWrapper(wrapper: HTMLElement) {
  const line = wrapper.parentElement;
  if (!(line instanceof HTMLElement)) return;

  if (lineHasEditableTextBeforeNode(line, wrapper)) return;

  if (wrapper.previousSibling) return;

  wrapper.before(document.createElement("br"));
}

export function placeCaretBeforeAttachmentWrapper(wrapper: HTMLElement) {
  ensureEditableContentBeforeAttachmentWrapper(wrapper);

  const line = wrapper.parentElement;
  const selection = window.getSelection();
  if (!line || !selection) return;

  const range = document.createRange();
  const previous = wrapper.previousSibling;

  if (previous?.nodeType === Node.TEXT_NODE) {
    const length = previous.textContent?.length ?? 0;
    range.setStart(previous, length);
  } else if (previous instanceof HTMLElement) {
    range.setStartAfter(previous);
  } else {
    range.setStart(line, 0);
  }

  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * Ensures an empty text body line sits above a PDF/image attachment so the
 * user can type there after moving the attachment downward.
 */
export function ensureEmptyTextLineAboveAttachment(
  editor: HTMLElement,
  wrapper: HTMLElement,
  options?: { createIfMissing?: boolean },
): HTMLElement | null {
  const line = wrapper.closest(`.${DETAIL_LINE_CLASS}`);
  if (!(line instanceof HTMLElement)) return null;

  const index = getLineIndex(editor, line);
  if (index <= 0) return null;

  const previous = getLineElements(editor)[index - 1];
  if (
    previous &&
    !isTitleLine(editor, previous) &&
    isEmptyEditableBodyLine(editor, previous) &&
    !previous.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)
  ) {
    return previous;
  }

  if (options?.createIfMissing === false) {
    return null;
  }

  const emptyLine = createLineElement("<br>", "text");
  line.before(emptyLine);
  syncLineEmptyState(editor);
  return emptyLine;
}

function lineHasDraggableAttachmentBlock(line: HTMLElement): boolean {
  const wrapper = line.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR);
  return (
    wrapper instanceof HTMLElement &&
    isDetailDraggableAttachmentWrapper(wrapper)
  );
}

function isPointerOnAttachmentControlTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (isDetailImageControlPointerTarget(target)) {
    return true;
  }
  return Boolean(
    target.closest(
      "[data-resize], [data-pdf-preview-resize], .detail-pdf-preview-resize-handle",
    ),
  );
}

/**
 * Clicks in padding around block attachments (not the text band to the right of
 * a floated image) should not place a caret or insert a new body row.
 */
export function isPointerInEditorSurroundDeadZone(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
  eventTarget: EventTarget | null,
): boolean {
  if (isPointerOnAttachmentControlTarget(eventTarget)) {
    return false;
  }

  const floatedHit = isPointerInFloatedImageAsideBand(editor, clientX, clientY);
  if (floatedHit?.side === "right") {
    return false;
  }
  if (floatedHit) {
    return true;
  }

  const line = getLineElementAtPoint(editor, clientY);
  if (!line || isTitleLine(editor, line) || isCodeLine(line)) {
    return false;
  }

  const attachments = Array.from(
    line.querySelectorAll(DETAIL_DELETABLE_ATTACHMENT_SELECTOR),
  ).filter(
    (node): node is HTMLElement =>
      node instanceof HTMLElement && isDetailDraggableAttachmentWrapper(node),
  );

  if (
    !detailLineHasSelectableText(line) &&
    attachments.length > 0
  ) {
    const insideAttachment = attachments.some((wrapper) => {
      const rect = wrapper.getBoundingClientRect();
      return (
        clientX >= rect.left - 2 &&
        clientX <= rect.right + 2 &&
        clientY >= rect.top - 2 &&
        clientY <= rect.bottom + 2
      );
    });
    if (!insideAttachment) {
      const lineRect = line.getBoundingClientRect();
      const contentRight = getLineContentRightEdge(line);
      for (const wrapper of attachments) {
        if (!wrapper.classList.contains("detail-image-wrapper")) continue;
        if (wrapper.dataset.imageRow === "true") continue;
        const rect = wrapper.getBoundingClientRect();
        const inVerticalBand =
          clientY >= rect.top - 1 &&
          clientY <= Math.max(rect.bottom, lineRect.bottom) + 1;
        if (
          inVerticalBand &&
          clientX > rect.right + 1 &&
          clientX <= contentRight
        ) {
          return false;
        }
      }
    }
    return !insideAttachment;
  }

  for (const wrapper of attachments) {
    const lineRect = line.getBoundingClientRect();
    const wrapperRect = wrapper.getBoundingClientRect();
    if (
      clientX >= lineRect.left &&
      clientX <= lineRect.right &&
      clientY >= lineRect.top &&
      clientY < wrapperRect.top - 2
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Click in the empty band above a PDF preview or floated image (or on an empty
 * line left above it after a downward drag) places the caret so the user can
 * type there.
 */
export function tryPlaceCaretAboveAttachmentAtPoint(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): boolean {
  if (
    isPointerInEditorSurroundDeadZone(
      editor,
      clientX,
      clientY,
      document.elementFromPoint(clientX, clientY),
    )
  ) {
    return false;
  }

  const lineAtPoint = getLineElementAtPoint(editor, clientY);

  if (
    lineAtPoint &&
    getLineIndex(editor, lineAtPoint) > 0 &&
    isEmptyEditableBodyLine(editor, lineAtPoint)
  ) {
    const next = lineAtPoint.nextElementSibling;
    if (
      next instanceof HTMLElement &&
      next.classList.contains(DETAIL_LINE_CLASS) &&
      lineHasDraggableAttachmentBlock(next)
    ) {
      placeCaretInLine(lineAtPoint);
      return true;
    }
  }

  const line = lineAtPoint;
  if (!line || getLineIndex(editor, line) <= 0) return false;

  const wrapper = line.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR);
  if (
    !(wrapper instanceof HTMLElement) ||
    !isDetailDraggableAttachmentWrapper(wrapper)
  ) {
    return false;
  }

  const lineRect = line.getBoundingClientRect();
  const wrapperRect = wrapper.getBoundingClientRect();

  if (
    clientX < lineRect.left ||
    clientX > lineRect.right ||
    clientY < lineRect.top ||
    clientY >= wrapperRect.top - 2
  ) {
    return false;
  }

  const emptyLine = ensureEmptyTextLineAboveAttachment(editor, wrapper, {
    createIfMissing: false,
  });
  if (emptyLine) {
    wrapper.style.marginTop = "";
    placeCaretInLine(emptyLine);
    return true;
  }

  placeCaretBeforeAttachmentWrapper(wrapper);
  return true;
}

/** @deprecated Use {@link tryPlaceCaretAboveAttachmentAtPoint}. */
export const tryPlaceCaretAbovePdfPreviewAtPoint = tryPlaceCaretAboveAttachmentAtPoint;

/** Places the caret immediately after the image so typed text wraps beside it (floated left). */
export function placeCaretAfterImageWrapper(wrapper: HTMLElement) {
  const line = wrapper.parentElement;
  const selection = window.getSelection();
  if (!line || !selection) return;

  const range = document.createRange();
  range.setStartAfter(wrapper);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

function getLineContentRightEdge(line: HTMLElement) {
  const rect = line.getBoundingClientRect();
  const paddingRight = parseFloat(getComputedStyle(line).paddingRight) || 0;
  return rect.right - paddingRight;
}

type FloatedImageAsideHit = {
  line: HTMLElement;
  wrapper: HTMLElement;
  side: "left" | "right" | "below";
};

function isPointerInFloatedImageAsideBand(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): FloatedImageAsideHit | null {
  const line = getLineElementAtPoint(editor, clientY);
  if (!line || getLineIndex(editor, line) <= 0) return null;

  const contentRight = getLineContentRightEdge(line);
  const floatedWrappers = getLineImageWrappers(line).filter(
    (wrapper) => wrapper.dataset.imageRow !== "true",
  );
  if (floatedWrappers.length === 0) return null;

  const lineRect = line.getBoundingClientRect();

  for (const wrapper of floatedWrappers) {
    const rect = wrapper.getBoundingClientRect();
    const inVerticalBand =
      clientY >= rect.top - 1 &&
      clientY <= Math.max(rect.bottom, lineRect.bottom) + 1;

    if (!inVerticalBand) continue;

    if (
      clientX >= lineRect.left &&
      clientX < rect.left &&
      !lineHasEditableTextBeforeNode(line, wrapper)
    ) {
      return { line, wrapper, side: "left" };
    }

    const inBesideBand =
      clientX > rect.right + 1 && clientX <= contentRight;

    if (inBesideBand) return { line, wrapper, side: "right" };

    const inBelowBand =
      clientY > rect.bottom - 1 &&
      clientY <= lineRect.bottom + 1 &&
      clientX >= lineRect.left &&
      clientX <= rect.right + 1;

    if (inBelowBand) return { line, wrapper, side: "below" };
  }

  return null;
}

/** Image in a multi-image row immediately to the left of an empty beside click. */
function getImageRowBesideWrapperAtPoint(
  line: HTMLElement,
  clientX: number,
  clientY: number,
): HTMLElement | null {
  const contentRight = getLineContentRightEdge(line);
  if (clientX > contentRight) return null;

  let nearest: HTMLElement | null = null;
  let nearestRight = -Infinity;

  for (const wrapper of getLineImageWrappers(line)) {
    if (wrapper.dataset.imageRow !== "true") continue;

    const rect = wrapper.getBoundingClientRect();
    if (clientY < rect.top - 1 || clientY > rect.bottom + 1) continue;
    if (clientX <= rect.right + 1) continue;

    const next = wrapper.nextElementSibling;
    if (
      next instanceof HTMLElement &&
      next.classList.contains("detail-image-wrapper") &&
      clientX >= next.getBoundingClientRect().left - 1
    ) {
      continue;
    }

    if (rect.right > nearestRight) {
      nearestRight = rect.right;
      nearest = wrapper;
    }
  }

  return nearest;
}

/**
 * True when the pointer hit editable text (not chrome/attachments), so mousedown
 * should not run custom caret placement and should allow drag-to-select.
 */
function detailLineHasSelectableText(line: HTMLElement): boolean {
  if (isLineEmpty(line) || isCodeLine(line)) return false;

  const clone = line.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(
      ".detail-image-wrapper, .detail-file-attachment-wrapper",
    )
    .forEach((node) => {
      node.remove();
    });

  return Boolean(
    (clone.textContent ?? "").replace(/[\u200B\uFEFF\u00a0]/g, " ").trim(),
  );
}

function detailLineHasInlineTextColor(line: HTMLElement): boolean {
  for (const element of line.querySelectorAll("span[style], font[color]")) {
    if (!(element instanceof HTMLElement)) continue;
    if (element.style.color.trim() || element.getAttribute("color")?.trim()) {
      return true;
    }
  }

  return false;
}

function caretRangeFromClientPoint(
  clientX: number,
  clientY: number,
): Range | null {
  try {
    if (typeof document.caretRangeFromPoint === "function") {
      return document.caretRangeFromPoint(clientX, clientY);
    }

    const caretPosition = document.caretPositionFromPoint?.(clientX, clientY);
    if (!caretPosition) return null;

    const range = document.createRange();
    const { offsetNode, offset } = caretPosition;

    if (offsetNode.nodeType === Node.TEXT_NODE) {
      const maxOffset = (offsetNode.textContent ?? "").length;
      range.setStart(offsetNode, Math.min(Math.max(offset, 0), maxOffset));
    } else if (offsetNode.nodeType === Node.ELEMENT_NODE) {
      const maxOffset = offsetNode.childNodes.length;
      range.setStart(offsetNode, Math.min(Math.max(offset, 0), maxOffset));
    } else {
      return null;
    }

    range.collapse(true);
    return range;
  } catch {
    return null;
  }
}

function shouldPreferNativeTextSelectionOnLine(
  editor: HTMLElement,
  line: HTMLElement,
  clientX: number,
  clientY: number,
): boolean {
  if (!editor.contains(line) || isTitleLine(editor, line) || isCodeLine(line)) {
    return false;
  }

  if (isPointerInListLineMarkerBand(line, clientX, clientY)) {
    return false;
  }

  const target = document.elementFromPoint(clientX, clientY);
  if (!(target instanceof Node) || !line.contains(target)) {
    return false;
  }

  const attachmentRoot = target.closest(
    ".detail-image-wrapper, .detail-file-attachment-wrapper",
  );
  if (attachmentRoot) return false;

  return detailLineHasSelectableText(line);
}

export function shouldPreferNativeTextSelectionAtPoint(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): boolean {
  const lineAtPoint = getLineElementAtPoint(editor, clientY);
  if (
    lineAtPoint &&
    editor.contains(lineAtPoint) &&
    !isTitleLine(editor, lineAtPoint) &&
    !isCodeLine(lineAtPoint) &&
    shouldPlaceCaretAtLineEnd(lineAtPoint, clientX, clientY)
  ) {
    return true;
  }

  const caret = caretRangeFromClientPoint(clientX, clientY);
  if (!caret) {
    if (
      lineAtPoint &&
      shouldPreferNativeTextSelectionOnLine(
        editor,
        lineAtPoint,
        clientX,
        clientY,
      )
    ) {
      return true;
    }
    return false;
  }

  const line = getDetailLineFromNode(caret.startContainer, editor);
  if (!line || !editor.contains(line) || isTitleLine(editor, line)) return false;
  if (isCodeLine(line)) return false;

  const attachmentRoot =
    caret.startContainer instanceof Element
      ? caret.startContainer.closest(
          ".detail-image-wrapper, .detail-file-attachment-wrapper",
        )
      : caret.startContainer.parentElement?.closest(
          ".detail-image-wrapper, .detail-file-attachment-wrapper",
        );
  if (attachmentRoot) return false;

  if (caret.startContainer.nodeType === Node.TEXT_NODE) {
    const hasVisibleText = Boolean(
      (caret.startContainer.textContent ?? "")
        .replace(/[\u200B\uFEFF]/g, "")
        .length,
    );
    if (hasVisibleText) {
      return true;
    }

    if (
      detailLineHasInlineTextColor(line) &&
      detailLineHasSelectableText(line)
    ) {
      return true;
    }

    return false;
  }

  if (
    detailLineHasSelectableText(line) &&
    !line.querySelector(".detail-image-wrapper") &&
    line.contains(
      caret.startContainer instanceof Element
        ? caret.startContainer
        : caret.startContainer.parentElement,
    )
  ) {
    return true;
  }

  if (
    detailLineHasInlineTextColor(line) &&
    shouldPreferNativeTextSelectionOnLine(editor, line, clientX, clientY)
  ) {
    return true;
  }

  return false;
}

/** Selects a single task-detail image wrapper in the editor. */
export function selectDetailImageWrapper(wrapper: HTMLElement) {
  const selection = window.getSelection();
  if (!selection) return;

  try {
    const range = document.createRange();
    range.selectNode(wrapper);
    selection.removeAllRanges();
    selection.addRange(range);
  } catch {
    // Ignore detached wrappers.
  }
}

/**
 * Empty space beside/below a floated image: place the caret without blocking
 * native text selection when the pointer is on real text.
 */
export function tryPlaceCaretAsideFloatedImageAtPoint(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): boolean {
  const floatedHit = isPointerInFloatedImageAsideBand(editor, clientX, clientY);
  if (floatedHit) {
    if (floatedHit.side === "left") {
      placeCaretBeforeAttachmentWrapper(floatedHit.wrapper);
      return true;
    }

    if (floatedHit.side === "below") {
      placeCaretBelowWrapper(floatedHit.wrapper);
      return true;
    }

    return tryPlaceCaretBesideImageAtPoint(editor, clientX, clientY);
  }

  const line = getLineElementAtPoint(editor, clientY);
  if (!line || getLineIndex(editor, line) <= 0) return false;

  const rowBesideWrapper = getImageRowBesideWrapperAtPoint(
    line,
    clientX,
    clientY,
  );
  if (rowBesideWrapper) {
    placeCaretAfterImageWrapper(rowBesideWrapper);
    return true;
  }

  const lineRect = line.getBoundingClientRect();
  for (const wrapper of getLineImageWrappers(line)) {
    const rect = wrapper.getBoundingClientRect();
    if (
      clientX < rect.left &&
      clientY >= rect.top - 1 &&
      clientY <= rect.bottom + 1
    ) {
      placeCaretBeforeAttachmentWrapper(wrapper);
      return true;
    }

    const inBelowBand =
      clientY > rect.bottom - 1 &&
      clientY <= lineRect.bottom + 1 &&
      clientX >= lineRect.left &&
      clientX <= rect.right + 1;

    if (inBelowBand) {
      placeCaretBelowWrapper(wrapper);
      return true;
    }

    const contentRight = getLineContentRightEdge(line);
    const inBesideBand =
      wrapper.dataset.imageRow !== "true" &&
      clientX > rect.right + 1 &&
      clientX <= contentRight;
    const inVerticalBand =
      clientY >= rect.top - 1 &&
      clientY <= Math.max(rect.bottom, lineRect.bottom) + 1;
    if (inBesideBand && inVerticalBand) {
      placeCaretAfterImageWrapper(wrapper);
      return true;
    }
  }

  return false;
}

/**
 * True when mousedown should start a native drag-selection in text beside a
 * floated image (do not call `preventDefault` on the beside-caret handler).
 */
export function shouldAllowNativeTextSelectionBesideFloatedImage(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): boolean {
  const hit = isPointerInFloatedImageAsideBand(editor, clientX, clientY);
  if (!hit || hit.side === "below") return false;

  const caretFromPoint =
    typeof document.caretRangeFromPoint === "function"
      ? document.caretRangeFromPoint(clientX, clientY)
      : null;
  if (!caretFromPoint || !hit.line.contains(caretFromPoint.startContainer)) {
    return false;
  }

  if (
    hit.wrapper.contains(caretFromPoint.startContainer) ||
    (caretFromPoint.startContainer instanceof Element &&
      caretFromPoint.startContainer.closest(".detail-image-wrapper"))
  ) {
    return false;
  }

  if (caretFromPoint.startContainer.nodeType === Node.TEXT_NODE) {
    return true;
  }

  const lineClone = hit.line.cloneNode(true) as HTMLElement;
  lineClone.querySelectorAll(".detail-image-wrapper").forEach((node) => {
    node.remove();
  });
  const lineText = (lineClone.textContent ?? "")
    .replace(/\u200B|\u00a0/g, " ")
    .trim();
  if (lineText.length === 0) return false;

  const container =
    caretFromPoint.startContainer instanceof Element
      ? caretFromPoint.startContainer
      : caretFromPoint.startContainer.parentElement;
  if (!container || hit.wrapper.contains(container)) return false;
  if (container.tagName === "BR") return false;

  return hit.line.contains(container);
}

/**
 * When the pointer is in empty space beside a floated image, places the caret so
 * the user can type text that wraps beside the image.
 */
export function tryPlaceCaretBesideImageAtPoint(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): boolean {
  const hit = isPointerInFloatedImageAsideBand(editor, clientX, clientY);
  if (!hit) return false;

  const selection = window.getSelection();
  if (!selection) return false;

  if (hit.side === "left") {
    placeCaretBeforeAttachmentWrapper(hit.wrapper);
    return true;
  }

  if (hit.side === "below") {
    placeCaretBelowWrapper(hit.wrapper);
    return true;
  }

  const caretFromPoint =
    typeof document.caretRangeFromPoint === "function"
      ? document.caretRangeFromPoint(clientX, clientY)
      : null;

  if (
    caretFromPoint &&
    hit.line.contains(caretFromPoint.startContainer) &&
    !hit.wrapper.contains(caretFromPoint.startContainer)
  ) {
    selection.removeAllRanges();
    selection.addRange(caretFromPoint);
  } else {
    placeCaretAfterImageWrapper(hit.wrapper);
  }

  return true;
}

export function getDetailImageWrapperAtClientPoint(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): HTMLElement | null {
  const element = document.elementFromPoint(clientX, clientY);
  if (element instanceof HTMLElement) {
    const wrapper = element.closest(".detail-image-wrapper");
    if (wrapper instanceof HTMLElement && editor.contains(wrapper)) {
      return wrapper;
    }
  }

  for (const node of editor.querySelectorAll(".detail-image-wrapper")) {
    if (!(node instanceof HTMLElement)) continue;
    const rect = node.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return node;
    }
  }

  return null;
}

export function getDetailDraggableWrapperAtClientPoint(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): HTMLElement | null {
  const imageWrapper = getDetailImageWrapperAtClientPoint(
    editor,
    clientX,
    clientY,
  );
  if (imageWrapper) return imageWrapper;

  const element = document.elementFromPoint(clientX, clientY);
  if (element instanceof HTMLElement) {
    const pdfWrapper = element.closest(
      `.${DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS}`,
    );
    if (
      pdfWrapper instanceof HTMLElement &&
      editor.contains(pdfWrapper) &&
      isDetailPdfPreviewWrapper(pdfWrapper)
    ) {
      return pdfWrapper;
    }
  }

  for (const node of editor.querySelectorAll(
    `.${DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS}`,
  )) {
    if (!(node instanceof HTMLElement)) continue;
    if (!isDetailPdfPreviewWrapper(node)) continue;
    const rect = node.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return node;
    }
  }

  return null;
}

export function getDetailImageWrappersInRange(
  editor: HTMLElement,
  range: Range,
): HTMLElement[] {
  const wrappers: HTMLElement[] = [];

  for (const node of editor.querySelectorAll(".detail-image-wrapper")) {
    if (!(node instanceof HTMLElement)) continue;
    try {
      if (range.intersectsNode(node)) {
        wrappers.push(node);
      }
    } catch {
      // Ignore detached nodes.
    }
  }

  return wrappers;
}

export function rangeIntersectsDetailImageContent(
  editor: HTMLElement,
  range: Range,
): boolean {
  return getDetailImageWrappersInRange(editor, range).length > 0;
}

export function getDetailImageSelectionBoundaryPoint(
  wrapper: HTMLElement,
  edge: "before" | "after",
): { node: Node; offset: number } {
  const parent = wrapper.parentNode;
  if (!parent) {
    return { node: wrapper, offset: edge === "before" ? 0 : 1 };
  }

  const index = Array.prototype.indexOf.call(parent.childNodes, wrapper);
  if (index < 0) {
    return { node: parent, offset: 0 };
  }

  return {
    node: parent,
    offset: edge === "before" ? index : index + 1,
  };
}

function compareDocumentPositionToImageWrapper(
  node: Node,
  offset: number,
  wrapper: HTMLElement,
): number {
  const probe = document.createRange();
  probe.setStart(node, offset);
  probe.collapse(true);

  const wrapperRange = document.createRange();
  wrapperRange.selectNode(wrapper);

  return probe.compareBoundaryPoints(Range.START_TO_START, wrapperRange);
}

export function getDetailImageSelectionFocusPoint(
  wrapper: HTMLElement,
  anchor: { node: Node; offset: number },
): { node: Node; offset: number } {
  const edge =
    compareDocumentPositionToImageWrapper(anchor.node, anchor.offset, wrapper) <=
    0
      ? "after"
      : "before";
  return getDetailImageSelectionBoundaryPoint(wrapper, edge);
}

export function getDetailImageDragAnchorFromPointer(
  wrapper: HTMLElement,
  clientX: number,
): { node: Node; offset: number } {
  const rect = wrapper.getBoundingClientRect();
  const edge: "before" | "after" =
    clientX < rect.left + rect.width / 2 ? "before" : "after";
  return getDetailImageSelectionBoundaryPoint(wrapper, edge);
}

const DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS = "detail-file-attachment-wrapper";
const DETAIL_DELETABLE_ATTACHMENT_SELECTOR =
  ".detail-image-wrapper, .detail-file-attachment-wrapper";

export function isDetailPdfPreviewWrapper(wrapper: HTMLElement): boolean {
  return (
    wrapper.classList.contains(DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS) &&
    wrapper.querySelector(".detail-file-attachment-preview") !== null
  );
}

/** Images and in-editor PDF preview cards (not link-only PDF chips). */
export function isDetailDraggableAttachmentWrapper(wrapper: HTMLElement): boolean {
  if (wrapper.classList.contains("detail-image-wrapper")) {
    const image = wrapper.querySelector("img.detail-image");
    if (image instanceof HTMLImageElement) {
      return !isDetailPdfPreviewImage(image);
    }
    return true;
  }
  return isDetailPdfPreviewWrapper(wrapper);
}

export function getLineDraggableAttachmentWrappers(line: HTMLElement) {
  return getLineDeletableAttachmentWrappers(line).filter(
    isDetailDraggableAttachmentWrapper,
  );
}

export function getEditorDraggableAttachmentWrappers(editor: HTMLElement) {
  return Array.from(
    editor.querySelectorAll(DETAIL_DELETABLE_ATTACHMENT_SELECTOR),
  )
    .filter((element): element is HTMLElement => element instanceof HTMLElement)
    .filter(isDetailDraggableAttachmentWrapper);
}

function isDetailImageWrapper(node: Node | null): node is HTMLElement {
  return (
    node instanceof HTMLElement && node.classList.contains("detail-image-wrapper")
  );
}

function isDetailFileAttachmentWrapper(node: Node | null): node is HTMLElement {
  return (
    node instanceof HTMLElement &&
    node.classList.contains(DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS)
  );
}

function isDetailDeletableAttachmentWrapper(
  node: Node | null,
): node is HTMLElement {
  return isDetailImageWrapper(node) || isDetailFileAttachmentWrapper(node);
}

function detailImageWrapperInSubtree(node: Node): HTMLElement | null {
  if (isDetailImageWrapper(node)) {
    return node;
  }
  if (node instanceof HTMLElement) {
    const wrappers = node.querySelectorAll(".detail-image-wrapper");
    if (wrappers.length > 0) {
      return wrappers[wrappers.length - 1] as HTMLElement;
    }
  }
  return null;
}

function detailDeletableAttachmentWrapperInSubtree(
  node: Node,
): HTMLElement | null {
  if (isDetailDeletableAttachmentWrapper(node)) {
    return node;
  }
  if (node instanceof HTMLElement) {
    const wrappers = node.querySelectorAll(DETAIL_DELETABLE_ATTACHMENT_SELECTOR);
    if (wrappers.length > 0) {
      return wrappers[wrappers.length - 1] as HTMLElement;
    }
  }
  return null;
}

/** Nearest image wrapper in the editable content immediately before the caret. */
function getDetailImageWrapperBeforeCaretPosition(
  startContainer: Node,
  startOffset: number,
): HTMLElement | null {
  if (startContainer.nodeType === Node.ELEMENT_NODE && startOffset > 0) {
    const before = startContainer.childNodes[startOffset - 1];
    const hit = detailDeletableAttachmentWrapperInSubtree(before);
    if (hit) return hit;
  }

  if (startOffset !== 0) return null;

  let node: Node | null = startContainer;
  while (node) {
    const previous = node.previousSibling;
    if (previous) {
      const hit = detailDeletableAttachmentWrapperInSubtree(previous);
      if (hit) return hit;
    }

    const parent: Node | null = node.parentNode;
    if (!(parent instanceof HTMLElement)) break;
    if (parent.classList.contains(DETAIL_LINE_CLASS)) break;
    node = parent;
  }

  return null;
}

function isCaretAtStartOfLineContent(line: HTMLElement, range: Range) {
  const beforeCaret = document.createRange();
  try {
    beforeCaret.selectNodeContents(line);
    beforeCaret.setEnd(range.startContainer, range.startOffset);
  } catch {
    return false;
  }

  if (beforeCaret.toString().replace(/[\u200B\uFEFF]/g, "").trim() !== "") {
    return false;
  }

  return !beforeCaret
    .cloneContents()
    .querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR);
}

/**
 * Floated images on the line above can still wrap the current line; Backspace at
 * the start of this line deletes that image even though it lives in the previous row.
 * The same applies to block PDF/file attachments on an otherwise empty line above.
 */
function getFloatedImageWrapperFromPreviousLine(
  editor: HTMLElement,
  range: Range,
): HTMLElement | null {
  const line = lineElementForRangePoint(range.startContainer, editor);
  if (!line || !isCaretAtStartOfLineContent(line, range)) {
    return null;
  }

  const lines = getLineElements(editor);
  const lineIndex = lines.indexOf(line);
  if (lineIndex < 2) return null;

  const previousLine = lines[lineIndex - 1];
  if (isTitleLine(editor, previousLine)) return null;

  const previousWithoutAttachments = previousLine.cloneNode(true) as HTMLElement;
  previousWithoutAttachments
    .querySelectorAll(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)
    .forEach((wrapper) => wrapper.remove());
  if (
    (previousWithoutAttachments.textContent ?? "")
      .replace(/\u00a0|\u200B/g, " ")
      .trim() !== ""
  ) {
    return null;
  }

  const attachmentWrappers = getLineDeletableAttachmentWrappers(previousLine);
  const floatedWrappers = attachmentWrappers.filter((wrapper) => {
    if (wrapper.classList.contains(DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS)) {
      return true;
    }
    return wrapper.dataset.imageRow !== "true";
  });
  return floatedWrappers.length > 0
    ? floatedWrappers[floatedWrappers.length - 1]!
    : null;
}

export function getImageWrapperBeforeCollapsedCaret(
  editor: HTMLElement,
): HTMLElement | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed) return null;

  const range = selection.getRangeAt(0);
  if (!editor.contains(range.startContainer)) return null;

  const { startContainer, startOffset } = range;

  const adjacent = getDetailImageWrapperBeforeCaretPosition(
    startContainer,
    startOffset,
  );
  if (adjacent) return adjacent;

  const fromLine = getImageWrapperBeforeCaretInLine(editor, range);
  if (fromLine) return fromLine;

  const fromPrevious = getFloatedImageWrapperFromPreviousLine(editor, range);
  if (
    fromPrevious &&
    !fromPrevious.classList.contains("detail-image-wrapper")
  ) {
    return fromPrevious;
  }

  return null;
}

function getImageOnlyWrapperFromPreviousLine(
  editor: HTMLElement,
  range: Range,
): HTMLElement | null {
  const line = lineElementForRangePoint(range.startContainer, editor);
  if (!line || !isCaretAtStartOfLineContent(line, range)) {
    return null;
  }

  const lines = getLineElements(editor);
  const lineIndex = lines.indexOf(line);
  if (lineIndex < 2) return null;

  const previousLine = lines[lineIndex - 1];
  if (isTitleLine(editor, previousLine)) return null;

  const previousWithoutAttachments = previousLine.cloneNode(true) as HTMLElement;
  previousWithoutAttachments
    .querySelectorAll(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)
    .forEach((wrapper) => wrapper.remove());
  if (
    (previousWithoutAttachments.textContent ?? "")
      .replace(/\u00a0|\u200B/g, " ")
      .trim() !== ""
  ) {
    return null;
  }

  const imageWrappers = getLineImageWrappers(previousLine);
  return imageWrappers.length > 0
    ? imageWrappers[imageWrappers.length - 1]!
    : null;
}

/**
 * Backspace at the start of a line under an image-only row moves the caret
 * beside the image instead of opening delete (second Backspace there deletes).
 */
export function tryPlaceCaretAfterImageFromLineBelowOnBackspace(
  editor: HTMLElement,
): boolean {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed) return false;

  const range = selection.getRangeAt(0);
  if (!editor.contains(range.startContainer)) return false;

  const wrapper = getImageOnlyWrapperFromPreviousLine(editor, range);
  if (!wrapper) return false;

  placeCaretAfterImageWrapper(wrapper);
  return true;
}

export function getImageWrapperAfterCollapsedCaret(
  editor: HTMLElement,
): HTMLElement | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed) return null;

  const range = selection.getRangeAt(0);
  if (!editor.contains(range.startContainer)) return null;

  const { startContainer, startOffset } = range;

  if (startContainer.nodeType === Node.ELEMENT_NODE) {
    const after = startContainer.childNodes[startOffset];
    if (isDetailDeletableAttachmentWrapper(after)) {
      return after;
    }
  }

  const wrapper = getImageWrapperAfterCaretInLine(editor, range);
  return wrapper;
}

function lineElementForRangePoint(
  container: Node,
  editor: HTMLElement,
): HTMLElement | null {
  const line =
    (container instanceof Element
      ? container.closest(`.${DETAIL_LINE_CLASS}`)
      : container.parentElement?.closest(`.${DETAIL_LINE_CLASS}`)) ?? null;
  if (!(line instanceof HTMLElement) || !editor.contains(line)) {
    return null;
  }
  return line;
}

function rangeContentIsWhitespaceAndImagesOnly(fragment: DocumentFragment) {
  const text =
    fragment.textContent
      ?.replace(/\u00a0/g, " ")
      .replace(/[\u200B\uFEFF]/g, "")
      .replace(/\s/g, "") ?? "";
  return (
    text === "" &&
    fragment.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR) !== null
  );
}

function getImageWrapperBeforeCaretInLine(
  editor: HTMLElement,
  range: Range,
): HTMLElement | null {
  const line = lineElementForRangePoint(range.startContainer, editor);
  if (!line) return null;

  const beforeCaret = document.createRange();
  try {
    beforeCaret.setStart(line, 0);
    beforeCaret.setEnd(range.startContainer, range.startOffset);
  } catch {
    return null;
  }

  if (!rangeContentIsWhitespaceAndImagesOnly(beforeCaret.cloneContents())) {
    return null;
  }

  const wrappers = getLineDeletableAttachmentWrappers(line).filter((wrapper) =>
    beforeCaret.intersectsNode(wrapper),
  );
  return wrappers.length > 0 ? wrappers[wrappers.length - 1]! : null;
}

function getImageWrapperAfterCaretInLine(
  editor: HTMLElement,
  range: Range,
): HTMLElement | null {
  const line = lineElementForRangePoint(range.startContainer, editor);
  if (!line) return null;

  const afterCaret = document.createRange();
  try {
    afterCaret.setStart(range.startContainer, range.startOffset);
    afterCaret.setEnd(line, line.childNodes.length);
  } catch {
    return null;
  }

  if (!rangeContentIsWhitespaceAndImagesOnly(afterCaret.cloneContents())) {
    return null;
  }

  const wrappers = getLineDeletableAttachmentWrappers(line).filter((wrapper) =>
    afterCaret.intersectsNode(wrapper),
  );
  return wrappers.length > 0 ? wrappers[0]! : null;
}

/** Wrappers that Backspace would remove (selected images or image directly before caret). */
export function getImageWrappersForBackspaceDelete(
  editor: HTMLElement,
): HTMLElement[] {
  const selected = getImageOnlySelectionWrappers(editor);
  if (selected.length > 0) {
    return selected;
  }

  const wrapper = getImageWrapperBeforeCollapsedCaret(editor);
  return wrapper ? [wrapper] : [];
}

/** Wrappers that Delete would remove (selected images or image directly after caret). */
export function getImageWrappersForDeleteKeyDelete(
  editor: HTMLElement,
): HTMLElement[] {
  const selected = getImageOnlySelectionWrappers(editor);
  if (selected.length > 0) {
    return selected;
  }

  const wrapper = getImageWrapperAfterCollapsedCaret(editor);
  return wrapper ? [wrapper] : [];
}

export function rangeIsAttachmentOnlySelection(
  editor: HTMLElement,
  range: Range,
): boolean {
  if (range.collapsed || !editor.contains(range.commonAncestorContainer)) {
    return false;
  }

  const wrappers = Array.from(
    editor.querySelectorAll(DETAIL_DELETABLE_ATTACHMENT_SELECTOR),
  ).filter(
    (node): node is HTMLElement =>
      node instanceof HTMLElement && range.intersectsNode(node),
  );

  if (wrappers.length === 0) return false;

  const fragment = range.cloneContents();
  fragment
    .querySelectorAll(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)
    .forEach((node) => node.remove());
  const text =
    fragment.textContent
      ?.replace(/\u00a0/g, " ")
      .replace(/\u200B/g, "")
      .trim() ?? "";
  if (text !== "") return false;

  for (const node of Array.from(fragment.querySelectorAll("*"))) {
    if (!(node instanceof HTMLElement)) continue;
    if (node.closest(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)) continue;
    if (node.tagName === "BR") continue;
    return false;
  }

  return true;
}

export function getImageOnlySelectionWrappers(
  editor: HTMLElement,
): HTMLElement[] {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return [];

  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return [];
  if (!rangeIsAttachmentOnlySelection(editor, range)) return [];

  const intersecting = Array.from(
    editor.querySelectorAll(DETAIL_DELETABLE_ATTACHMENT_SELECTOR),
  ).filter(
    (node): node is HTMLElement =>
      node instanceof HTMLElement && range.intersectsNode(node),
  );

  return intersecting.filter(
    (wrapper) =>
      !intersecting.some(
        (other) => other !== wrapper && other.contains(wrapper),
      ),
  );
}

function getLineDeletableAttachmentWrappers(line: HTMLElement) {
  return Array.from(
    line.querySelectorAll(DETAIL_DELETABLE_ATTACHMENT_SELECTOR),
  ).filter((element): element is HTMLElement => element instanceof HTMLElement);
}

function insertImageWrapperIntoLine(
  editor: HTMLElement,
  line: HTMLElement,
  wrapper: HTMLElement,
) {
  prepareBlockImageWrapper(wrapper);

  const selection = window.getSelection();
  const range =
    selection && selection.rangeCount > 0
      ? selection.getRangeAt(0)
      : null;

  if (range && line.contains(range.startContainer)) {
    range.deleteContents();
    range.insertNode(wrapper);
  } else {
    line.appendChild(wrapper);
  }

  placeCaretBelowWrapper(wrapper);
  editor.focus();
}

function migrateLegacyImageLine(line: HTMLElement) {
  if (line.dataset.lineType !== "image") return;

  delete line.dataset.lineType;
  line.removeAttribute("contenteditable");

  const wrapper = line.querySelector(".detail-image-wrapper");
  if (wrapper instanceof HTMLElement) {
    prepareBlockImageWrapper(wrapper);
    ensureContentBelowWrapper(wrapper);
  }
}

function lineHasContentBesideWrapper(
  line: HTMLElement,
  wrapper: HTMLElement,
  side: "before" | "after",
) {
  const range = document.createRange();

  if (side === "before") {
    range.setStart(line, 0);
    range.setEndBefore(wrapper);
  } else {
    range.setStartAfter(wrapper);
    range.setEnd(line, line.childNodes.length);
  }

  const fragment = range.cloneContents();
  if (fragment.querySelector("img")) return true;

  return Boolean(
    (fragment.textContent ?? "").replace(/\u00a0|\u200B/g, " ").trim(),
  );
}

/**
 * Whether dropping `wrapper` into line slot `slotIndex` (the gap before
 * `lines[slotIndex]`, or after the last line) would actually move it.
 * Images live inside a line next to their trailing `<br>`, so slots adjacent
 * to a line that holds only the image are no-ops.
 */
export function canMoveImageWrapperToLineSlot(
  editor: HTMLElement,
  wrapper: HTMLElement,
  slotIndex: number,
) {
  const sourceLine = wrapper.closest(`.${DETAIL_LINE_CLASS}`);
  if (!(sourceLine instanceof HTMLElement)) return false;

  const lines = getLineElements(editor);
  const sourceIndex = lines.indexOf(sourceLine);
  if (sourceIndex <= 0) return false;

  const slot = Math.max(1, Math.min(lines.length, slotIndex));

  if (slot === sourceIndex) {
    return lineHasContentBesideWrapper(sourceLine, wrapper, "before");
  }

  if (slot === sourceIndex + 1) {
    return lineHasContentBesideWrapper(sourceLine, wrapper, "after");
  }

  return true;
}

/**
 * Moves an image into its own new line at `slotIndex`, leaving any text that
 * shared its old line behind (the old line is removed if only the image was
 * in it).
 */
export function moveImageWrapperToLineSlot(
  editor: HTMLElement,
  wrapper: HTMLElement,
  slotIndex: number,
) {
  if (!canMoveImageWrapperToLineSlot(editor, wrapper, slotIndex)) {
    return false;
  }

  const sourceLine = wrapper.closest(`.${DETAIL_LINE_CLASS}`);
  if (!(sourceLine instanceof HTMLElement)) return false;

  const lines = getLineElements(editor);
  const sourceIndex = lines.indexOf(sourceLine);
  const slot = Math.max(1, Math.min(lines.length, slotIndex));
  const anchorLine = slot >= lines.length ? null : lines[slot];
  const movingAttachmentDown = slot > sourceIndex;

  wrapper.remove();

  const sourceIsRemovable =
    getLineDraggableAttachmentWrappers(sourceLine).length === 0 &&
    isLineEmpty(sourceLine) &&
    !sourceLine.dataset.lineType;

  const newLine = createLineElement("", "text");
  newLine.appendChild(wrapper);
  ensureContentBelowWrapper(wrapper);

  if (anchorLine) {
    anchorLine.before(newLine);
  } else {
    editor.appendChild(newLine);
  }

  if (sourceIsRemovable && movingAttachmentDown) {
    // Keep the vacated line so the user can type above the moved attachment.
    if (!sourceLine.firstChild) {
      sourceLine.appendChild(document.createElement("br"));
    }
  } else if (sourceIsRemovable) {
    sourceLine.remove();
  } else {
    if (!sourceLine.firstChild) {
      sourceLine.appendChild(document.createElement("br"));
    }
    syncImageRowLayout(sourceLine);
  }

  syncImageRowLayout(newLine);
  syncLineEmptyState(editor);
  if (movingAttachmentDown) {
    const emptyAbove = ensureEmptyTextLineAboveAttachment(editor, wrapper);
    if (emptyAbove) {
      placeCaretInLine(emptyAbove);
    } else {
      placeCaretBelowWrapper(wrapper);
    }
  } else {
    placeCaretBelowWrapper(wrapper);
  }
  editor.focus();

  return true;
}

export function getLineImageWrappers(line: HTMLElement) {
  return Array.from(line.querySelectorAll(".detail-image-wrapper")).filter(
    (element): element is HTMLElement => element instanceof HTMLElement,
  );
}

/** Free-positioned images and in-editor PDF preview cards on a line. */
export function getLineCanvasWrappers(line: HTMLElement) {
  const wrappers = getLineImageWrappers(line);
  for (const element of line.querySelectorAll(
    `.${DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS}`,
  )) {
    if (
      element instanceof HTMLElement &&
      isDetailPdfPreviewWrapper(element) &&
      !wrappers.includes(element)
    ) {
      wrappers.push(element);
    }
  }
  return wrappers;
}

function hasTextContentAfterWrapper(wrapper: HTMLElement) {
  let node = wrapper.nextSibling;

  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if ((node.textContent ?? "").replace(/\u200B/g, "").trim()) return true;
    } else if (
      node instanceof HTMLElement &&
      node.tagName !== "BR" &&
      !node.classList.contains("detail-image-wrapper") &&
      !node.classList.contains(DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS)
    ) {
      return true;
    }
    node = node.nextSibling;
  }

  return false;
}

/**
 * When the pointer is in the empty space between two neighbouring images
 * (stacked above each other, or side by side in a row), returns the image
 * the caret should be placed after so it sits between them.
 */
export function getImageGapCaretWrapper(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): HTMLElement | null {
  const wrappers = Array.from(
    editor.querySelectorAll(".detail-image-wrapper"),
  ).filter((element): element is HTMLElement => element instanceof HTMLElement);
  if (wrappers.length < 2) return null;

  const lines = getLineElements(editor);

  for (let index = 0; index < wrappers.length - 1; index += 1) {
    const first = wrappers[index];
    const second = wrappers[index + 1];
    const lineA = first.closest(".detail-line");
    const lineB = second.closest(".detail-line");
    if (!(lineA instanceof HTMLElement) || !(lineB instanceof HTMLElement)) {
      continue;
    }

    const firstRect = first.getBoundingClientRect();
    const secondRect = second.getBoundingClientRect();

    const isSideBySide =
      secondRect.top < firstRect.bottom && firstRect.top < secondRect.bottom;

    if (isSideBySide) {
      if (
        lineA === lineB &&
        clientX > firstRect.right &&
        clientX < secondRect.left &&
        clientY >= Math.min(firstRect.top, secondRect.top) &&
        clientY <= Math.max(firstRect.bottom, secondRect.bottom)
      ) {
        return first;
      }
      continue;
    }

    if (clientY <= firstRect.bottom || clientY >= secondRect.top) continue;
    if (hasTextContentAfterWrapper(first)) continue;
    if (lines.indexOf(lineB) - lines.indexOf(lineA) > 1) continue;

    return first;
  }

  return null;
}

/**
 * Lines holding several images lay them out side by side (inline-block);
 * a line with a single image falls back to the regular block layout.
 */
export function syncImageRowLayout(line: HTMLElement) {
  const wrappers = getLineImageWrappers(line);
  const isRow = wrappers.length > 1;

  for (const [index, wrapper] of wrappers.entries()) {
    if (isRow) {
      wrapper.dataset.imageRow = "true";
      if (index < wrappers.length - 1) {
        wrapper.style.marginRight = "0.35rem";
      } else {
        wrapper.style.removeProperty("margin-right");
      }
    } else {
      delete wrapper.dataset.imageRow;
      wrapper.style.removeProperty("margin-right");
    }
    prepareBlockImageWrapper(wrapper);
    syncDetailImageControlLayout(wrapper);
  }

  if (isRow) {
    const lastWrapper = wrappers[wrappers.length - 1];
    const next = lastWrapper.nextSibling;
    if (next && !(next instanceof HTMLBRElement)) {
      lastWrapper.after(document.createElement("br"));
    }
  }
}

/**
 * Moves an image into `line` next to the images already there, before
 * `beforeWrapper` (or after the last image in the line when null).
 */
export function moveImageWrapperIntoImageRow(
  editor: HTMLElement,
  wrapper: HTMLElement,
  line: HTMLElement,
  beforeWrapper: HTMLElement | null,
) {
  const sourceLine = wrapper.closest(`.${DETAIL_LINE_CLASS}`);
  if (!(sourceLine instanceof HTMLElement)) return false;

  const rowWrappers = getLineImageWrappers(line).filter(
    (element) => element !== wrapper,
  );
  if (rowWrappers.length === 0) return false;

  wrapper.remove();
  if (beforeWrapper) {
    beforeWrapper.before(wrapper);
  } else {
    rowWrappers[rowWrappers.length - 1].after(wrapper);
  }

  if (sourceLine !== line) {
    const sourceIsRemovable =
      getLineDraggableAttachmentWrappers(sourceLine).length === 0 &&
      isLineEmpty(sourceLine) &&
      !sourceLine.dataset.lineType;

    if (sourceIsRemovable) {
      sourceLine.remove();
    } else {
      if (!sourceLine.firstChild) {
        sourceLine.appendChild(document.createElement("br"));
      }
      syncImageRowLayout(sourceLine);
    }
  }

  syncImageRowLayout(line);
  syncLineEmptyState(editor);

  const lineWrappers = getLineImageWrappers(line);
  placeCaretBelowWrapper(lineWrappers[lineWrappers.length - 1]);
  editor.focus();

  return true;
}

export function removeImageWrapper(editor: HTMLElement, wrapper: HTMLElement) {
  ensureBlockLines(editor);

  const line = wrapper.closest(`.${DETAIL_LINE_CLASS}`);
  if (!(line instanceof HTMLElement) || getLineIndex(editor, line) <= 0) {
    return false;
  }

  wrapper.remove();
  ensureTitleLine(editor);
  syncLineEmptyState(editor);
  placeCaretInLine(line);
  editor.focus();

  return true;
}

const CLIPBOARD_REVEAL_ATTR = "data-clipboard-reveal";

function startClipboardRevealAnimation(wrapper: HTMLElement) {
  const image = wrapper.querySelector("img.detail-image");
  if (!(image instanceof HTMLImageElement)) {
    return;
  }

  if (isAnimatedDetailImageSrc(image.currentSrc || image.getAttribute("src") || "")) {
    return;
  }

  wrapper.setAttribute(CLIPBOARD_REVEAL_ATTR, "true");

  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    wrapper.removeAttribute(CLIPBOARD_REVEAL_ATTR);
    image.removeEventListener("animationend", cleanup);
  };

  image.addEventListener("animationend", cleanup);
  window.setTimeout(cleanup, 650);
}

function layoutPdfPreviewImage(
  previewHost: HTMLElement,
  image: HTMLImageElement,
) {
  const apply = () => {
    const naturalWidth = image.naturalWidth;
    const naturalHeight = image.naturalHeight;
    if (naturalWidth <= 0 || naturalHeight <= 0) return;

    const displayHeight = readPdfPreviewDisplayHeight(image);
    applyPdfPreviewDisplaySize(image, displayHeight);

    previewHost.style.width = "fit-content";
    previewHost.style.maxWidth = "100%";
  };

  if (image.complete && image.naturalWidth > 0) {
    apply();
    return;
  }

  image.addEventListener("load", apply, { once: true });
}

function appendPdfAttachmentPreview(
  wrapper: HTMLElement,
  displayName: string,
  previewUrl: string,
) {
  const previewHost = document.createElement("div");
  previewHost.className = "detail-file-attachment-preview";
  previewHost.setAttribute("role", "button");
  previewHost.setAttribute("tabindex", "-1");
  previewHost.setAttribute(
    "aria-label",
    `Open ${displayName} (PDF preview)`,
  );

  const image = document.createElement("img");
  image.className = "detail-file-attachment-preview-image";
  image.src = previewUrl;
  image.alt = `Preview of ${displayName}`;
  image.draggable = false;
  image.loading = "lazy";

  const label = document.createElement("span");
  label.className = "detail-file-attachment-preview-name";
  label.textContent = displayName;
  label.setAttribute("aria-hidden", "true");

  previewHost.append(image, label);
  wrapper.appendChild(previewHost);
  layoutPdfPreviewImage(previewHost, image);
  ensurePdfPreviewResizeHandle(previewHost);
  syncPdfAttachmentLinkVisibility(wrapper);
}

function prepareBlockPdfAttachmentWrapper(wrapper: HTMLElement) {
  wrapper.contentEditable = "false";
  if (
    wrapper.dataset.freePosition === "true" ||
    wrapper.hasAttribute("data-free-x") ||
    wrapper.hasAttribute("data-free-y")
  ) {
    prepareFloatedDetailAttachmentWrapper(wrapper);
    return;
  }
  wrapper.style.removeProperty("position");
  wrapper.style.removeProperty("left");
  wrapper.style.removeProperty("top");
  if (!wrapper.style.float) {
    wrapper.style.float = "left";
    wrapper.style.clear = "none";
    wrapper.style.marginRight = "0.75rem";
  }
  wrapper.style.marginTop = "";
}

function syncPdfAttachmentLinkVisibility(wrapper: HTMLElement) {
  const previewHost = wrapper.querySelector(".detail-file-attachment-preview");
  const link = wrapper.querySelector("a.detail-file-attachment");
  const hasPreview = previewHost instanceof HTMLElement;

  wrapper.classList.toggle(
    "detail-file-attachment-wrapper--has-preview",
    hasPreview,
  );

  if (!(link instanceof HTMLElement)) return;

  if (hasPreview) {
    link.hidden = true;
    link.setAttribute("aria-hidden", "true");
  } else {
    link.hidden = false;
    link.removeAttribute("aria-hidden");
  }
}

function upgradeLegacyPdfPreviewAnchor(preview: HTMLElement) {
  if (!(preview instanceof HTMLAnchorElement)) return preview;

  const previewHost = document.createElement("div");
  previewHost.className = preview.className;
  previewHost.setAttribute("role", "button");
  previewHost.setAttribute("tabindex", "-1");
  const ariaLabel =
    preview.getAttribute("aria-label")?.trim() ||
    "Open PDF preview";
  previewHost.setAttribute("aria-label", ariaLabel);
  while (preview.firstChild) {
    previewHost.appendChild(preview.firstChild);
  }
  preview.replaceWith(previewHost);
  return previewHost;
}

/**
 * Image normalization used to treat only the first <img> on a line as an
 * editor image. That put crop / annotate / delete on the first PDF preview
 * and left every later preview without them. Keep preview images in the
 * file card and attach the same controls on the file wrapper instead.
 */
function clearPdfPreviewLayoutStyles(
  wrapper: HTMLElement,
  previewHost: HTMLElement,
  image: HTMLImageElement,
) {
  wrapper.style.removeProperty("width");
  wrapper.style.removeProperty("max-width");
  wrapper.style.removeProperty("min-width");
  wrapper.style.removeProperty("float");
  wrapper.style.removeProperty("display");
  wrapper.style.removeProperty("clear");

  previewHost.style.removeProperty("width");
  previewHost.style.removeProperty("max-width");
  previewHost.style.removeProperty("min-width");
  previewHost.style.removeProperty("height");

  image.style.removeProperty("width");
  image.style.removeProperty("height");
  image.style.removeProperty("max-width");
  image.style.removeProperty("min-width");
  image.style.removeProperty("aspect-ratio");
  image.style.removeProperty("float");
  image.style.removeProperty("display");

  wrapper.style.width = "fit-content";
  wrapper.style.maxWidth = "100%";
  previewHost.style.boxSizing = "border-box";
}

function restorePdfPreviewImage(
  wrapper: HTMLElement,
  preview: HTMLElement,
) {
  const image = preview.querySelector("img");
  if (!(image instanceof HTMLImageElement)) return;

  const inner = image.parentElement;
  if (
    inner instanceof HTMLElement &&
    inner.classList.contains("detail-image-wrapper") &&
    preview.contains(inner)
  ) {
    inner.replaceWith(image);
  }

  image.classList.add("detail-file-attachment-preview-image");
  image.classList.remove("detail-image");
  image.draggable = false;
  clearPdfPreviewLayoutStyles(wrapper, preview, image);
  layoutPdfPreviewImage(preview, image);
}

function stripNestedPdfPreviewChrome(preview: HTMLElement) {
  preview
    .querySelectorAll(
      ".detail-image-delete, .detail-image-restore-original, .detail-image-crop, .detail-image-annotate, .detail-image-extract-text, .detail-image-gif-toggle, .detail-image-gif-title, .detail-image-resize-handles, .detail-pdf-preview-resize-handle",
    )
    .forEach((node) => node.remove());
}

function ensurePdfPreviewControls(wrapper: HTMLElement) {
  // Strip image-only controls that may linger from legacy HTML. Include toolbar
  // children — controls are moved under `.detail-image-controls-toolbar`.
  wrapper
    .querySelectorAll(
      ":scope > .detail-image-crop:not(.detail-pdf-open-tab), :scope > .detail-image-annotate, :scope > .detail-image-controls-toolbar > .detail-image-crop:not(.detail-pdf-open-tab), :scope > .detail-image-controls-toolbar > .detail-image-annotate",
    )
    .forEach((node) => node.remove());

  const toolbar = wrapper.querySelector(":scope > .detail-image-controls-toolbar");

  const ensure = (
    className: string,
    create: () => HTMLButtonElement,
  ) => {
    // Buttons live in the toolbar after the first pass. Only querying `:scope >`
    // recreated a new control on every normalize and tiled delete icons over the PDF.
    const matches = Array.from(wrapper.querySelectorAll(`.${className}`)).filter(
      (node): node is HTMLButtonElement => node instanceof HTMLButtonElement,
    );
    const button = matches[0] ?? create();
    matches.slice(1).forEach((node) => node.remove());

    button.classList.add("task-detail-image-control-surface");
    if (className === "detail-image-delete") {
      button.setAttribute("aria-label", "Delete PDF");
      ensureDetailImageControlTooltip(button, "delete", "Delete PDF");
    } else if (className === "detail-pdf-open-tab") {
      button.setAttribute("aria-label", "Open PDF in new tab");
      ensureDetailImageControlTooltip(button, "pdf-open-tab", "Open in new tab");
    } else if (className === "detail-pdf-annotate") {
      button.setAttribute("aria-label", "Annotate PDF");
      ensureDetailImageControlTooltip(button, "pdf-annotate", "Annotate PDF");
    } else if (className === "detail-image-extract-text") {
      button.setAttribute("aria-label", "Extract text from PDF");
      ensureDetailImageControlTooltip(
        button,
        "extract-text",
        "Transcribe/extract Text",
      );
    } else if (className === "detail-pdf-download") {
      button.setAttribute("aria-label", "Download PDF");
      ensureDetailImageControlTooltip(button, "pdf-download", "Download PDF");
    }

    const parent = button.parentElement;
    if (parent !== wrapper && parent !== toolbar) {
      wrapper.appendChild(button);
    }
  };

  ensure("detail-image-delete", createImageDeleteButton);
  ensure("detail-image-extract-text", createImageExtractTextButton);
  ensure("detail-pdf-annotate", createPdfAnnotateButton);
  ensure("detail-pdf-download", createPdfDownloadButton);
  ensure("detail-pdf-open-tab", createPdfOpenInNewTabButton);

  ensurePdfPreviewControlsToolbar(wrapper);

  const previewHost = wrapper.querySelector(".detail-file-attachment-preview");
  if (previewHost instanceof HTMLElement) {
    ensurePdfPreviewResizeHandle(previewHost);
  }
}

function createPdfAttachmentWrapper(
  url: string,
  displayName: string,
  previewUrl?: string,
) {
  const wrapper = document.createElement("div");
  wrapper.className = "detail-file-attachment-wrapper";
  wrapper.setAttribute("contenteditable", "false");

  const link = document.createElement("a");
  link.className = "detail-file-attachment";
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.setAttribute("data-detail-file", "pdf");
  link.setAttribute("data-detail-file-name", displayName);
  if (previewUrl) {
    link.setAttribute("data-detail-file-preview", previewUrl);
  }

  const icon = document.createElement("span");
  icon.className = "detail-file-attachment-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "PDF";

  const name = document.createElement("span");
  name.className = "detail-file-attachment-name";
  name.textContent = displayName;

  link.append(icon, name);

  wrapper.appendChild(link);

  if (previewUrl) {
    appendPdfAttachmentPreview(wrapper, displayName, previewUrl);
  } else {
    syncPdfAttachmentLinkVisibility(wrapper);
  }

  return wrapper;
}

function migrateLegacyInlinePdfAttachments(editor: HTMLElement) {
  editor.querySelectorAll("a.detail-file-attachment").forEach((node) => {
    if (!(node instanceof HTMLAnchorElement)) return;
    if (node.closest(".detail-file-attachment-wrapper")) return;

    const previewImage = node.querySelector(
      "img.detail-file-attachment-preview-image",
    );
    const previewUrl =
      node.getAttribute("data-detail-file-preview")?.trim() ||
      (previewImage instanceof HTMLImageElement
        ? (previewImage.getAttribute("src")?.trim() ?? "")
        : "");
    if (!previewUrl) return;

    const href = node.getAttribute("href")?.trim();
    if (!href) return;

    const displayName =
      node.getAttribute("data-detail-file-name")?.trim() ||
      node.querySelector(".detail-file-attachment-name")?.textContent?.trim() ||
      "document.pdf";

    const wrapper = createPdfAttachmentWrapper(href, displayName, previewUrl);
    node.replaceWith(wrapper);
  });
}

export function repairPdfAttachmentPreviews(editor: HTMLElement) {
  normalizePdfAttachmentPreviews(editor);
}

function normalizePdfAttachmentPreviews(editor: HTMLElement) {
  migrateLegacyInlinePdfAttachments(editor);

  editor
    .querySelectorAll(".detail-file-attachment-wrapper")
    .forEach((wrapper) => {
      if (!(wrapper instanceof HTMLElement)) return;

      const link = wrapper.querySelector("a.detail-file-attachment");
      if (!(link instanceof HTMLAnchorElement)) return;

      const previewUrl = link.getAttribute("data-detail-file-preview")?.trim();
      const displayName =
        link.getAttribute("data-detail-file-name")?.trim() || "document.pdf";

      let previewHost = wrapper.querySelector(".detail-file-attachment-preview");
      if (!(previewHost instanceof HTMLElement)) {
        if (!previewUrl) return;
        appendPdfAttachmentPreview(wrapper, displayName, previewUrl);
        previewHost = wrapper.querySelector(".detail-file-attachment-preview");
      }

      if (!(previewHost instanceof HTMLElement)) return;

      if (previewUrl) {
        const previewImage = previewHost.querySelector("img");
        if (previewImage instanceof HTMLImageElement) {
          const currentSrc = previewImage.getAttribute("src")?.trim() ?? "";
          if (!currentSrc || currentSrc !== previewUrl) {
            previewImage.src = previewUrl;
          }
        }
      }

      const normalizedPreviewHost = upgradeLegacyPdfPreviewAnchor(previewHost);
      let label = normalizedPreviewHost.querySelector(
        ".detail-file-attachment-preview-name",
      );
      if (!(label instanceof HTMLElement)) {
        label = document.createElement("span");
        label.className = "detail-file-attachment-preview-name";
        label.setAttribute("aria-hidden", "true");
        normalizedPreviewHost.appendChild(label);
      }
      label.textContent = displayName;
      restorePdfPreviewImage(wrapper, normalizedPreviewHost);
      stripNestedPdfPreviewChrome(normalizedPreviewHost);
      ensurePdfPreviewControls(wrapper);
      syncPdfAttachmentLinkVisibility(wrapper);
      prepareBlockPdfAttachmentWrapper(wrapper);
    });
}

function insertFileAttachmentIntoLine(
  editor: HTMLElement,
  line: HTMLElement,
  wrapper: HTMLElement,
) {
  const selection = window.getSelection();
  const range =
    selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

  if (range && line.contains(range.startContainer)) {
    range.deleteContents();
    range.insertNode(wrapper);
  } else {
    line.appendChild(wrapper);
  }

  if (!wrapper.nextSibling) {
    wrapper.after(document.createElement("br"));
  }

  const selectionAfter = window.getSelection();
  if (!selectionAfter) return;

  const caretRange = document.createRange();
  caretRange.setStartAfter(wrapper);
  caretRange.collapse(true);
  selectionAfter.removeAllRanges();
  selectionAfter.addRange(caretRange);
  editor.focus();
}

export async function insertPdfAttachmentsIntoEditor(
  editor: HTMLElement,
  attachments: Array<{ url: string; displayName: string; previewUrl?: string }>,
  referenceLine?: HTMLElement | null,
) {
  if (attachments.length === 0) return;

  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const lines = getLineElements(editor);
  let targetLine =
    referenceLine && lines.includes(referenceLine)
      ? referenceLine
      : getActiveLineElement(editor);

  if (!targetLine || getLineIndex(editor, targetLine) === 0) {
    targetLine = lines[1] ?? createLineElement("<br>", "text");
    if (!lines.includes(targetLine)) {
      const titleLine = lines[0];
      if (titleLine) {
        titleLine.after(targetLine);
      } else {
        editor.appendChild(targetLine);
      }
    }
  }

  for (const attachment of attachments) {
    const wrapper = createPdfAttachmentWrapper(
      attachment.url,
      attachment.displayName,
      attachment.previewUrl,
    );
    insertFileAttachmentIntoLine(editor, targetLine, wrapper);

    const nextLine = createLineElement("<br>", "text");
    targetLine.after(nextLine);
    targetLine = nextLine;
  }

  normalizePdfAttachmentPreviews(editor);
  syncLineEmptyState(editor);
}

export async function insertImagesIntoEditor(
  editor: HTMLElement,
  imageSources: string[],
  referenceLine?: HTMLElement | null,
  options?: { fromClipboard?: boolean; displayNames?: string[] },
) {
  if (imageSources.length === 0) return;

  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const lines = getLineElements(editor);
  let targetLine =
    referenceLine && lines.includes(referenceLine)
      ? referenceLine
      : getActiveLineElement(editor);

  if (!targetLine || getLineIndex(editor, targetLine) === 0) {
    targetLine = lines[1] ?? createLineElement("<br>", "text");
    if (!lines.includes(targetLine)) {
      const titleLine = lines[0];
      if (titleLine) {
        titleLine.after(targetLine);
      } else {
        editor.appendChild(targetLine);
      }
    }
  }

  for (let index = 0; index < imageSources.length; index += 1) {
    const source = imageSources[index];
    const wrapper = createImageWrapper(source);
    const image = wrapper.querySelector("img.detail-image");
    if (image instanceof HTMLImageElement) {
      const displayName = options?.displayNames?.[index]?.trim();
      if (displayName) {
        image.setAttribute("data-detail-image-name", displayName);
        if (isAnimatedDetailImageSrc(source)) {
          image.alt = displayName;
        }
        ensureAnimatedImageChrome(wrapper, image);
      }
      await waitForInitialImageDisplaySize(image, editor);
    }

    insertImageWrapperIntoLine(editor, targetLine, wrapper);

    if (options?.fromClipboard) {
      startClipboardRevealAnimation(wrapper);
    }
  }

  syncLineEmptyState(editor);
}

export function isDetailPdfPreviewImage(image: HTMLImageElement) {
  return (
    image.classList.contains("detail-file-attachment-preview-image") ||
    Boolean(image.closest(".detail-file-attachment-wrapper"))
  );
}

function isPdfPreviewImage(image: HTMLImageElement) {
  if (isDetailPdfPreviewImage(image)) return true;
  if (image.closest(".detail-file-attachment-preview")) return true;

  const previewSrc = image
    .closest(".detail-file-attachment-wrapper")
    ?.querySelector("a.detail-file-attachment")
    ?.getAttribute("data-detail-file-preview")
    ?.trim();
  const imageSrc = image.getAttribute("src")?.trim() ?? "";
  return Boolean(previewSrc && imageSrc && previewSrc === imageSrc);
}

function normalizeImageLines(editor: HTMLElement) {
  getLineElements(editor).forEach((line) => {
    migrateLegacyImageLine(line);

    const images = Array.from(line.querySelectorAll("img")).filter(
      (image): image is HTMLImageElement =>
        image instanceof HTMLImageElement && !isPdfPreviewImage(image),
    );

    if (images.length === 0 || line.dataset.lineType === "h1") return;

    if (line.dataset.lineType === "image") {
      delete line.dataset.lineType;
    }

    line.removeAttribute("contenteditable");

    for (const image of images) {
      if (!image.classList.contains("detail-image")) {
        image.classList.add("detail-image");
      }

      image.draggable = false;
      configureDetailImageElement(image);
      const wrapper = wrapImageWithControls(image);
      prepareBlockImageWrapper(wrapper);

      if (!image.style.width) {
        if (image.complete && image.naturalWidth > 0) {
          applyInitialImageDisplaySize(image, editor);
        } else {
          image.addEventListener(
            "load",
            () => {
              if (!image.style.width) {
                applyInitialImageDisplaySize(image, editor);
              }
            },
            { once: true },
          );
        }
      } else if (image.complete && image.naturalWidth > 0) {
        normalizeDetailImageDisplaySize(image);
      } else if (image.style.width) {
        image.addEventListener(
          "load",
          () => {
            normalizeDetailImageDisplaySize(image);
          },
          { once: true },
        );
      }
    }

    syncImageRowLayout(line);
  });

  syncAllDetailImageControlLayouts(editor);
  restoreEditorFreeImagePlacements(editor);
}

function isLineEmpty(line: HTMLElement) {
  if (
    line.querySelector("img") ||
    line.querySelector(DETAIL_DELETABLE_ATTACHMENT_SELECTOR)
  ) {
    const clone = line.cloneNode(true) as HTMLElement;
    clone.querySelectorAll(".detail-image-wrapper").forEach((wrapper) => {
      wrapper.remove();
    });
    clone
      .querySelectorAll(`.${DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS}`)
      .forEach((wrapper) => {
        wrapper.remove();
      });
    return !(clone.textContent ?? "")
      .replace(/\u00a0|\u200B/g, " ")
      .trim();
  }

  return !(line.textContent ?? "").replace(/\u00a0/g, " ").trim();
}

export function isDetailLineEmpty(line: HTMLElement) {
  return isLineEmpty(line);
}

export function isBodyPlaceholderLine(line: HTMLElement) {
  const editor = line.parentElement;
  if (!editor) return false;

  const lines = getLineElements(editor);
  const index = lines.indexOf(line);
  if (index <= 0) return false;
  if (!isLineEmpty(line)) return false;
  if (!isBodyPlaceholderCandidateLine(line)) return false;

  return index === lines.length - 1;
}

/**
 * Trailing placeholder that new rows may be inserted above. An empty list row
 * at the end is a real list item, not a placeholder.
 */
export function isTextBodyPlaceholderLine(line: HTMLElement) {
  return isBodyPlaceholderLine(line) && !isListBlockLine(line);
}

export function isEmptyEditableBodyLine(
  editor: HTMLElement,
  line: HTMLElement | null | undefined,
) {
  if (!line || !editor.contains(line)) return false;
  if (isTitleLine(editor, line)) return false;
  if (!isBodyPlaceholderCandidateLine(line)) return false;
  return isLineEmpty(line);
}

export function isEmptyBodyLineBetweenContent(
  editor: HTMLElement,
  line: HTMLElement | null | undefined,
) {
  if (!isEmptyEditableBodyLine(editor, line) || !line) return false;

  const lines = getLineElements(editor);
  const index = lines.indexOf(line);
  if (index <= 0) return false;

  const hasContentBefore = lines
    .slice(0, index)
    .some((candidate) => isBodyLineWithContent(candidate));
  const hasContentAfter = lines
    .slice(index + 1)
    .some((candidate) => isBodyLineWithContent(candidate));

  return hasContentBefore && hasContentAfter;
}

export function getDetailLineFromNode(node: Node | null, editor: HTMLElement) {
  let current: Node | null = node;

  while (current && current !== editor) {
    if (
      current instanceof HTMLElement &&
      current.classList.contains(DETAIL_LINE_CLASS)
    ) {
      return current;
    }
    current = current.parentNode;
  }

  return null;
}

export function isCaretAtStartOfLine(line: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.isCollapsed) return false;

  const { focusNode, focusOffset } = selection;
  if (!focusNode) return false;

  if (focusNode === line) {
    return focusOffset === 0;
  }

  if (focusNode.parentElement === line) {
    const childIndex = Array.from(line.childNodes).indexOf(focusNode as ChildNode);
    return childIndex === 0 && focusOffset === 0;
  }

  return false;
}

function normalizeEmptyLineForCaret(line: HTMLElement) {
  if (line.querySelector(".detail-image-wrapper")) return;

  if (isChecklistLine(line)) {
    ensureChecklistTextWrapper(line);
    const wrapper = line.querySelector(`:scope > .${CHECKLIST_TEXT_CLASS}`);
    if (wrapper instanceof HTMLElement && !wrapper.querySelector("br")) {
      wrapper.innerHTML = "<br>";
    }
    return;
  }

  if (!line.querySelector("br")) {
    line.innerHTML = "<br>";
    return;
  }

  if (!(line.textContent ?? "").replace(/[\u00a0\u200B]/g, " ").trim()) {
    line.textContent = "";
    line.innerHTML = "<br>";
  }
}

function placeCaretInEmptyLine(line: HTMLElement, selection: Selection) {
  normalizeEmptyLineForCaret(line);

  const range = document.createRange();

  if (isChecklistLine(line)) {
    const wrapper = line.querySelector(`:scope > .${CHECKLIST_TEXT_CLASS}`);
    if (wrapper instanceof HTMLElement) {
      const br = wrapper.querySelector("br");
      if (br) {
        range.setStartBefore(br);
      } else {
        range.selectNodeContents(wrapper);
        range.collapse(true);
      }
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
  }

  range.setStart(line, 0);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

export function placeCaretInLine(line: HTMLElement) {
  const selection = window.getSelection();
  if (!selection) return;

  if (isLineEmpty(line) || isBodyPlaceholderLine(line)) {
    placeCaretInEmptyLine(line, selection);
    return;
  }

  const range = document.createRange();
  range.selectNodeContents(line);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

/** Keeps Enter/backspace handlers from no-oping when the selection is outside `line`. */
export function ensureSelectionInDetailLine(
  editor: HTMLElement,
  line: HTMLElement,
): boolean {
  const selection = window.getSelection();
  if (!selection) {
    editor.focus();
    placeCaretInLine(line);
    return Boolean(window.getSelection()?.rangeCount);
  }

  if (!selection.rangeCount) {
    editor.focus();
    placeCaretInLine(line);
    return Boolean(selection.rangeCount);
  }

  const range = selection.getRangeAt(0);
  if (
    line.contains(range.startContainer) ||
    line.contains(range.endContainer)
  ) {
    return true;
  }

  editor.focus();
  if (isLineEmpty(line) || isBodyPlaceholderLine(line)) {
    placeCaretInLine(line);
  } else {
    placeCaretAtEndOfLine(line);
  }
  return Boolean(selection.rangeCount);
}

const LINE_END_CLICK_PADDING_PX = 2;

function getLineEditableContentRoot(line: HTMLElement): HTMLElement {
  if (isChecklistLine(line)) {
    ensureChecklistTextWrapper(line);
    const wrapper = line.querySelector(`:scope > .${CHECKLIST_TEXT_CLASS}`);
    if (wrapper instanceof HTMLElement) {
      return wrapper;
    }
  }

  return line;
}

function getLineTextRowRectAtPoint(
  line: HTMLElement,
  clientY: number,
): DOMRect | null {
  if (isLineEmpty(line) || isCodeLine(line)) {
    return null;
  }

  const root = getLineEditableContentRoot(line);
  const range = document.createRange();
  range.selectNodeContents(root);
  const rects = Array.from(range.getClientRects());

  if (rects.length === 0) {
    const collapsed = range.getBoundingClientRect();
    return collapsed.width > 0 || collapsed.height > 0 ? collapsed : null;
  }

  const rowRects = rects.filter(
    (rect) =>
      clientY >= rect.top - LINE_END_CLICK_PADDING_PX &&
      clientY <= rect.bottom + LINE_END_CLICK_PADDING_PX,
  );

  if (rowRects.length > 0) {
    return rowRects.reduce((rightmost, rect) =>
      rect.right > rightmost.right ? rect : rightmost,
    );
  }

  return rects[rects.length - 1] ?? null;
}

export function shouldPlaceCaretAtLineEnd(
  line: HTMLElement,
  clientX: number,
  clientY: number,
): boolean {
  if (
    isLineEmpty(line) ||
    isCodeLine(line) ||
    line.querySelector(".detail-image-wrapper")
  ) {
    return false;
  }

  const rowRect = getLineTextRowRectAtPoint(line, clientY);
  if (!rowRect) {
    return false;
  }

  const lineRect = line.getBoundingClientRect();
  if (clientX <= rowRect.right + LINE_END_CLICK_PADDING_PX) {
    return false;
  }

  return clientX <= lineRect.right;
}

export function selectWholeDetailLine(line: HTMLElement) {
  const selection = window.getSelection();
  if (!selection) return;

  const range = document.createRange();
  range.selectNodeContents(line);
  selection.removeAllRanges();
  selection.addRange(range);
}

export function placeCaretAtEndOfLine(line: HTMLElement) {
  const selection = window.getSelection();
  if (!selection) return;

  if (isLineEmpty(line) && !line.querySelector("br")) {
    line.innerHTML = "<br>";
  }

  const range = document.createRange();
  const br = line.querySelector("br");

  if (isLineEmpty(line) && br) {
    range.setStartBefore(br);
    range.collapse(true);
  } else {
    range.selectNodeContents(line);
    range.collapse(false);
  }

  selection.removeAllRanges();
  selection.addRange(range);
}

export function focusTaskTitle(editor: HTMLElement) {
  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const lines = getLineElements(editor);
  const titleLine = lines[0];
  if (!titleLine) return;

  editor.focus();
  placeCaretAtEndOfLine(titleLine);
}

export function focusNoteAtEnd(editor: HTMLElement) {
  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const lines = getLineElements(editor);
  const noteLines = lines.slice(1);
  if (noteLines.length === 0) return;

  let targetLine = noteLines[noteLines.length - 1];

  for (let index = noteLines.length - 1; index >= 0; index -= 1) {
    const line = noteLines[index];
    if (
      !isDetailLineEmpty(line) ||
      line.querySelector(".detail-image-wrapper") !== null
    ) {
      targetLine = line;
      break;
    }
  }

  editor.focus();

  const imageWrapper = targetLine.querySelector(
    ".detail-image-wrapper:last-of-type",
  ) as HTMLElement | null;

  if (imageWrapper && isDetailLineEmpty(targetLine)) {
    placeCaretBelowWrapper(imageWrapper);
    return;
  }

  placeCaretAtEndOfLine(targetLine);
}

export function focusDetailLine(editor: HTMLElement, line: HTMLElement) {
  editor.focus();
  placeCaretInLine(line);
}

function setRangeEndAtLineEnd(range: Range, line: HTMLElement) {
  const endRange = document.createRange();
  endRange.selectNodeContents(line);
  range.setEnd(endRange.endContainer, endRange.endOffset);
}

export function selectAllEditorBodyContent(editor: HTMLElement) {
  repairPastedEditorStructure(editor);
  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const bodyLines = getLineElements(editor).slice(1);
  if (bodyLines.length === 0) return false;

  let lastSelectableIndex = bodyLines.length - 1;
  while (
    lastSelectableIndex >= 0 &&
    isBodyPlaceholderLine(bodyLines[lastSelectableIndex])
  ) {
    lastSelectableIndex -= 1;
  }

  if (lastSelectableIndex < 0) return false;

  const firstLine = bodyLines[0];
  const lastLine = bodyLines[lastSelectableIndex];
  const range = document.createRange();
  range.setStart(firstLine, 0);
  setRangeEndAtLineEnd(range, lastLine);

  const selection = window.getSelection();
  if (!selection) return false;

  editor.focus();
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

export function selectAllDetailEditorContent(editor: HTMLElement) {
  ensureBlockLines(editor);
  ensureTitleLine(editor);

  const activeLine = getActiveLineElement(editor);
  if (activeLine && isTitleLine(editor, activeLine)) {
    const range = document.createRange();
    range.selectNodeContents(activeLine);
    const selection = window.getSelection();
    if (!selection) return false;

    editor.focus();
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  return selectAllEditorBodyContent(editor);
}

function getLinesIntersectingRange(editor: HTMLElement, range: Range) {
  ensureBlockLines(editor);

  const intersectingLines = getLineElements(editor).filter((line) => {
    try {
      return range.intersectsNode(line);
    } catch {
      return false;
    }
  });

  if (intersectingLines.length > 0) {
    return intersectingLines;
  }

  const startLine = getLineElementForRangeBoundary(editor, range, "start");
  const endLine = getLineElementForRangeBoundary(editor, range, "end");
  if (!startLine || !endLine) {
    return [];
  }

  const lines = getLineElements(editor);
  const startIndex = lines.indexOf(startLine);
  const endIndex = lines.indexOf(endLine);
  if (startIndex === -1 || endIndex === -1) {
    return [];
  }

  const from = Math.min(startIndex, endIndex);
  const to = Math.max(startIndex, endIndex);

  return lines.slice(from, to + 1);
}

export function expandEditorCopyRangeToIncludeDetailImages(
  editor: HTMLElement,
  range: Range,
): Range {
  const expanded = range.cloneRange();
  for (const wrapper of getDetailImageWrappersInRange(editor, expanded)) {
    const wrapperRange = document.createRange();
    try {
      wrapperRange.selectNode(wrapper);
    } catch {
      continue;
    }

    if (expanded.compareBoundaryPoints(Range.START_TO_START, wrapperRange) > 0) {
      expanded.setStartBefore(wrapper);
    }
    if (expanded.compareBoundaryPoints(Range.END_TO_END, wrapperRange) < 0) {
      expanded.setEndAfter(wrapper);
    }
  }
  return expanded;
}

function lineHasDetailImageWrappers(line: HTMLElement) {
  return line.querySelector(".detail-image-wrapper") !== null;
}

function rangeIntersectsNodeForClipboard(range: Range, node: Node) {
  const nodeRange = document.createRange();
  try {
    if (
      node instanceof HTMLElement &&
      node.classList.contains("detail-image-wrapper")
    ) {
      nodeRange.selectNode(node);
    } else if (node.nodeType === Node.TEXT_NODE) {
      nodeRange.selectNodeContents(node);
    } else if (node instanceof HTMLElement) {
      nodeRange.selectNodeContents(node);
    } else {
      return false;
    }
  } catch {
    return false;
  }

  return (
    range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0 &&
    range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0
  );
}

function intersectRangeWithNode(range: Range, node: Node) {
  const nodeRange = document.createRange();
  try {
    if (
      node instanceof HTMLElement &&
      node.classList.contains("detail-image-wrapper")
    ) {
      nodeRange.selectNode(node);
    } else if (node.nodeType === Node.TEXT_NODE) {
      nodeRange.selectNodeContents(node);
    } else if (node instanceof HTMLElement) {
      nodeRange.selectNodeContents(node);
    } else {
      return null;
    }
  } catch {
    return null;
  }

  if (range.compareBoundaryPoints(Range.END_TO_START, nodeRange) >= 0) {
    return null;
  }
  if (range.compareBoundaryPoints(Range.START_TO_END, nodeRange) <= 0) {
    return null;
  }

  const intersection = document.createRange();
  if (range.compareBoundaryPoints(Range.START_TO_START, nodeRange) > 0) {
    intersection.setStart(range.startContainer, range.startOffset);
  } else {
    intersection.setStart(nodeRange.startContainer, nodeRange.startOffset);
  }

  if (range.compareBoundaryPoints(Range.END_TO_END, nodeRange) < 0) {
    intersection.setEnd(range.endContainer, range.endOffset);
  } else {
    intersection.setEnd(nodeRange.endContainer, nodeRange.endOffset);
  }

  return intersection;
}

function buildSelectedLineInnerHtml(line: HTMLElement, range: Range) {
  const container = document.createElement("div");

  for (const child of [...line.childNodes]) {
    if (!rangeIntersectsNodeForClipboard(range, child)) continue;

    if (
      child instanceof HTMLElement &&
      child.classList.contains("detail-image-wrapper")
    ) {
      container.appendChild(child.cloneNode(true));
      continue;
    }

    const intersection = intersectRangeWithNode(range, child);
    if (!intersection) continue;

    const fragment = intersection.cloneContents();
    container.appendChild(fragment);
  }

  return prepareDetailLinesClipboardLineHtml(container.innerHTML);
}

function detailImageElementToDataUrl(image: HTMLImageElement) {
  if (!image.complete || image.naturalWidth === 0) return null;

  try {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) return null;

    context.drawImage(image, 0, 0);
    const mime =
      image.src.includes(".png") ||
      image.src.startsWith("data:image/png") ||
      image.src.includes("image/png")
        ? "image/png"
        : "image/jpeg";
    return canvas.toDataURL(mime, mime === "image/jpeg" ? 0.92 : undefined);
  } catch {
    return null;
  }
}

function enrichClipboardHtmlWithRenderableImages(
  html: string,
  liveImages: HTMLImageElement[],
) {
  const imagesBySrc = new Map<string, HTMLImageElement>();
  for (const image of liveImages) {
    const src = image.getAttribute("src")?.trim();
    if (src) {
      imagesBySrc.set(src, image);
    }
  }

  const container = document.createElement("div");
  container.innerHTML = html;

  for (const image of container.querySelectorAll("img[src]")) {
    if (!(image instanceof HTMLImageElement)) continue;
    const src = image.getAttribute("src")?.trim();
    if (!src) continue;

    const live = imagesBySrc.get(src);
    const embedded = detailImageElementToDataUrl(live ?? image);
    if (embedded) {
      image.setAttribute("src", embedded);
      continue;
    }

    if (src.startsWith("/")) {
      image.setAttribute("src", new URL(src, window.location.origin).href);
    }
  }

  return container.innerHTML;
}

function collectDetailImagesForClipboard(
  editor: HTMLElement,
  range: Range,
) {
  const images: HTMLImageElement[] = [];
  for (const wrapper of getDetailImageWrappersInRange(editor, range)) {
    const image = wrapper.querySelector("img.detail-image");
    if (image instanceof HTMLImageElement) {
      images.push(image);
    }
  }
  return images;
}

function detailImageToClipboardFile(
  image: HTMLImageElement,
  index: number,
): File | null {
  const dataUrl = detailImageElementToDataUrl(image);
  if (!dataUrl) return null;

  const [header, base64] = dataUrl.split(",");
  if (!base64) return null;

  const mime = header.match(/data:(.*?);/)?.[1] ?? "image/png";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let offset = 0; offset < binary.length; offset += 1) {
    bytes[offset] = binary.charCodeAt(offset);
  }

  const extension = mime.includes("png") ? "png" : "jpg";
  return new File([bytes], `image-${index + 1}.${extension}`, { type: mime });
}

function cloneLineMetadataForClipboard(source: HTMLElement, target: HTMLElement) {
  if (source.dataset.lineType) {
    target.dataset.lineType = source.dataset.lineType;
  }

  if (source.dataset.listIndent) {
    target.dataset.listIndent = source.dataset.listIndent;
  }

  if (source.dataset.textIndent) {
    target.dataset.textIndent = source.dataset.textIndent;
  }

  if (source.dataset.textIndentEnd) {
    target.dataset.textIndentEnd = source.dataset.textIndentEnd;
  }

  if (source.dataset.listNumber) {
    target.dataset.listNumber = source.dataset.listNumber;
  }

  if (source.dataset.checked) {
    target.dataset.checked = source.dataset.checked;
  }
}

function detailLineSelectionHtml(
  line: HTMLElement,
  range: Range,
  isFirstLine: boolean,
  isLastLine: boolean,
) {
  if (isFirstLine || isLastLine) {
    if (!isWholeLineSelected(line, range)) {
      if (lineHasDetailImageWrappers(line)) {
        return buildSelectedLineInnerHtml(line, range);
      }
      return rangeToInnerHtml(getLineSelectionRange(line, range));
    }
  }

  return line.innerHTML;
}

function detailLineToPlainText(line: HTMLElement, html: string) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = html;
  const text = (wrapper.textContent ?? "").replace(/\u00a0/g, " ");

  const lineType = line.dataset.lineType ?? "text";
  const indentPrefix = " ".repeat(getListIndentLevel(line) * 2);

  if (lineType === "bullet") {
    return `${indentPrefix}• ${text}`;
  }

  if (lineType === "numbered") {
    return `${indentPrefix}${line.dataset.listNumber ?? "1"}. ${text}`;
  }

  if (lineType === "checklist") {
    const marker = line.dataset.checked === "true" ? "[x]" : "[ ]";
    return `${indentPrefix}${marker} ${text}`;
  }

  return text;
}

function serializeDetailLineForClipboard(
  line: HTMLElement,
  range: Range,
  isFirstLine: boolean,
  isLastLine: boolean,
) {
  const clone = document.createElement("div");
  clone.className = DETAIL_LINE_CLASS;
  cloneLineMetadataForClipboard(line, clone);

  const html = detailLineSelectionHtml(line, range, isFirstLine, isLastLine);
  clone.innerHTML = prepareDetailLinesClipboardLineHtml(html);

  return {
    element: clone,
    plainText: detailLineToPlainText(line, html),
  };
}

export function serializeEditorSelectionForClipboard(
  editor: HTMLElement,
  range: Range,
) {
  if (range.collapsed || !editor.contains(range.commonAncestorContainer)) {
    return null;
  }

  const expandedRange = expandEditorCopyRangeToIncludeDetailImages(editor, range);

  const lines = getLinesIntersectingRange(editor, expandedRange);
  if (lines.length === 0) {
    return null;
  }

  const container = document.createElement("div");
  container.setAttribute(DETAIL_CLIPBOARD_ROOT_ATTR, "1");

  const plainParts: string[] = [];
  const firstLine = lines[0];
  const lastLine = lines[lines.length - 1];

  for (const line of lines) {
    const serialized = serializeDetailLineForClipboard(
      line,
      expandedRange,
      line === firstLine,
      line === lastLine,
    );
    container.appendChild(serialized.element);
    plainParts.push(serialized.plainText);
  }

  const clipboardImages = collectDetailImagesForClipboard(editor, expandedRange);
  const htmlHasImages = clipboardImages.length > 0;
  if (
    !htmlHasImages &&
    plainParts.join("").trim().length === 0
  ) {
    return null;
  }

  const html = enrichClipboardHtmlWithRenderableImages(
    container.outerHTML,
    clipboardImages,
  );

  return {
    html,
    plainText: plainParts.join("\n"),
    imageFiles: clipboardImages
      .map((image, index) => detailImageToClipboardFile(image, index))
      .filter((file): file is File => file !== null),
  };
}

function isDetailsHtmlEmpty(html: string) {
  const trimmed = html.trim();
  if (
    !trimmed ||
    trimmed === "<br>" ||
    trimmed === "<div><br></div>" ||
    trimmed === "<p><br></p>"
  ) {
    return true;
  }

  const container = document.createElement("div");
  container.innerHTML = html;
  ensureBlockLines(container);

  // `isLineEmpty` treats an image-only line as text-empty (by design, so it
  // doesn't get an extra placeholder height/caret row), so it can't be used
  // alone here or a body that is only an image would be misreported as
  // empty and dropped before being persisted.
  return getLineElements(container).every(
    (line) =>
      isLineEmpty(line) &&
      !line.querySelector(".detail-image-wrapper") &&
      !line.querySelector(`.${DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS}`),
  );
}

function stripLineTransientState(line: HTMLElement) {
  delete line.dataset.empty;
  delete line.dataset.bodyPlaceholder;
  stripLinePollutedStyles(line);
  // Binding markers are runtime-only; never persist them into saved HTML.
  line
    .querySelectorAll("[data-detail-image-control-bound]")
    .forEach((node) => {
      if (node instanceof HTMLElement) {
        node.removeAttribute("data-detail-image-control-bound");
      }
    });
}

const ALLOWED_DETAIL_LINE_STYLE_PROPERTIES = new Set([
  "--detail-line-height",
  "line-height",
  "font-size",
  "font-family",
  "color",
  "background-color",
  "text-align",
  "text-decoration",
  "font-weight",
  "font-style",
]);

function stripLinePollutedStyles(line: HTMLElement) {
  line.style.removeProperty("height");
  line.style.removeProperty("min-height");
  line.style.removeProperty("max-height");

  if (!line.style.cssText.trim()) {
    line.removeAttribute("style");
    return;
  }

  for (const property of Array.from(line.style)) {
    if (!ALLOWED_DETAIL_LINE_STYLE_PROPERTIES.has(property)) {
      line.style.removeProperty(property);
    }
  }

  if (!line.style.cssText.trim()) {
    line.removeAttribute("style");
  }
}

function lineHasNestedDetailLines(line: HTMLElement) {
  return line.querySelector(`:scope > .${DETAIL_LINE_CLASS}`) !== null;
}

/**
 * Deleting a text range in list content can leave a nested `.detail-line` node.
 * `flattenNestedDetailLines` would hoist it into a new list row; merge in place instead.
 */
function mergeNestedDetailLinesInListContent(editor: HTMLElement) {
  let changed = false;

  for (const line of getLineElements(editor)) {
    if (!isListBlockLine(line)) continue;

    const nestedLines = Array.from(
      line.querySelectorAll(`:scope .${DETAIL_LINE_CLASS}`),
    ).filter((node): node is HTMLElement => node instanceof HTMLElement);

    if (nestedLines.length === 0) continue;

    const root = getListLineEditableRoot(line);
    for (const nested of nestedLines) {
      while (nested.firstChild) {
        root.appendChild(nested.firstChild);
      }
      nested.remove();
      changed = true;
    }

    if (isChecklistLine(line)) {
      ensureChecklistTextWrapper(line);
    }
  }

  return changed;
}

function lineHasOwnTextContent(line: HTMLElement) {
  const clone = line.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(`:scope > .${DETAIL_LINE_CLASS}`)
    .forEach((nested) => nested.remove());

  return Boolean((clone.textContent ?? "").replace(/\u00a0|\u200B/g, " ").trim());
}

export function flattenNestedDetailLines(editor: HTMLElement) {
  let changed = false;

  while (true) {
    const containerLine = getLineElements(editor).find(lineHasNestedDetailLines);
    if (!containerLine) break;

    const nestedLines = Array.from(
      containerLine.querySelectorAll(`:scope > .${DETAIL_LINE_CLASS}`),
    ) as HTMLElement[];

    for (const nestedLine of nestedLines) {
      stripLineTransientState(nestedLine);
      if (
        isLineEmpty(nestedLine) &&
        !isLineFromRecentEnterSplit(nestedLine) &&
        !nestedLine.querySelector(".detail-image-wrapper") &&
        !nestedLine.querySelector(`.${DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS}`)
      ) {
        nestedLine.remove();
        continue;
      }
      containerLine.before(nestedLine);
    }

    if (!lineHasOwnTextContent(containerLine)) {
      containerLine.remove();
    } else {
      splitBlockLinesOnBreaks(editor);
    }

    changed = true;
  }

  return changed;
}

function isBodyPlaceholderCandidateLine(line: HTMLElement) {
  return (
    !line.querySelector(".detail-image-wrapper") &&
    !line.querySelector(`.${DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS}`) &&
    !isCodeLine(line)
  );
}

function isBodyLineWithContent(line: HTMLElement) {
  return (
    !isLineEmpty(line) ||
    line.querySelector(".detail-image-wrapper") !== null ||
    line.querySelector(`.${DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS}`) !== null
  );
}

function isRemovableTrailingEmptyBodyLine(line: HTMLElement) {
  return (
    isLineEmpty(line) &&
    !isCodeLine(line) &&
    !line.querySelector(".detail-image-wrapper") &&
    !line.querySelector(`.${DETAIL_FILE_ATTACHMENT_WRAPPER_CLASS}`)
  );
}

/**
 * Intentionally does not collapse empty-row + trailing-placeholder pairs.
 * Enter creates that pair on purpose; collapsing it on the next hover/sync
 * (after `data-recent-enter-split` clears) made Enter at the end of a note
 * look like a no-op.
 */
function syncTrailingBodyPlaceholderLine(editor: HTMLElement) {
  const lines = getLineElements(editor);
  if (lines.length <= 1) return;

  const bodyLines = lines.slice(1);
  const bodyHasContent = bodyLines.some(isBodyLineWithContent);

  if (!bodyHasContent) {
    if (getLineElements(editor).length === 1) {
      editor.appendChild(createLineElement("<br>", "text"));
      return;
    }

    // Keep all empty text rows the user created; only ensure one trailing
    // placeholder line at the end (no collapsing back to a single empty row).
    while (true) {
      const body = getLineElements(editor).slice(1);
      const last = body.at(-1);
      if (!last) break;

      if (
        isLineEmpty(last) &&
        (isListBlockLine(last) || isCodeLine(last))
      ) {
        last.remove();
        continue;
      }

      break;
    }

    const lastLine = getLineElements(editor).at(-1);
    if (!lastLine || isTitleLine(editor, lastLine)) {
      editor.appendChild(createLineElement("<br>", "text"));
      return;
    }

    const lastIsTrailingPlaceholder =
      isLineEmpty(lastLine) &&
      isBodyPlaceholderCandidateLine(lastLine) &&
      !isListBlockLine(lastLine) &&
      !isCodeLine(lastLine);

    if (!lastIsTrailingPlaceholder) {
      editor.appendChild(createLineElement("<br>", "text"));
    }

    return;
  }

  let lastLine = getLineElements(editor).at(-1);
  if (
    lastLine &&
    isBodyLineWithContent(lastLine) &&
    !isListBlockLine(lastLine)
  ) {
    traceEditorEnterDebug("syncTrailingBodyPlaceholderLine: append placeholder", {
      lastLineHtml: lastLine.outerHTML,
    });
    editor.appendChild(createLineElement("<br>", "text"));
    lastLine = getLineElements(editor).at(-1);
  }

  // Enter at the end left a new empty row as the last line — restore a
  // dedicated trailing placeholder below it so the new row stays editable.
  if (
    lastLine &&
    isLineFromRecentEnterSplit(lastLine) &&
    isLineEmpty(lastLine) &&
    !isListBlockLine(lastLine) &&
    !isCodeLine(lastLine)
  ) {
    traceEditorEnterDebug(
      "syncTrailingBodyPlaceholderLine: append placeholder after enter row",
      { lastLineHtml: lastLine.outerHTML },
    );
    editor.appendChild(createLineElement("<br>", "text"));
  }

  trimTrailingEmptyRowAfterEmptyListContinuation(editor);
}

/**
 * After Enter in a list, the new row is often inserted before the trailing
 * "body placeholder" text line. That yields: [empty checklist] [empty text],
 * which looks like an extra blank line under the checkbox. Drop the trailing
 * empty non-list row when it immediately follows an empty list row.
 */
function trimTrailingEmptyRowAfterEmptyListContinuation(editor: HTMLElement) {
  while (true) {
    const lines = getLineElements(editor);
    if (lines.length < 3) return;

    const last = lines[lines.length - 1];
    const prev = lines[lines.length - 2];
    if (!last || !prev) return;

    if (!isListBlockLine(prev) || !isLineEmpty(prev)) return;
    if (isListBlockLine(last) || isCodeLine(last)) return;
    if (last.querySelector(".detail-image-wrapper")) return;
    if (!isLineEmpty(last)) return;
    if (isLineFromRecentEnterSplit(last)) return;

    traceEditorEnterDebug("trimTrailingEmptyRowAfterEmptyListContinuation: remove", {
      lastHtml: last.outerHTML,
    });
    last.remove();
  }
}

export function clearFixedLineDimensions(line: HTMLElement) {
  line.style.removeProperty("height");
  line.style.removeProperty("min-height");
  line.style.removeProperty("max-height");
}

function normalizeNonEmptyLineInlineContent(line: HTMLElement) {
  if (isCodeLine(line) || isLineEmpty(line)) return false;
  if (line.querySelector(".detail-image-wrapper")) return false;

  const root = getListLineEditableRoot(line);
  let changed = false;

  root.querySelectorAll("br").forEach((br) => {
    br.remove();
    changed = true;
  });

  root.querySelectorAll("div, p").forEach((element) => {
    if (
      element instanceof HTMLElement &&
      !(element.textContent ?? "").replace(/\u00a0|\u200B/g, " ").trim() &&
      !element.querySelector("img")
    ) {
      element.remove();
      changed = true;
    }
  });

  if (changed && isLineEmpty(line)) {
    root.innerHTML = "<br>";
    if (isChecklistLine(line)) {
      ensureChecklistTextWrapper(line);
    }
  }

  return changed;
}

export function stripTrailingBreakFromNonEmptyLine(line: HTMLElement) {
  if (isLineEmpty(line)) return false;

  let changed = false;

  while (line.lastChild) {
    const last = line.lastChild;

    if (last instanceof HTMLBRElement) {
      line.removeChild(last);
      changed = true;
      continue;
    }

    if (
      last instanceof Text &&
      !(last.textContent ?? "").replace(/\u00a0/g, " ").trim()
    ) {
      line.removeChild(last);
      changed = true;
      continue;
    }

    break;
  }

  return normalizeNonEmptyLineInlineContent(line) || changed;
}

export function syncLineEmptyState(editor: HTMLElement) {
  mergeNestedDetailLinesInListContent(editor);
  flattenNestedDetailLines(editor);
  normalizePdfAttachmentPreviews(editor);
  normalizeImageLines(editor);
  normalizeCodeLines(editor);
  stripDetailTableLines(editor);
  normalizeChecklistLines(editor);
  // Do not collapse mid-document empty rows: Enter blanks between paragraphs
  // must stay (a prior "double empty" cleanup undid them after Enter).
  syncTrailingBodyPlaceholderLine(editor);
  scheduleClearRecentEnterSplitMarks(editor);

  const lines = getLineElements(editor);

  lines.forEach((line, index) => {
    if (index > 0 && !isCodeLine(line)) {
      clearFixedLineDimensions(line);
    }

    const isEmpty = isLineEmpty(line);

    if (isEmpty) {
      line.dataset.empty = "true";
    } else {
      delete line.dataset.empty;
      stripTrailingBreakFromNonEmptyLine(line);
    }

    delete line.dataset.bodyPlaceholder;

    if (line.dataset.textIndent || line.dataset.textIndentEnd) {
      syncTextBlockIndentStyle(line);
    }
  });
}

function editorHasStartedBodyContent(editor: HTMLElement) {
  const lines = getLineElements(editor);
  if (lines.length <= 1) return false;
  return lines.slice(1).some((line) => isBodyLineWithContent(line));
}

function syncBodyPlaceholderOffsets(
  editor: HTMLElement,
  placeholderLine: HTMLElement | null,
) {
  const lines = getLineElements(editor);
  if (lines.length <= 1) return;

  const lastLine = lines[lines.length - 1];
  const hideIdle =
    editor.dataset.hideBodyPlaceholder === "true" &&
    placeholderLine?.dataset.showBodyPlaceholder !== "true";

  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (isCodeLine(line)) continue;
    if (
      line.querySelector(".detail-image-wrapper") ||
      line.querySelector(".detail-file-attachment-wrapper")
    ) {
      continue;
    }

    const isListLine =
      line.dataset.lineType === "bullet" ||
      line.dataset.lineType === "numbered" ||
      line.dataset.lineType === "checklist";

    const shouldOffset =
      line === placeholderLine ||
      line.dataset.showBodyPlaceholder === "true" ||
      (line === lastLine &&
        line.dataset.empty === "true" &&
        !hideIdle &&
        !isListLine);

    if (!shouldOffset) {
      line.style.removeProperty("--body-placeholder-offset-y");
      continue;
    }

    applyLineBodyPlaceholderOffset(line);
  }
}

export function syncEditorBodyPlaceholderVisibility(
  editor: HTMLElement,
  options?: {
    hoveredLine?: HTMLElement | null;
    /** Empty body line receiving focus before the selection range is updated. */
    focusedLine?: HTMLElement | null;
  },
) {
  const selection = window.getSelection();
  const editorHasFocus =
    document.activeElement === editor ||
    (document.activeElement instanceof Node &&
      editor.contains(document.activeElement));
  const selectionInEditor =
    Boolean(selection?.rangeCount) &&
    ((selection?.anchorNode != null && editor.contains(selection.anchorNode)) ||
      (selection?.focusNode != null && editor.contains(selection.focusNode)));

  const hoveredLine = options?.hoveredLine ?? null;

  const hoverPlaceholderLine =
    hoveredLine && isEmptyEditableBodyLine(editor, hoveredLine)
      ? hoveredLine
      : null;

  const explicitFocusLine =
    options?.focusedLine && isEmptyEditableBodyLine(editor, options.focusedLine)
      ? options.focusedLine
      : null;

  const activeLine = getActiveLineElement(editor);
  const activeEmptyLine =
    explicitFocusLine ??
    (activeLine && isEmptyEditableBodyLine(editor, activeLine)
      ? activeLine
      : null);

  if (editorHasFocus) {
    if (editorHasStartedBodyContent(editor)) {
      editor.dataset.hideBodyPlaceholder = "true";
    } else {
      delete editor.dataset.hideBodyPlaceholder;
    }
  } else {
    delete editor.dataset.hideBodyPlaceholder;
  }

  const focusedPlaceholderLine = explicitFocusLine
    ? explicitFocusLine
    : editorHasFocus && activeEmptyLine && selectionInEditor
      ? activeEmptyLine
      : null;

  // Prefer the caret's empty line so Enter moves the hint down; fall back to hover for pointer-driven empty rows.
  const placeholderLine = focusedPlaceholderLine ?? hoverPlaceholderLine;
  const previousPlaceholderLine = lastPlaceholderLineByEditor.get(editor) ?? null;

  if (
    previousPlaceholderLine &&
    !previousPlaceholderLine.isConnected
  ) {
    lastPlaceholderLineByEditor.delete(editor);
  }

  if (!placeholderLine && !previousPlaceholderLine) {
    syncBodyPlaceholderOffsets(editor, null);
    return;
  }

  if (
    placeholderLine === previousPlaceholderLine &&
    placeholderLine?.isConnected &&
    placeholderLine.dataset.showBodyPlaceholder === "true"
  ) {
    return;
  }

  for (const line of getLineElements(editor)) {
    if (line !== placeholderLine) {
      delete line.dataset.showBodyPlaceholder;
      line.style.removeProperty("--body-placeholder-shift");
    }
  }

  if (placeholderLine) {
    placeholderLine.dataset.showBodyPlaceholder = "true";

    // Slide the placeholder in from the row it was previously shown on
    // (see the `body-placeholder-slide-in` animation in globals.css).
    let shift = 0;
    if (
      previousPlaceholderLine &&
      previousPlaceholderLine.isConnected &&
      editor.contains(previousPlaceholderLine)
    ) {
      const previousRect = previousPlaceholderLine.getBoundingClientRect();
      const nextRect = placeholderLine.getBoundingClientRect();
      shift =
        previousRect.top +
        previousRect.height / 2 -
        (nextRect.top + nextRect.height / 2);
    }
    placeholderLine.style.setProperty(
      "--body-placeholder-shift",
      `${Math.round(shift)}px`,
    );
    lastPlaceholderLineByEditor.set(editor, placeholderLine);
  } else {
    previousPlaceholderLine?.style.removeProperty("--body-placeholder-shift");
    lastPlaceholderLineByEditor.delete(editor);
  }

  syncBodyPlaceholderOffsets(editor, placeholderLine);
}

const lastPlaceholderLineByEditor = new WeakMap<HTMLElement, HTMLElement>();

export function ensureTitleLine(editor: HTMLElement) {
  ensureBlockLines(editor);

  const lines = getLineElements(editor);
  if (lines.length === 0) {
    editor.appendChild(createLineElement("<br>", "h1"));
    editor.appendChild(createLineElement("<br>", "text"));
    return;
  }

  const firstLine = lines[0];
  if (firstLine.dataset.lineType !== "h1") {
    firstLine.dataset.lineType = "h1";
  }

  if (lines.length === 1) {
    editor.appendChild(createLineElement("<br>", "text"));
  }
}

export function buildEditorHtmlFromTask(title: string, detailsHtml: string) {
  const editor = document.createElement("div");
  const titleText = title.trim();
  editor.appendChild(
    createLineElement(titleText ? escapeHtml(titleText) : "<br>", "h1"),
  );

  if (!isDetailsHtmlEmpty(detailsHtml)) {
    const detailsRoot = document.createElement("div");
    detailsRoot.innerHTML = detailsHtml;
    ensureBlockLines(detailsRoot);
    getLineElements(detailsRoot).forEach((line) => {
      const clone = line.cloneNode(true) as HTMLElement;
      stripLineTransientState(clone);
      editor.appendChild(clone);
    });
  } else {
    editor.appendChild(createLineElement("<br>", "text"));
  }

  syncLineEmptyState(editor);

  return editor.innerHTML;
}

export function getEditorTitle(editor: HTMLElement) {
  const lines = getLineElements(editor);
  return (lines[0]?.textContent ?? "").replace(/\u00a0/g, " ").trim();
}

export function splitEditorContent(html: string) {
  const editor = document.createElement("div");
  editor.innerHTML = html;
  ensureBlockLines(editor);
  ensureTitleLine(editor);
  syncLineEmptyState(editor);

  const lines = getLineElements(editor);
  const title = getEditorTitle(editor);
  const detailsRoot = document.createElement("div");

  const bodyLines = lines.slice(1).map((line) => {
    const clone = line.cloneNode(true) as HTMLElement;
    stripLineTransientState(clone);
    return clone;
  });

  while (bodyLines.length > 0) {
    const lastLine = bodyLines[bodyLines.length - 1];
    if (!isRemovableTrailingEmptyBodyLine(lastLine)) break;
    bodyLines.pop();
  }

  bodyLines.forEach((line) => {
    detailsRoot.appendChild(line);
  });

  const detailsHtml = detailsRoot.innerHTML.trim();
  const details = isDetailsHtmlEmpty(detailsHtml) ? "" : detailsRoot.innerHTML;

  return { title, details };
}
