import {
  DETAIL_LINE_CLASS,
  getLineElements,
  getLineIndex,
  insertEmptyBodyLineBelow,
} from "./detail-lines";

export type DetailImageDropSlot = {
  targetLine: HTMLElement;
  targetIndex: number;
  linesInserted: number;
  /** Preview-only: drop would insert new rows after the last body line. */
  insertAfterLast?: boolean;
};

export function measureEditorLineHeightPx(line: HTMLElement): number {
  const style = getComputedStyle(line);
  const fontSize = parseFloat(style.fontSize) || 16;
  const rawLineHeight = style.lineHeight;
  let lineHeight =
    !rawLineHeight || rawLineHeight === "normal"
      ? fontSize * 1.7
      : parseFloat(rawLineHeight);

  if (!Number.isFinite(lineHeight)) {
    lineHeight = fontSize * 1.7;
  }

  const cssVar = line.style.getPropertyValue("--detail-line-height").trim();
  if (cssVar) {
    const multiplier = Number.parseFloat(cssVar);
    if (Number.isFinite(multiplier)) {
      lineHeight = fontSize * multiplier;
    }
  }

  return Math.max(1, Math.round(lineHeight));
}

export function getEditorBodyLines(editor: HTMLElement) {
  return getLineElements(editor).filter(
    (line) => getLineIndex(editor, line) > 0,
  );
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

/**
 * Maps vertical drag distance to a body-line index (block slot), optionally
 * inserting empty rows on commit when the slot is past the last line.
 */
export function resolveDetailImageDropSlot(
  editor: HTMLElement,
  sourceLine: HTMLElement,
  startTop: number,
  dropTop: number,
  options?: { preview?: boolean },
): DetailImageDropSlot {
  const preview = options?.preview === true;
  const bodyLines = getEditorBodyLines(editor);
  const sourceIndex = bodyLines.indexOf(sourceLine);

  if (sourceIndex === -1 || bodyLines.length === 0) {
    return {
      targetLine: sourceLine,
      targetIndex: Math.max(0, sourceIndex),
      linesInserted: 0,
    };
  }

  const lineHeightPx = measureEditorLineHeightPx(sourceLine);
  const deltaRows = Math.round((dropTop - startTop) / lineHeightPx);
  let targetIndex = Math.max(0, sourceIndex + deltaRows);

  let linesInserted = 0;
  let insertAfterLast = false;

  if (targetIndex >= bodyLines.length) {
    if (preview) {
      insertAfterLast = true;
      targetIndex = bodyLines.length - 1;
    } else {
      let anchor = bodyLines[bodyLines.length - 1];
      while (targetIndex >= bodyLines.length) {
        const newLine = insertEmptyBodyLineBelow(editor, anchor);
        bodyLines.push(newLine);
        anchor = newLine;
        linesInserted += 1;
      }
    }
  }

  let targetLine = bodyLines[targetIndex] ?? bodyLines[bodyLines.length - 1];

  if (deltaRows !== 0 && lineHasTextBesideImage(targetLine)) {
    const nextIndex = bodyLines.indexOf(targetLine) + 1;
    const nextLine =
      nextIndex < bodyLines.length ? bodyLines[nextIndex] : null;

    if (
      nextLine instanceof HTMLElement &&
      !lineHasTextBesideImage(nextLine)
    ) {
      targetLine = nextLine;
      targetIndex = nextIndex;
    } else if (!preview) {
      const inserted = insertEmptyBodyLineBelow(editor, targetLine);
      bodyLines.splice(nextIndex, 0, inserted);
      targetLine = inserted;
      targetIndex = nextIndex;
      linesInserted += 1;
    } else {
      insertAfterLast = true;
    }
  }

  return {
    targetLine,
    targetIndex,
    linesInserted,
    insertAfterLast,
  };
}

export function setDetailImageDropPreview(
  editor: HTMLElement,
  slot: DetailImageDropSlot | null,
) {
  editor
    .querySelectorAll(`.${DETAIL_LINE_CLASS}[data-image-drop-target]`)
    .forEach((line) => {
      if (line instanceof HTMLElement) {
        delete line.dataset.imageDropTarget;
        delete line.dataset.imageDropAfter;
      }
    });

  if (!slot) return;

  slot.targetLine.dataset.imageDropTarget = "true";
  if (slot.insertAfterLast) {
    slot.targetLine.dataset.imageDropAfter = "true";
  }
}

export function clearDetailImageDropPreview(editor: HTMLElement) {
  setDetailImageDropPreview(editor, null);
}