import {
  clearListBlockTypesFromLines,
  DETAIL_LINE_CLASS,
  getActiveLineElement,
  getLineSelectionRange,
  getSelectedBlockLinesInRange,
  isCodeLine,
  isTitleLine,
  renumberNumberedLines,
  syncListLineMarkerMetricsForRange,
} from "./detail-lines";
import {
  getDefaultDetailFontSizePx,
  INITIAL_TASK_EDITOR_FONT_SIZE_PX,
} from "@/lib/task-editor-defaults-settings";
import {
  resetDetailLineHeightOnLines,
} from "./detail-line-height";
import { runWithDetailLineFlip } from "./detail-line-flip";
import { sanitizePastedHtml as sanitizePastedHtmlCore } from "./detail-paste";

export const PASTE_BATCH_ATTR = "data-paste-batch";
export const DEFAULT_DETAIL_FONT_SIZE = `${INITIAL_TASK_EDITOR_FONT_SIZE_PX}px`;
export const DEFAULT_DETAIL_FONT_SIZE_PX = INITIAL_TASK_EDITOR_FONT_SIZE_PX;
export const PASTE_FORMAT_PROMPT_MS = 5000;

export type DetailFontFamilyId =
  | "sans-serif"
  | "inter"
  | "sf-pro"
  | "euclid-circular"
  | "serif"
  | "monospace"
  | "lora"
  | "great-vibes"
  | "mixed";

export const DETAIL_FONT_FAMILY_OPTIONS: {
  id: DetailFontFamilyId;
  label: string;
  value: string;
}[] = [
  {
    id: "sans-serif",
    label: "Sans Serif",
    value:
      "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
  {
    id: "inter",
    label: "Inter",
    value: "var(--font-inter), sans-serif",
  },
  {
    id: "sf-pro",
    label: "SF Pro",
    value: "var(--font-sf-pro), sans-serif",
  },
  {
    id: "euclid-circular",
    label: "Euclid Circular",
    value: "var(--font-euclid-circular), sans-serif",
  },
  {
    id: "serif",
    label: "Serif",
    value: "Georgia, 'Times New Roman', Times, serif",
  },
  {
    id: "monospace",
    label: "Monospace",
    value:
      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace",
  },
  {
    id: "lora",
    label: "Lora",
    value: "var(--font-lora), serif",
  },
  {
    id: "great-vibes",
    label: "Great Vibes",
    value: "var(--font-great-vibes), cursive",
  },
];

export function getAppFontFamilyId(): Extract<
  DetailFontFamilyId,
  "inter" | "sf-pro" | "euclid-circular"
> {
  if (typeof document === "undefined") {
    return "inter";
  }

  const appFont = document.documentElement.dataset.appFont;

  if (appFont === "sf-pro") {
    return "sf-pro";
  }

  if (appFont === "euclid-circular") {
    return "euclid-circular";
  }

  return "inter";
}

export function getFormatToolbarFontFamilyOptions() {
  const appFontId = getAppFontFamilyId();
  const appFont = DETAIL_FONT_FAMILY_OPTIONS.find((option) => option.id === appFontId);
  const sansSerif = DETAIL_FONT_FAMILY_OPTIONS.find((option) => option.id === "sans-serif");
  const serif = DETAIL_FONT_FAMILY_OPTIONS.find((option) => option.id === "serif");
  const monospace = DETAIL_FONT_FAMILY_OPTIONS.find(
    (option) => option.id === "monospace",
  );
  const lora = DETAIL_FONT_FAMILY_OPTIONS.find((option) => option.id === "lora");
  const greatVibes = DETAIL_FONT_FAMILY_OPTIONS.find(
    (option) => option.id === "great-vibes",
  );

  return [appFont, sansSerif, serif, monospace, lora, greatVibes].filter(
    (option): option is (typeof DETAIL_FONT_FAMILY_OPTIONS)[number] =>
      Boolean(option),
  );
}

export const MIN_DETAIL_FONT_SIZE_PX = 4;
export const MAX_DETAIL_FONT_SIZE_PX = 60;

export const DETAIL_FONT_SIZE_OPTIONS = [
  8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 20, 22, 24, 26, 28, 36, 48, 60,
] as const;

export type DetailFontSizeOption = (typeof DETAIL_FONT_SIZE_OPTIONS)[number];

export function stepDetailFontSizeOption(
  current: DetailFontSizeOption,
  direction: -1 | 1,
): DetailFontSizeOption {
  const idx = DETAIL_FONT_SIZE_OPTIONS.indexOf(current);
  const startIdx = idx >= 0 ? idx : DETAIL_FONT_SIZE_OPTIONS.indexOf(matchDetailFontSize(`${current}px`));
  const nextIdx = Math.max(
    0,
    Math.min(DETAIL_FONT_SIZE_OPTIONS.length - 1, startIdx + direction),
  );
  return DETAIL_FONT_SIZE_OPTIONS[nextIdx];
}

export function detailFontSizeFromSliderValue(value: number): DetailFontSizeOption {
  return clampDetailFontSizeInput(value);
}

export function clampDetailFontSizeInput(value: number): DetailFontSizeOption {
  const rounded = Math.max(
    MIN_DETAIL_FONT_SIZE_PX,
    Math.min(MAX_DETAIL_FONT_SIZE_PX, Math.round(value)),
  );

  if ((DETAIL_FONT_SIZE_OPTIONS as readonly number[]).includes(rounded)) {
    return rounded as DetailFontSizeOption;
  }

  return matchDetailFontSize(`${rounded}px`);
}

export type DetailSelectionFontState = {
  familyId: DetailFontFamilyId;
  size: DetailFontSizeOption;
};

export function getDetailFontFamilyLabel(familyId: DetailFontFamilyId) {
  if (familyId === "mixed") {
    return "Mixed";
  }

  return (
    DETAIL_FONT_FAMILY_OPTIONS.find((option) => option.id === familyId)?.label ??
    "Sans Serif"
  );
}

export function getDetailFontFamilyValue(familyId: DetailFontFamilyId) {
  if (familyId === "mixed") {
    return undefined;
  }

  if (familyId === getAppFontFamilyId()) {
    return getDefaultAppFontFamily();
  }

  return DETAIL_FONT_FAMILY_OPTIONS.find((option) => option.id === familyId)?.value;
}

const FORMATTING_TAGS = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "MARK",
  "SUB",
  "SUP",
]);

function unwrapElement(element: HTMLElement) {
  const parent = element.parentNode;
  if (!parent) return;

  while (element.firstChild) {
    parent.insertBefore(element.firstChild, element);
  }

  parent.removeChild(element);
}

function isStrikeElement(
  element: Element | null,
): element is HTMLElement & { tagName: "S" | "STRIKE" } {
  return (
    element instanceof HTMLElement &&
    (element.tagName === "S" || element.tagName === "STRIKE")
  );
}

