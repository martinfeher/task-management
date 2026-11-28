type IconProps = {
  className?: string;
};

export function PlusIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
      className={className}
    >
      <path d="M8 3.5v9M3.5 8h9" strokeLinecap="round" />
    </svg>
  );
}

export function BlockIndentDecreaseIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M2.5 4h6M2.5 8h11M2.5 12h8" />
      <path d="M13.5 10v4M11.5 12h4" />
    </svg>
  );
}

export function BlockIndentIncreaseIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M2.5 4h6M2.5 8h11M2.5 12h8" />
      <path d="M12.5 10v4M10.5 12h4" />
    </svg>
  );
}

export function BlockMarginEndDecreaseIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M2.5 4h11M2.5 8h6M2.5 12h11" />
      <path d="M2.5 10v4M4.5 12H.5" />
    </svg>
  );
}

export function BlockMarginEndIncreaseIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M2.5 4h11M2.5 8h6M2.5 12h11" />
      <path d="M1 10v4M3 12H-3" />
    </svg>
  );
}

export function InteractIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 10 16" fill="currentColor" aria-hidden="true" className={className}>
      <circle cx="2.5" cy="2.5" r="1.1" />
      <circle cx="7.5" cy="2.5" r="1.1" />
      <circle cx="2.5" cy="8" r="1.1" />
      <circle cx="7.5" cy="8" r="1.1" />
      <circle cx="2.5" cy="13.5" r="1.1" />
      <circle cx="7.5" cy="13.5" r="1.1" />
    </svg>
  );
}

export function ChecklistIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      aria-hidden="true"
      className={className}
    >
      <path d="M2.5 4.5 4 6l3-3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 5.5h7.5" strokeLinecap="round" />
      <path d="M2.5 8.5 4 10l3-3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 9.5h7.5" strokeLinecap="round" />
    </svg>
  );
}

export function BulletListIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <circle cx="2.5" cy="4" r="1.1" />
      <rect x="5.5" y="3.25" width="8.5" height="1.5" rx="0.75" />
      <circle cx="2.5" cy="8" r="1.1" />
      <rect x="5.5" y="7.25" width="8.5" height="1.5" rx="0.75" />
      <circle cx="2.5" cy="12" r="1.1" />
      <rect x="5.5" y="11.25" width="8.5" height="1.5" rx="0.75" />
    </svg>
  );
}

export function NumberedListIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <text x="1.5" y="5.5" fontSize="4.5" fontFamily="Arial, sans-serif">
        1
      </text>
      <rect x="5.5" y="3.25" width="8.5" height="1.5" rx="0.75" />
      <text x="1.5" y="9.5" fontSize="4.5" fontFamily="Arial, sans-serif">
        2
      </text>
      <rect x="5.5" y="7.25" width="8.5" height="1.5" rx="0.75" />
    </svg>
  );
}

function getActiveLineRect(
  editor: HTMLElement,
  selection: Selection,
): DOMRect | null {
  if (!selection.focusNode || !editor.contains(selection.focusNode)) {
    return null;
  }

  const range = document.createRange();
  range.setStart(selection.focusNode, selection.focusOffset);
  range.collapse(true);

  const rects = range.getClientRects();
  if (rects.length > 0) {
    return rects[rects.length - 1];
  }

  const rect = range.getBoundingClientRect();
  if (rect.height > 0 || rect.width > 0) {
    return rect;
  }

  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  range.insertNode(marker);
  const markerRect = marker.getBoundingClientRect();
  marker.remove();

  return markerRect.height > 0 ? markerRect : null;
}

const LINE_CONTROL_TEXT_GAP_PX = 10;
const LINE_CONTROL_ICON_WIDTH_PX = 20;
const LINE_CONTROL_INDENT_BUTTON_WIDTH_PX = 17;
const LINE_CONTROL_MIN_LEFT_PX = 4;

/** Vertical center of the first content row in `line` (px from the line's top edge). */
export function getLineContentCenterOffset(line: HTMLElement): number | null {
  const lineRect = line.getBoundingClientRect();
  if (lineRect.height === 0) return null;

  const range = document.createRange();
  range.selectNodeContents(line);
  const textRects = Array.from(range.getClientRects()).filter(
    (rect) => rect.height > 0,
  );

  const centerY =
    textRects.length > 0
      ? textRects[0].top + textRects[0].height / 2
      : lineRect.top + lineRect.height / 2;

  return Math.round(centerY - lineRect.top);
}

/** Keeps the body placeholder pseudo-element aligned with the "+" line control. */
export function applyLineBodyPlaceholderOffset(line: HTMLElement) {
  const offset = getLineContentCenterOffset(line);
  if (offset == null) {
    line.style.removeProperty("--body-placeholder-offset-y");
    return;
  }
  line.style.setProperty("--body-placeholder-offset-y", `${offset}px`);
}

export function getLineControlsPositionForLine(
  line: HTMLElement,
  wrapper: HTMLElement,
  extraGutterWidthPx = 0,
) {
  const wrapperRect = wrapper.getBoundingClientRect();
  const lineRect = line.getBoundingClientRect();
  if (lineRect.height === 0) return null;

  const offset = getLineContentCenterOffset(line);
  if (offset == null) return null;

  const centerY = lineRect.top + offset;

  // Anchor in the editor gutter from the line box, not from list text (e.g. after a checklist checkbox).
  const left = Math.max(
    LINE_CONTROL_MIN_LEFT_PX,
    lineRect.left -
      wrapperRect.left -
      LINE_CONTROL_TEXT_GAP_PX -
      LINE_CONTROL_ICON_WIDTH_PX -
      extraGutterWidthPx,
  );

  return {
    top: centerY - wrapperRect.top,
    left,
  };
}

export function getLineControlsPosition(
  editor: HTMLElement,
  wrapper: HTMLElement,
  selection: Selection | null,
) {
  if (!selection || selection.rangeCount === 0) return null;
  if (!editor.contains(selection.anchorNode)) return null;

  const lineRect = getActiveLineRect(editor, selection);
  if (!lineRect) return null;

  const wrapperRect = wrapper.getBoundingClientRect();

  return {
    top: lineRect.top - wrapperRect.top + lineRect.height / 2,
  };
}

export function insertLineBelow(editor: HTMLElement) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;

  editor.focus();
  const range = selection.getRangeAt(0);
  range.collapse(false);

  const lineBreak = document.createElement("br");
  range.insertNode(lineBreak);
  range.setStartAfter(lineBreak);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}