function applyStrikethroughDecorationToColoredSpan(span: HTMLSpanElement) {
  span.style.setProperty("text-decoration-line", "line-through");
  span.style.setProperty("text-decoration-color", "currentColor");
}

function strikeSubtreeTextIsWithinSpan(
  strike: HTMLElement,
  span: HTMLSpanElement,
) {
  const walker = document.createTreeWalker(
    strike,
    NodeFilter.SHOW_TEXT,
    null,
  );

  while (walker.nextNode()) {
    const text = walker.currentNode;
    const value = text.textContent ?? "";
    if (!value.trim()) continue;
    if (!span.contains(text)) {
      return false;
    }
  }

  return true;
}

function splitStrikeElementAroundColoredSpan(
  strike: HTMLElement,
  span: HTMLSpanElement,
) {
  if (!strike.contains(span) || strike === span) return;

  const parent = strike.parentNode;
  if (!parent) return;

  const doc = strike.ownerDocument;
  const beforeRange = doc.createRange();
  beforeRange.setStart(strike, 0);
  beforeRange.setEndBefore(span);

  const afterRange = doc.createRange();
  afterRange.setStartAfter(span);
  afterRange.setEnd(strike, strike.childNodes.length);

  const beforeStrike = strike.cloneNode(false) as HTMLElement;
  const afterStrike = strike.cloneNode(false) as HTMLElement;

  if (!beforeRange.collapsed) {
    beforeStrike.appendChild(beforeRange.extractContents());
  }
  if (!afterRange.collapsed) {
    afterStrike.appendChild(afterRange.extractContents());
  }

  applyStrikethroughDecorationToColoredSpan(span);
  span.remove();

  if (beforeStrike.childNodes.length > 0) {
    parent.insertBefore(beforeStrike, strike);
  }
  parent.insertBefore(span, strike);
  if (afterStrike.childNodes.length > 0) {
    parent.insertBefore(afterStrike, strike);
  }

  parent.removeChild(strike);
}

/**
 * When text color is applied inside <s>/<strike>, the line-through on the
 * strike element uses the strike's inherited color, not the inner span.
 * Move decoration onto the colored span (and split mixed strike runs).
 */
function reconcileStrikethroughTextColor(span: HTMLSpanElement) {
  const color = span.style.color.trim();
  if (!color) return;

  let strike: HTMLElement | null = span.parentElement;
  while (strike && !isStrikeElement(strike)) {
    strike = strike.parentElement;
  }
  if (!strike) return;

  applyStrikethroughDecorationToColoredSpan(span);

  if (strikeSubtreeTextIsWithinSpan(strike, span)) {
    unwrapElement(strike);
    return;
  }

  splitStrikeElementAroundColoredSpan(strike, span);
}

export function reconcileStrikethroughTextColorsInRange(
  editor: HTMLElement,
  range: Range,
) {
  const spans = new Set<HTMLSpanElement>();

  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      if (!(node instanceof HTMLSpanElement)) {
        return NodeFilter.FILTER_SKIP;
      }
      if (!node.style.color.trim()) {
        return NodeFilter.FILTER_SKIP;
      }
      if (!range.intersectsNode(node)) {
        return NodeFilter.FILTER_SKIP;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  while (walker.nextNode()) {
    spans.add(walker.currentNode as HTMLSpanElement);
  }

  for (const span of spans) {
    reconcileStrikethroughTextColor(span);
  }
}

/** Fix saved HTML where <s> wraps colored <span>s (strikethrough line color). */
export function reconcileAllStrikethroughTextColorsInEditor(editor: HTMLElement) {
  const spans = editor.querySelectorAll<HTMLSpanElement>(
    "s span[style], strike span[style]",
  );

  for (const span of spans) {
    if (!span.style.color.trim()) continue;
    reconcileStrikethroughTextColor(span);
  }
}

export function isDefaultAppFont(fontFamily: string) {
  if (!fontFamily.trim()) return true;

  const lower = fontFamily.toLowerCase();
  if (
    lower.includes("sf pro") ||
    lower.includes("sf-pro") ||
    lower.includes("var(--font-sf-pro)") ||
    lower.includes("inter") ||
    lower.includes("var(--font-inter)") ||
    lower.includes("euclid") ||
    lower.includes("var(--font-euclid-circular)")
  ) {
    return true;
  }

  const parts = lower
    .split(",")
    .map((part) => part.trim().replace(/^['"]|['"]$/g, ""));

  const genericFamilies = new Set([
    "",
    "inherit",
    "initial",
    "unset",
    "ui-sans-serif",
    "system-ui",
    "sans-serif",
    "-apple-system",
    "blinkmacsystemfont",
  ]);

  return parts.every(
    (part) =>
      genericFamilies.has(part) ||
      part.includes("sf pro") ||
      part.includes("sf-pro") ||
      part.includes("inter") ||
      part.includes("euclid"),
  );
}

export function isDefaultDetailFontSize(fontSize: string) {
  if (!fontSize.trim()) return true;

  const defaultSizePx = getDefaultDetailFontSizePx();
  const normalized = fontSize.trim().toLowerCase();
  if (
    normalized === "inherit" ||
    normalized === "initial" ||
    normalized === "unset" ||
    normalized === DEFAULT_DETAIL_FONT_SIZE ||
    normalized === `${defaultSizePx}px` ||
    normalized === "1.0625rem"
  ) {
    return true;
  }

  const parsed = Number.parseFloat(normalized);
  if (Number.isFinite(parsed) && Math.round(parsed) === defaultSizePx) {
    return true;
  }

  return false;
}

export function getDefaultAppFontFamily() {
  return "var(--font-app), ui-sans-serif, system-ui, sans-serif";
}

function normalizeFontFamilyName(value: string) {
  return value
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function fontFamiliesMatch(left: string, right: string) {
  const normalizedLeft = normalizeFontFamilyName(left);
  const normalizedRight = normalizeFontFamilyName(right);

  if (!normalizedLeft || !normalizedRight) return false;
  if (normalizedLeft === normalizedRight) return true;

  // Compare the primary family only; generic fallbacks (ui-sans-serif,
  // sans-serif, ...) are shared by many options and caused the default app
  // font to be reported as "Sans Serif".
  const leftPrimary = normalizedLeft.split(",")[0]?.trim();
  const rightPrimary = normalizedRight.split(",")[0]?.trim();

  return Boolean(leftPrimary) && leftPrimary === rightPrimary;
}

function matchesDetailFontFamilyOption(
  normalized: string,
  option: (typeof DETAIL_FONT_FAMILY_OPTIONS)[number],
) {
  if (fontFamiliesMatch(normalized, option.value)) return true;

  switch (option.id) {
    case "inter":
      return /\binter\b/.test(normalized) && !normalized.includes("euclid");
    case "sf-pro":
      return normalized.includes("sf pro") || normalized.includes("sf-pro");
    case "euclid-circular":
      return normalized.includes("euclid");
    case "lora":
      return /\blora\b/.test(normalized);
    case "great-vibes":
      return (
        normalized.includes("great vibes") || normalized.includes("great-vibes")
      );
    default:
      return false;
  }
}

export function matchDetailFontFamilyId(fontFamily: string): DetailFontFamilyId {
  const normalized = normalizeFontFamilyName(fontFamily);

  if (!normalized) {
    return getAppFontFamilyId();
  }

  for (const option of DETAIL_FONT_FAMILY_OPTIONS) {
    if (matchesDetailFontFamilyOption(normalized, option)) {
      return option.id;
    }
  }

  if (
    isDefaultAppFont(fontFamily) ||
    normalized.includes("ui-sans-serif") ||
    normalized.includes("system-ui")
  ) {
    return getAppFontFamilyId();
  }

  if (/\barial\b|\bverdana\b|\bhelvetica\b/.test(normalized)) {
    return "sans-serif";
  }

  if (/\bgeorgia\b|\btimes new roman\b|\btimes\b/.test(normalized)) {
    return "serif";
  }

  if (/\bcourier\b/.test(normalized)) {
    return "monospace";
  }

  return "sans-serif";
}

function parseFontSizePx(fontSize: string) {
  const parsed = Number.parseFloat(fontSize);
  if (!Number.isFinite(parsed)) return getDefaultDetailFontSizePx();

  if (fontSize.trim().toLowerCase().endsWith("rem")) {
    const rootSize = Number.parseFloat(
      getComputedStyle(document.documentElement).fontSize,
    );
    return Math.round(parsed * (Number.isFinite(rootSize) ? rootSize : 16));
  }

  return Math.round(parsed);
}

export function getDefaultDetailFontSizeOption(): DetailFontSizeOption {
  const px = getDefaultDetailFontSizePx();
  if ((DETAIL_FONT_SIZE_OPTIONS as readonly number[]).includes(px)) {
    return px as DetailFontSizeOption;
  }

  let closest: DetailFontSizeOption = DETAIL_FONT_SIZE_OPTIONS[0];
  let closestDistance = Math.abs(px - closest);

  for (const option of DETAIL_FONT_SIZE_OPTIONS) {
    const distance = Math.abs(px - option);
    if (distance < closestDistance) {
      closest = option;
      closestDistance = distance;
    }
  }

  return closest;
}

export function matchDetailFontSize(fontSize: string): DetailFontSizeOption {
  const parsed = parseFontSizePx(fontSize);
  if (isDefaultDetailFontSize(`${parsed}px`)) {
    return getDefaultDetailFontSizeOption();
  }

  let closest: DetailFontSizeOption = DETAIL_FONT_SIZE_OPTIONS[0];
  let closestDistance = Math.abs(parsed - closest);

  for (const option of DETAIL_FONT_SIZE_OPTIONS) {
    const distance = Math.abs(parsed - option);
    if (distance < closestDistance) {
      closest = option;
      closestDistance = distance;
    }
  }

  return closest;
}

function getFontFamilyIdAtNode(
  node: Node | null,
  editor: HTMLElement,
): DetailFontFamilyId {
  if (!node) {
    return getAppFontFamilyId();
  }

  let current: Node | null = node;
  if (current.nodeType === Node.TEXT_NODE) {
    current = current.parentElement;
  }

  while (current && current !== editor) {
    if (!(current instanceof HTMLElement)) {
      current = current.parentNode;
      continue;
    }

    const inlineFamily = current.style.fontFamily;
    if (inlineFamily) {
      return matchDetailFontFamilyId(inlineFamily);
    }

    current = current.parentNode;
  }

  let element: Node | null = node;
  if (element.nodeType === Node.TEXT_NODE) {
    element = element.parentElement;
  }

  while (element && element !== editor) {
    if (element instanceof HTMLElement) {
      return matchDetailFontFamilyId(
        window.getComputedStyle(element).fontFamily,
      );
    }
    element = element.parentNode;
  }

  return getAppFontFamilyId();
}

function collectTextNodesInRange(range: Range) {
  const textNodes: Text[] = [];

  if (range.commonAncestorContainer.nodeType === Node.TEXT_NODE) {
    textNodes.push(range.commonAncestorContainer as Text);
    return textNodes;
  }

  const walker = document.createTreeWalker(
    range.commonAncestorContainer,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        return range.intersectsNode(node)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    },
  );

  while (walker.nextNode()) {
    if (walker.currentNode instanceof Text) {
      textNodes.push(walker.currentNode);
    }
  }

  return textNodes;
}

function hasSelectedTextInRange(textNode: Text, range: Range) {
  const content = textNode.textContent ?? "";
  if (!content) return false;

  const start =
    textNode === range.startContainer ? range.startOffset : 0;
  const end = textNode === range.endContainer ? range.endOffset : content.length;

  return start < end;
}

function collectUniqueFontFamilyIdsInRange(
  range: Range,
  editor: HTMLElement,
): DetailFontFamilyId[] {
  const unique = new Set<DetailFontFamilyId>();

  for (const textNode of collectTextNodesInRange(range)) {
    if (!hasSelectedTextInRange(textNode, range)) {
      continue;
    }

    unique.add(getFontFamilyIdAtNode(textNode, editor));
  }

  return Array.from(unique);
}

function getFontSizeAtNode(
  node: Node | null,
  editor: HTMLElement,
): DetailFontSizeOption {
  if (!node) {
    return getDefaultDetailFontSizeOption();
  }

  let current: Node | null = node;
  if (current.nodeType === Node.TEXT_NODE) {
    current = current.parentElement;
  }

  while (current && current !== editor) {
    if (!(current instanceof HTMLElement)) {
      current = current.parentNode;
      continue;
    }

    const inlineSize = current.style.fontSize;
    if (inlineSize) {
      return matchDetailFontSize(inlineSize);
    }

    current = current.parentNode;
  }

  let element: Node | null = node;
  if (element.nodeType === Node.TEXT_NODE) {
    element = element.parentElement;
  }

  while (element && element !== editor) {
    if (element instanceof HTMLElement) {
      return matchDetailFontSize(window.getComputedStyle(element).fontSize);
    }
    element = element.parentNode;
  }

  return getDefaultDetailFontSizeOption();
}

function collectUniqueFontSizesInRange(
  range: Range,
  editor: HTMLElement,
): DetailFontSizeOption[] {
  const unique = new Set<DetailFontSizeOption>();

  for (const textNode of collectTextNodesInRange(range)) {
    if (!hasSelectedTextInRange(textNode, range)) {
      continue;
    }

    unique.add(getFontSizeAtNode(textNode, editor));
  }

  return Array.from(unique);
}

export function getDetailSelectionFontState(
  editor: HTMLElement,
): DetailSelectionFontState {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !editor.contains(selection.anchorNode)) {
    return {
      familyId: getAppFontFamilyId(),
      size: getDefaultDetailFontSizeOption(),
    };
  }

  const range = selection.getRangeAt(0);
  const anchorNode =
    selection.focusNode ?? selection.anchorNode ?? range.startContainer;
  let familyId: DetailFontFamilyId;
  let size: DetailFontSizeOption;

  if (!selection.isCollapsed && !range.collapsed) {
    const familyIds = collectUniqueFontFamilyIdsInRange(range, editor);

    if (familyIds.length > 1) {
      familyId = "mixed";
    } else if (familyIds.length === 1) {
      familyId = familyIds[0];
    } else {
      familyId = getFontFamilyIdAtNode(range.startContainer, editor);
    }

    const sizes = collectUniqueFontSizesInRange(range, editor);
    if (sizes.length === 1) {
      size = sizes[0];
    } else if (sizes.length > 1) {
      size = getFontSizeAtNode(anchorNode, editor);
    } else {
      size = getFontSizeAtNode(range.startContainer, editor);
    }
  } else {
    familyId = getFontFamilyIdAtNode(anchorNode, editor);
    size = getFontSizeAtNode(anchorNode, editor);
  }

  return { familyId, size };
}

function getLineElementForRange(editor: HTMLElement, range: Range) {
  let node: Node | null = range.commonAncestorContainer;
  if (node.nodeType === Node.TEXT_NODE) {
    node = node.parentNode;
  }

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

function canApplyDetailFont(editor: HTMLElement, range?: Range | null) {
  if (!range) {
    const activeLine = getActiveLineElement(editor);
    return Boolean(activeLine) && !isCodeLine(activeLine);
  }

  const singleLine = getLineElementForRange(editor, range);
  if (singleLine) {
    return !isCodeLine(singleLine);
  }

  // Multi-line selections have the editor as common ancestor.
  return getSelectedBlockLinesInRange(editor, range).some(
    (line) => !isCodeLine(line),
  );
}

function collectElementsInRange(range: Range) {
  const elements = new Set<HTMLElement>();
  const walker = document.createTreeWalker(
    range.commonAncestorContainer,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        return range.intersectsNode(node)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    },
  );

  if (
    range.commonAncestorContainer instanceof HTMLElement &&
    range.intersectsNode(range.commonAncestorContainer)
  ) {
    elements.add(range.commonAncestorContainer);
  }

  while (walker.nextNode()) {
    if (walker.currentNode instanceof HTMLElement) {
      elements.add(walker.currentNode);
    }
  }

  return elements;
}

function rangeHasRemovableInlineTypography(range: Range) {
  for (const element of collectElementsInRange(range)) {
    if (shouldSkipFontNormalization(element)) continue;

    if (
      element.tagName === "FONT" &&
      (element.hasAttribute("size") || element.hasAttribute("face"))
    ) {
      return true;
    }

    if (
      element.style.fontSize &&
      !isDefaultDetailFontSize(element.style.fontSize)
    ) {
      return true;
    }

    if (
      element.style.fontFamily &&
      !isDefaultAppFont(element.style.fontFamily)
    ) {
      return true;
    }
  }

  return false;
}

function resetDetailInlineTypographyInRange(
  editor: HTMLElement,
  range: Range,
): boolean {
  if (!rangeHasRemovableInlineTypography(range)) {
    return false;
  }

  removeStylePropertyFromRange(range.cloneRange(), "fontSize");
  removeStylePropertyFromRange(range.cloneRange(), "fontFamily");
  restoreSelectionRange(range);
  syncListLineMarkerMetricsForRange(editor, range);
  return true;
}

function removeStylePropertyFromRange(
  range: Range,
  property: "fontFamily" | "fontSize" | "color",
): boolean {
  let changed = false;

  for (const element of collectElementsInRange(range)) {
    if (shouldSkipFontNormalization(element)) continue;

    if (property === "fontFamily") {
      const hadFamily =
        element.style.fontFamily.trim() ||
        (element.tagName === "FONT" && element.hasAttribute("face"));
      if (!hadFamily) continue;

      element.style.removeProperty("font-family");
      if (element.tagName === "FONT") {
        element.removeAttribute("face");
      }
      changed = true;
    } else if (property === "fontSize") {
      const hadSize =
        element.style.fontSize.trim() ||
        (element.tagName === "FONT" && element.hasAttribute("size"));
      if (!hadSize) continue;

      element.style.removeProperty("font-size");
      if (element.tagName === "FONT") {
        element.removeAttribute("size");
      }
      changed = true;
    } else {
      const hadColor =
        element.style.color.trim() ||
        (element.tagName === "FONT" && element.hasAttribute("color"));
      if (!hadColor) continue;

      element.style.removeProperty("color");
      if (element.tagName === "FONT") {
        element.removeAttribute("color");
      }
      changed = true;
    }

    cleanupStyledElement(element);
  }

  return changed;
}

function isInlineFormattingElement(element: HTMLElement) {
  if (FORMATTING_TAGS.has(element.tagName)) return true;
  if (element.tagName === "FONT" || element.tagName === "A") return true;
  if (element.style.cssText.trim()) return true;

  return false;
}

function unwrapInlineFormattingAroundText(textNode: Text, boundary: HTMLElement) {
  let parent = textNode.parentNode;

  while (parent instanceof HTMLElement && parent !== boundary) {
    if (!isInlineFormattingElement(parent)) break;
    unwrapElement(parent);
    parent = textNode.parentNode;
  }
}

function cleanupEmptyFormattingInRange(line: HTMLElement, range: Range) {
  const candidates = line.querySelectorAll(
    "span, mark, b, strong, i, em, u, s, strike, font, a",
  );

  for (const element of Array.from(candidates)) {
    if (!(element instanceof HTMLElement)) continue;
    if (!range.intersectsNode(element)) continue;
    if (element.textContent?.length !== 0) continue;

    element.remove();
  }
}

function replaceRangeWithPlainText(
  range: Range,
  line: HTMLElement,
): Text | null {
  const text = range.toString();
  if (!text) {
    if (!range.collapsed) {
      range.deleteContents();
      cleanupEmptyFormattingInRange(line, range);
    }
    return null;
  }

  range.deleteContents();
  const textNode = document.createTextNode(text);
  range.insertNode(textNode);
  unwrapInlineFormattingAroundText(textNode, line);
  cleanupEmptyFormattingInRange(line, range);

  return textNode;
}

export function stripFormattingInSelection(
  editor: HTMLElement,
  savedRange?: Range | null,
): boolean {
  if (savedRange && editor.contains(savedRange.commonAncestorContainer)) {
    restoreSelectionRange(savedRange.cloneRange());
  } else {
    editor.focus();
  }

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  if (!editor.contains(selection.anchorNode)) return false;

  let range = selection.getRangeAt(0).cloneRange();
  if (range.collapsed) return false;

  const removedBackground = removeDetailBackgroundColor(editor, range.cloneRange());
  let removedTextColor = false;

  const selectionAfterBackgroundRemoval = window.getSelection();
  if (
    !selectionAfterBackgroundRemoval?.rangeCount ||
    !selectionAfterBackgroundRemoval.anchorNode ||
    !editor.contains(selectionAfterBackgroundRemoval.anchorNode)
  ) {
    return (
      removedBackground ||
      removeDetailTextColor(editor, savedRange ?? range)
    );
  }

  range = selectionAfterBackgroundRemoval.getRangeAt(0).cloneRange();
  removedTextColor = removeDetailTextColor(editor, range.cloneRange());

  const selectionAfterTextColorRemoval = window.getSelection();
  if (
    selectionAfterTextColorRemoval?.rangeCount &&
    selectionAfterTextColorRemoval.anchorNode &&
    editor.contains(selectionAfterTextColorRemoval.anchorNode)
  ) {
    range = selectionAfterTextColorRemoval.getRangeAt(0).cloneRange();
  }

  const removedInlineColors = removedBackground || removedTextColor;

  if (!range.toString()) {
    return removedInlineColors;
  }

  const lines = getSelectedBlockLinesInRange(editor, range).filter(
    (line) => !isCodeLine(line),
  );
  if (lines.length === 0) return removedInlineColors;

  const lineHeightTargets = lines.filter(
    (line) =>
      !isTitleLine(editor, line) &&
      !line.querySelector(".detail-image-wrapper"),
  );

  const lineSelections = lines
    .map((line) => ({
      line,
      range: getLineSelectionRange(line, range),
    }))
    .filter(({ range: lineRange }) => lineRange.toString().length > 0);

  if (lineSelections.length === 0) {
    return removedInlineColors;
  }

  const insertedNodes: Text[] = [];

  for (const { line, range: lineRange } of lineSelections.reverse()) {
    const textNode = replaceRangeWithPlainText(lineRange, line);
    if (textNode) {
      insertedNodes.unshift(textNode);
    }
  }

  const clearedListTypes = clearListBlockTypesFromLines(lines);
  if (clearedListTypes) {
    renumberNumberedLines(editor);
  }

  const resetLineHeight = resetDetailLineHeightOnLines(lineHeightTargets);

  const nextRange =
    insertedNodes.length > 0
      ? (() => {
          const range = document.createRange();
          range.setStart(insertedNodes[0], 0);
          const lastNode = insertedNodes[insertedNodes.length - 1];
          range.setEnd(lastNode, lastNode.textContent?.length ?? 0);
          return range;
        })()
      : (() => {
          const current = window.getSelection();
          if (
            !current?.rangeCount ||
            !current.anchorNode ||
            !editor.contains(current.anchorNode)
          ) {
            return null;
          }

          return current.getRangeAt(0).cloneRange();
        })();

  if (!nextRange) {
    return removedInlineColors || clearedListTypes || resetLineHeight;
  }

  restoreSelectionRange(nextRange);
  const resetTypography = resetDetailInlineTypographyInRange(editor, nextRange);

  if (insertedNodes.length === 0) {
    return (
      removedInlineColors ||
      clearedListTypes ||
      resetLineHeight ||
      resetTypography
    );
  }

  return true;
}

function getTextNodesInRange(range: Range, editor: HTMLElement) {
  function acceptTextNode(node: Text) {
    if (!editor.contains(node)) return false;
    if (!range.intersectsNode(node)) return false;
    if (node.textContent === "\uFEFF") return false;
    if (shouldSkipFontNormalization(node.parentElement ?? editor)) return false;
    return true;
  }

  const root = range.commonAncestorContainer;
  if (root instanceof Text && acceptTextNode(root)) {
    return [root];
  }

  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!(node instanceof Text)) return NodeFilter.FILTER_REJECT;
      return acceptTextNode(node)
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT;
    },
  });

  while (walker.nextNode()) {
    nodes.push(walker.currentNode as Text);
  }

  return nodes;
}

function getRangeForTextNode(textNode: Text, parentRange: Range) {
  const range = document.createRange();
  range.selectNodeContents(textNode);

  if (parentRange.compareBoundaryPoints(Range.START_TO_START, range) > 0) {
    range.setStart(parentRange.startContainer, parentRange.startOffset);
  }

  if (parentRange.compareBoundaryPoints(Range.END_TO_END, range) < 0) {
    range.setEnd(parentRange.endContainer, parentRange.endOffset);
  }

  return range;
}

function createStyledSpan(styles: {
  fontFamily?: string;
  fontSize?: string;
  color?: string;
  backgroundColor?: string;
}) {
  const span = document.createElement("span");

  if (styles.fontFamily) {
    span.style.fontFamily = styles.fontFamily;
  }

  if (styles.fontSize) {
    span.style.fontSize = styles.fontSize;
  }

  if (styles.color) {
    span.style.color = styles.color;
  }

  if (styles.backgroundColor) {
    span.style.backgroundColor = styles.backgroundColor;
  }

  return span;
}

function surroundRangeWithSpan(range: Range, span: HTMLSpanElement) {
  if (range.collapsed || !range.toString()) return null;

  try {
    range.surroundContents(span);
    return span;
  } catch {
    const fragment = range.extractContents();
    if (!fragment.textContent) return null;

    span.appendChild(fragment);
    range.insertNode(span);
    return span;
  }
}

function restoreSelectionRange(range: Range) {
  const selection = window.getSelection();
  if (!selection) return;

  selection.removeAllRanges();
  selection.addRange(range);
}

function isRangeInEditor(editor: HTMLElement, range: Range) {
  try {
    return editor.contains(range.commonAncestorContainer);
  } catch {
    return false;
  }
}

function hasRangeText(range: Range) {
  return !range.collapsed && range.toString().length > 0;
}

function resolveApplyRange(editor: HTMLElement, savedRange?: Range | null) {
  const selection = window.getSelection();
  const currentInEditor =
    selection?.rangeCount &&
    selection.anchorNode &&
    editor.contains(selection.anchorNode)
      ? selection.getRangeAt(0)
      : null;
  const savedInEditor =
    savedRange && isRangeInEditor(editor, savedRange)
      ? savedRange.cloneRange()
      : null;

  if (currentInEditor && hasRangeText(currentInEditor)) {
    return currentInEditor.cloneRange();
  }

  if (savedInEditor && hasRangeText(savedInEditor)) {
    return savedInEditor;
  }

  if (currentInEditor) {
    return currentInEditor.cloneRange();
  }

  if (savedInEditor) {
    return savedInEditor;
  }

  return null;
}

function applyStyleToSelection(
  editor: HTMLElement,
  styles: {
    fontFamily?: string;
    fontSize?: string;
    color?: string;
    backgroundColor?: string;
  },
  savedRange?: Range | null,
) {
  if (savedRange) {
    restoreSelectionRange(savedRange);
  }

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  if (!editor.contains(selection.anchorNode)) return false;

  editor.focus();
  const parentRange = selection.getRangeAt(0).cloneRange();

  if (parentRange.collapsed) {
    const span = createStyledSpan(styles);
    span.appendChild(document.createTextNode("\uFEFF"));
    parentRange.insertNode(span);

    const textNode = span.firstChild;
    if (!textNode) return false;

    const nextRange = document.createRange();
    nextRange.setStart(textNode, textNode.textContent?.length ?? 0);
    nextRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(nextRange);
    return true;
  }

  const textNodes = getTextNodesInRange(parentRange, editor);
  if (textNodes.length === 0) return false;

  const wrappedSpans: HTMLSpanElement[] = [];

  for (let index = textNodes.length - 1; index >= 0; index -= 1) {
    const textNode = textNodes[index];
    const nodeRange = getRangeForTextNode(textNode, parentRange);
    const wrapped = surroundRangeWithSpan(
      nodeRange,
      createStyledSpan(styles),
    );

    if (wrapped) {
      wrappedSpans.push(wrapped);
    }
  }

  if (wrappedSpans.length === 0) return false;

  if (styles.color) {
    for (const wrapped of wrappedSpans) {
      reconcileStrikethroughTextColor(wrapped);
    }
  }

  const selectionRange = document.createRange();
  selectionRange.setStartBefore(wrappedSpans[wrappedSpans.length - 1]);
  selectionRange.setEndAfter(wrappedSpans[0]);
  selection.removeAllRanges();
  selection.addRange(selectionRange);
  return true;
}

export function applyDetailFontFamily(
  editor: HTMLElement,
  familyId: DetailFontFamilyId,
  savedRange?: Range | null,
) {
  const range = resolveApplyRange(editor, savedRange);
  if (!range) return false;

  editor.focus();
  restoreSelectionRange(range);

  if (!canApplyDetailFont(editor, range)) return false;

  if (familyId === "mixed") return false;

  const fontFamily = getDetailFontFamilyValue(familyId);
  if (!fontFamily) return false;

  if (familyId === getAppFontFamilyId()) {
    removeStylePropertyFromRange(range.cloneRange(), "fontFamily");
    restoreSelectionRange(range);
    return true;
  }

  return applyStyleToSelection(editor, { fontFamily }, range);
}

export function stripDefaultAppFontFamiliesInEditor(editor: HTMLElement) {
  const styled = editor.querySelectorAll<HTMLElement>("[style]");
  for (const element of styled) {
    if (shouldSkipFontNormalization(element)) continue;

    const family = element.style.fontFamily;
    if (!family || !isDefaultAppFont(family)) continue;

    element.style.removeProperty("font-family");
    cleanupStyledElement(element);
  }
}

/**
 * Highlights the selection by wrapping its text nodes in background-color spans.
 * Unlike `document.execCommand("hiliteColor")` this never restructures block
 * lines, so multi-line selections cannot gain extra lines.
 */
export function applyDetailBackgroundColor(
  editor: HTMLElement,
  color: string,
  savedRange?: Range | null,
) {
  const range = resolveApplyRange(editor, savedRange);
  if (!range || range.collapsed) return false;

  editor.focus();
  restoreSelectionRange(range);

  if (!canApplyDetailFont(editor, range)) return false;

  return applyStyleToSelection(editor, { backgroundColor: color }, range);
}

function getInlineBackgroundColor(element: HTMLElement) {
  const inlineBg = element.style.backgroundColor.trim();
  if (inlineBg) return inlineBg;

  const styleAttr = element.getAttribute("style");
  if (!styleAttr) return null;

  const colorMatch = styleAttr.match(
    /(?:^|;)\s*background-color:\s*([^;]+)/i,
  );
  if (colorMatch?.[1]?.trim()) {
    return colorMatch[1].trim();
  }

  const shorthandMatch = styleAttr.match(/(?:^|;)\s*background:\s*([^;]+)/i);
  const shorthand = shorthandMatch?.[1]?.trim();
  if (!shorthand) return null;

  if (/^(none|transparent|initial|inherit|unset)$/i.test(shorthand)) {
    return null;
  }

  return shorthand;
}

export function removeDetailBackgroundColor(
  editor: HTMLElement,
  savedRange?: Range | null,
) {
  const range = resolveApplyRange(editor, savedRange);
  if (!range) return false;

  editor.focus();
  restoreSelectionRange(range);

  const startContainer = range.startContainer;
  const startOffset = range.startOffset;
  const endContainer = range.endContainer;
  const endOffset = range.endOffset;

  const elements = Array.from(
    editor.querySelectorAll<HTMLElement>("mark, span, font"),
  ).filter((element) => range.intersectsNode(element));

  let changed = false;

  for (const element of elements) {
    if (shouldSkipFontNormalization(element)) continue;

    if (element.tagName === "MARK") {
      unwrapElement(element);
      changed = true;
      continue;
    }

    const background = getInlineBackgroundColor(element);
    if (
      !background ||
      background === "transparent" ||
      background === "rgba(0, 0, 0, 0)"
    ) {
      continue;
    }

    element.style.removeProperty("background-color");
    element.style.removeProperty("background");
    cleanupStyledElement(element);
    changed = true;
  }

  try {
    const nextRange = document.createRange();
    nextRange.setStart(startContainer, startOffset);
    nextRange.setEnd(endContainer, endOffset);
    restoreSelectionRange(nextRange);
  } catch {
    restoreSelectionRange(range);
  }

  return changed;
}

export function removeDetailTextColor(
  editor: HTMLElement,
  savedRange?: Range | null,
) {
  const range = resolveApplyRange(editor, savedRange);
  if (!range) return false;

  editor.focus();
  restoreSelectionRange(range);

  const startContainer = range.startContainer;
  const startOffset = range.startOffset;
  const endContainer = range.endContainer;
  const endOffset = range.endOffset;

  const changed = removeStylePropertyFromRange(range.cloneRange(), "color");

  try {
    const nextRange = document.createRange();
    nextRange.setStart(startContainer, startOffset);
    nextRange.setEnd(endContainer, endOffset);
    restoreSelectionRange(nextRange);
  } catch {
    restoreSelectionRange(range);
  }

  return changed;
}

export function applyDetailTextColor(
  editor: HTMLElement,
  color: string,
  savedRange?: Range | null,
) {
  const range = resolveApplyRange(editor, savedRange);
  if (!range) return false;

  editor.focus();
  restoreSelectionRange(range);

  if (!canApplyDetailFont(editor, range)) return false;

  if (!color.trim()) {
    removeStylePropertyFromRange(range.cloneRange(), "color");
    restoreSelectionRange(range);
    return true;
  }

  return applyStyleToSelection(editor, { color }, range);
}

export type ApplyDetailFontSizeOptions = {
  /** Live toolbar previews should not animate; committed applies default to true. */
  animate?: boolean;
};

export function applyDetailFontSize(
  editor: HTMLElement,
  size: DetailFontSizeOption,
  savedRange?: Range | null,
  options?: ApplyDetailFontSizeOptions,
) {
  const range = resolveApplyRange(editor, savedRange);
  if (!range) return false;

  editor.focus();
  restoreSelectionRange(range);

  if (!canApplyDetailFont(editor, range)) return false;

  // The new size is applied instantly; lines that move glide into place (FLIP).
  const applied = runWithDetailLineFlip(
    editor,
    () => {
      let didApply = false;

      if (size === getDefaultDetailFontSizePx()) {
        removeStylePropertyFromRange(range.cloneRange(), "fontSize");
        restoreSelectionRange(range);
        didApply = true;
      } else {
        didApply = applyStyleToSelection(
          editor,
          { fontSize: `${size}px` },
          range,
        );
      }

      if (didApply) {
        syncListLineMarkerMetricsForRange(editor, range);
      }

      return didApply;
    },
    { animate: options?.animate },
  );

  return applied;
}

/**
 * Live font-size slider preview: update inline size in place (no baseline HTML
 * reset) so dragging stays smooth. Call only while text-color preview markers
 * are active.
 */
function setExplicitFontSizeOnRangeElements(
  range: Range,
  size: DetailFontSizeOption,
): boolean {
  const sizePx =
    size === getDefaultDetailFontSizePx() ? null : `${size}px`;
  let changed = false;

  for (const element of collectElementsInRange(range)) {
    if (shouldSkipFontNormalization(element)) continue;

    const hasExplicitSize =
      element.style.fontSize.trim() ||
      (element.tagName === "FONT" && element.hasAttribute("size"));
    if (!hasExplicitSize) continue;

    if (sizePx) {
      if (element.style.fontSize !== sizePx) {
        element.style.fontSize = sizePx;
        changed = true;
      }
    } else {
      element.style.removeProperty("font-size");
      if (element.tagName === "FONT") {
        element.removeAttribute("size");
      }
      cleanupStyledElement(element);
      changed = true;
    }
  }

  return changed;
}

export function applyDetailFontSizeLivePreview(
  editor: HTMLElement,
  size: DetailFontSizeOption,
  contentRange: Range,
): boolean {
  return runWithDetailLineFlip(
    editor,
    () => {
      const range = contentRange.cloneRange();
      if (!canApplyDetailFont(editor, range)) return false;

      if (setExplicitFontSizeOnRangeElements(range, size)) {
        syncListLineMarkerMetricsForRange(editor, range);
        return true;
      }

      editor.focus({ preventScroll: true });
      restoreSelectionRange(range);

      if (size === getDefaultDetailFontSizePx()) {
        removeStylePropertyFromRange(range.cloneRange(), "fontSize");
        restoreSelectionRange(range);
      } else {
        removeStylePropertyFromRange(range.cloneRange(), "fontSize");
        restoreSelectionRange(range);
        if (!applyStyleToSelection(editor, { fontSize: `${size}px` }, range)) {
          return false;
        }
      }

      syncListLineMarkerMetricsForRange(editor, range);
      return true;
    },
    { animate: false },
  );
}

function shouldSkipFontNormalization(element: Element) {
  const line = element.closest(`.${DETAIL_LINE_CLASS}`);
  if (!(line instanceof HTMLElement)) return false;

  return isCodeLine(line) || Boolean(element.closest(".detail-image-wrapper"));
}

function cleanupStyledElement(element: HTMLElement) {
  if (!element.style.cssText.trim()) {
    element.removeAttribute("style");
  }

  if (
    element.attributes.length === 0 &&
    (element.tagName === "SPAN" || element.tagName === "FONT")
  ) {
    unwrapElement(element);
  }
}

function normalizePastedElement(element: HTMLElement) {
  element.removeAttribute("contenteditable");
  element.removeAttribute("spellcheck");
  element.removeAttribute("autocorrect");
  element.removeAttribute("autocapitalize");
  element.draggable = false;

  if (element.hasAttribute("style")) {
    element.style.removeProperty("user-select");
    element.style.removeProperty("-webkit-user-select");
    element.style.removeProperty("-moz-user-select");
    element.style.removeProperty("pointer-events");

    if (!element.style.cssText.trim()) {
      element.removeAttribute("style");
    }
  }

  if (element.classList.contains(DETAIL_LINE_CLASS)) {
    delete element.dataset.lineId;
    delete element.dataset.lineType;
    delete element.dataset.listNumber;
    delete element.dataset.checked;
    delete element.dataset.empty;
    delete element.dataset.bodyPlaceholder;
    element.classList.remove(DETAIL_LINE_CLASS);
  }
}

export function sanitizePastedHtml(html: string) {
  const doc = new DOMParser().parseFromString(
    sanitizePastedHtmlCore(html),
    "text/html",
  );

  for (const line of [
    ...doc.body.querySelectorAll(`.${DETAIL_LINE_CLASS}`),
  ]) {
    if (line instanceof HTMLElement) {
      unwrapElement(line);
    }
  }

  for (const element of doc.body.querySelectorAll("*")) {
    if (element instanceof HTMLElement) {
      normalizePastedElement(element);
    }
  }

  return doc.body.innerHTML;
}

function elementHasPasteFormatting(element: HTMLElement) {
  if (FORMATTING_TAGS.has(element.tagName)) return true;

  if (element.tagName === "FONT") {
    if (element.hasAttribute("face") || element.hasAttribute("size")) {
      return true;
    }
  }

  const style = element.style;
  if (style.fontFamily && !isDefaultAppFont(style.fontFamily)) return true;
  if (style.fontSize && !isDefaultDetailFontSize(style.fontSize)) return true;
  if (
    style.fontWeight &&
    style.fontWeight !== "normal" &&
    style.fontWeight !== "400"
  ) {
    return true;
  }
  if (style.fontStyle && style.fontStyle !== "normal") return true;
  if (style.textDecoration && style.textDecoration !== "none") return true;
  if (style.color) return true;
  if (style.backgroundColor) return true;

  return false;
}

export function pastedHtmlHasFormatting(html: string) {
  const sanitized = sanitizePastedHtml(html);
  if (!sanitized.trim()) return false;

  const doc = new DOMParser().parseFromString(sanitized, "text/html");
  const body = doc.body;

  for (const element of body.querySelectorAll("*")) {
    if (!(element instanceof HTMLElement)) continue;
    if (elementHasPasteFormatting(element)) return true;
  }

  return false;
}

export function markPasteBatch(root: ParentNode, pasteId: string) {
  if (root instanceof HTMLElement) {
    root.dataset.pasteBatch = pasteId;
  }

  for (const element of root.querySelectorAll("*")) {
    if (element instanceof HTMLElement) {
      element.dataset.pasteBatch = pasteId;
    }
  }
}

export function preparePasteFragment(html: string, pasteId: string) {
  const template = document.createElement("template");
  template.innerHTML = sanitizePastedHtml(html);

  const fragment = document.createDocumentFragment();

  while (template.content.firstChild) {
    const node = template.content.firstChild;

    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.textContent?.trim()) {
        fragment.appendChild(node);
        continue;
      }

      const span = document.createElement("span");
      span.dataset.pasteBatch = pasteId;
      span.appendChild(node);
      fragment.appendChild(span);
      continue;
    }

    if (node instanceof HTMLElement) {
      markPasteBatch(node, pasteId);
    }

    fragment.appendChild(node);
  }

  return fragment;
}

export function insertPasteFragmentAtSelection(fragment: DocumentFragment) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;

  const range = selection.getRangeAt(0);
  range.deleteContents();

  const lastInsertedNode = fragment.lastChild;
  range.insertNode(fragment);

  if (!lastInsertedNode) return;

  range.setStartAfter(lastInsertedNode);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

function getPasteBatchSelector(pasteId: string) {
  return `[${PASTE_BATCH_ATTR}="${pasteId}"]`;
}

function cleanupPasteBatchElement(element: HTMLElement) {
  if (!element.style.cssText.trim()) {
    element.removeAttribute("style");
  }

  if (
    element.attributes.length === 1 &&
    element.hasAttribute(PASTE_BATCH_ATTR)
  ) {
    if (element.tagName === "SPAN" || element.tagName === "FONT") {
      unwrapElement(element);
    }
  }
}

export function stripFormattingInPasteBatch(
  editor: HTMLElement,
  pasteId: string,
) {
  let changed = false;
  const selector = getPasteBatchSelector(pasteId);
  const elements = Array.from(editor.querySelectorAll(selector)) as HTMLElement[];

  for (const element of [...elements].reverse()) {
    if (shouldSkipFontNormalization(element)) continue;

    if (FORMATTING_TAGS.has(element.tagName)) {
      unwrapElement(element);
      changed = true;
      continue;
    }

    if (element.tagName === "FONT") {
      unwrapElement(element);
      changed = true;
      continue;
    }

    if (element.hasAttribute("style")) {
      element.removeAttribute("style");
      changed = true;
    }

    cleanupPasteBatchElement(element);
  }

  return changed;
}

export function resetFontFamilyInPasteBatch(
  editor: HTMLElement,
  pasteId: string,
) {
  let changed = false;
  const selector = getPasteBatchSelector(pasteId);

  for (const element of Array.from(editor.querySelectorAll(selector))) {
    if (!(element instanceof HTMLElement)) continue;
    if (shouldSkipFontNormalization(element)) continue;

    if (element.tagName === "FONT" && element.hasAttribute("face")) {
      element.removeAttribute("face");
      changed = true;
    }

    if (element.style.fontFamily) {
      element.style.removeProperty("font-family");
      changed = true;
    }

    cleanupPasteBatchElement(element);
  }

  return changed;
}

export function resetFontSizeInPasteBatch(
  editor: HTMLElement,
  pasteId: string,
) {
  let changed = false;
  const selector = getPasteBatchSelector(pasteId);

  for (const element of Array.from(editor.querySelectorAll(selector))) {
    if (!(element instanceof HTMLElement)) continue;
    if (shouldSkipFontNormalization(element)) continue;

    if (element.tagName === "FONT" && element.hasAttribute("size")) {
      element.removeAttribute("size");
      changed = true;
    }

    if (element.style.fontSize) {
      element.style.removeProperty("font-size");
      changed = true;
    }

    cleanupPasteBatchElement(element);
  }

  return changed;
}

export function getPasteBatchPromptPosition(
  editor: HTMLElement,
  wrapper: HTMLElement,
  pasteId: string,
) {
  const selector = getPasteBatchSelector(pasteId);
  const lines = Array.from(
    editor.querySelectorAll(`:scope > .${DETAIL_LINE_CLASS}`),
  ).filter((line) => line.querySelector(selector));

  const targetLine = lines.at(-1);
  const wrapperRect = wrapper.getBoundingClientRect();

  if (targetLine instanceof HTMLElement) {
    const lineRect = targetLine.getBoundingClientRect();
    return {
      top: Math.max(8, lineRect.bottom - wrapperRect.top + 8),
      left: Math.max(8, lineRect.left - wrapperRect.left),
    };
  }

  const lastBatchElement = editor.querySelector(selector);
  if (lastBatchElement instanceof HTMLElement) {
    const rect = lastBatchElement.getBoundingClientRect();
    return {
      top: Math.max(8, rect.bottom - wrapperRect.top + 8),
      left: Math.max(8, rect.left - wrapperRect.left),
    };
  }

  return { top: 12, left: 12 };
}

export function clearPasteBatchMarkers(editor: HTMLElement, pasteId: string) {
  for (const element of Array.from(
    editor.querySelectorAll(getPasteBatchSelector(pasteId)),
  )) {
    if (element instanceof HTMLElement) {
      delete element.dataset.pasteBatch;
    }
  }
}

export function clearAllPasteBatchMarkers(editor: HTMLElement) {
  for (const element of Array.from(
    editor.querySelectorAll(`[${PASTE_BATCH_ATTR}]`),
  )) {
    if (element instanceof HTMLElement) {
      delete element.dataset.pasteBatch;
    }
  }
}

export function normalizeEditorFonts(editor: HTMLElement) {
  let changed = false;

  for (const element of Array.from(editor.querySelectorAll("font"))) {
    if (!(element instanceof HTMLElement)) continue;
    if (shouldSkipFontNormalization(element)) continue;

    if (element.hasAttribute("face")) {
      element.removeAttribute("face");
      changed = true;
    }

    if (element.style.fontFamily) {
      element.style.removeProperty("font-family");
      changed = true;
    }

    if (
      element.attributes.length === 0 ||
      (element.attributes.length === 1 &&
        element.hasAttribute("style") &&
        !element.style.cssText.trim())
    ) {
      unwrapElement(element);
      changed = true;
      continue;
    }

    cleanupStyledElement(element);
  }

  for (const element of Array.from(editor.querySelectorAll("[style*='font']"))) {
    if (!(element instanceof HTMLElement)) continue;
    if (shouldSkipFontNormalization(element)) continue;

    const fontFamily = element.style.fontFamily;
    if (fontFamily && !isDefaultAppFont(fontFamily)) {
      element.style.removeProperty("font-family");
      changed = true;
      cleanupStyledElement(element);
    }
  }

  return changed;
}
