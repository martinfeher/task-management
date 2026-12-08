/**
 * External clipboard HTML → task detail lines.
 *
 * Pipeline: strip Office cruft → inline `<style>` text colors (Pages/Word) →
 * split into paste line parts → sanitize (allowlisted tags, inline `color` only) →
 * insert into `.detail-line` nodes. See `lib/clipboard-html-fixtures/README.md`.
 */
/** Industry-standard clipboard text limit (512 KB). */
export const MAX_PASTE_TEXT_BYTES = 512 * 1024;

const FORMATTING_TAGS = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "SUB",
  "SUP",
]);

const ALLOWED_PASTE_TAGS = new Set([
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
  "A",
  "BR",
  "SPAN",
  "P",
  "DIV",
  "UL",
  "OL",
  "LI",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
  "IMG",
  "FONT",
]);

const BLOCK_PASTE_TAGS = new Set([
  "P",
  "DIV",
  "UL",
  "OL",
  "LI",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
]);

/** Sanitized inline `code` from prose (not full code blocks). */
export const INLINE_PASTE_CODE_CLASS = "detail-paste-inline-code";

const PASTE_CODE_LANGUAGE_LABEL =
  /^(php|javascript|typescript|python|java|sql|bash|shell|json|html|css|rust|go|csharp|c\+\+|c#|ruby|swift|kotlin|tsx|jsx|yaml|yml|markdown|md|text|plain)$/i;

const DANGEROUS_PASTE_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "META",
  "LINK",
  "HEAD",
  "TITLE",
  "IFRAME",
  "OBJECT",
  "EMBED",
  "FORM",
  "BUTTON",
  "BASE",
  "SVG",
  "MATH",
  "NOSCRIPT",
  "TEMPLATE",
  "FRAME",
  "FRAMESET",
]);

export type PasteLinePart = {
  html: string;
  lineType?:
    | "text"
    | "h1"
    | "h2"
    | "h3"
    | "bullet"
    | "numbered"
    | "checklist"
    | "image"
    | "code";
  checked?: boolean;
  listIndent?: number;
  /** Block indent for text / heading lines (`data-text-indent`). */
  textIndent?: number;
  /**
   * Original leading whitespace that was converted to `textIndent`; restored
   * if the line later turns out to be code.
   */
  leadingWhitespace?: string;
  /** Safe CSS line-height for body lines from external paste (e.g. 1.6). */
  lineHeight?: string;
};

export type SanitizePastedHtmlOptions = {
  mode?: "default" | "externalCode" | "externalBody";
};

const DEFAULT_SANITIZE_OPTIONS: SanitizePastedHtmlOptions = { mode: "default" };

/** Marks clipboard HTML produced by our editor copy handler. */
export const DETAIL_CLIPBOARD_ROOT_ATTR = "data-todolist-detail-lines";

const DETAIL_LINE_CLASS = "detail-line";

export function isDetailLinesClipboardHtml(html: string) {
  return html.includes(DETAIL_CLIPBOARD_ROOT_ATTR);
}

const DETAIL_CLIPBOARD_CHROME_SELECTOR =
  ".detail-image-delete, .detail-image-crop, .detail-image-annotate, .detail-image-extract-text, .detail-image-gif-toggle, .detail-image-gif-title, .detail-image-resize-handles, [data-resize], [data-pdf-preview-resize], .detail-pdf-preview-resize-handle";

/** Keeps editor structure (image wrappers, sizes) for in-app copy/paste. */
export function prepareDetailLinesClipboardLineHtml(html: string) {
  const trimmed = html.trim();
  if (!trimmed) return "<br>";

  const container = document.createElement("div");
  container.innerHTML = trimmed;

  container
    .querySelectorAll(DETAIL_CLIPBOARD_CHROME_SELECTOR)
    .forEach((node) => node.remove());

  container
    .querySelectorAll("script, style, iframe, object, embed")
    .forEach((node) => node.remove());

  container.querySelectorAll("*").forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    for (const attribute of [...node.attributes]) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith("on")) {
        node.removeAttribute(attribute.name);
      }
    }
    node.removeAttribute("contenteditable");
    node.removeAttribute("spellcheck");
    node.removeAttribute("draggable");
  });

  return container.innerHTML.trim() || "<br>";
}

function getDetailLinePasteHtml(element: HTMLElement) {
  const clone = element.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(`.${DETAIL_LINE_CLASS}`)
    .forEach((nestedLine) => nestedLine.remove());

  return clone.innerHTML.trim() || "<br>";
}

function detailLineElementToPastePart(element: HTMLElement): PasteLinePart {
  const rawType = element.dataset.lineType;
  const lineType =
    rawType && rawType !== "text"
      ? (rawType as PasteLinePart["lineType"])
      : undefined;
  const listIndent = Number.parseInt(element.dataset.listIndent ?? "0", 10);
  const textIndent = Number.parseInt(element.dataset.textIndent ?? "0", 10);

  return {
    html: getDetailLinePasteHtml(element),
    lineType,
    checked:
      lineType === "checklist"
        ? element.dataset.checked === "true"
        : undefined,
    listIndent: listIndent > 0 ? listIndent : undefined,
    textIndent: textIndent > 0 ? textIndent : undefined,
  };
}

function detailLinesHtmlToPasteLineParts(html: string): PasteLinePart[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const root = doc.body.querySelector(`[${DETAIL_CLIPBOARD_ROOT_ATTR}]`);
  const scope = root ?? doc.body;

  // Browsers often re-nest sibling `.detail-line` elements when reading
  // clipboard HTML back, so collect every line under the root in document
  // order — not just direct children.
  const lineElements = [...scope.querySelectorAll(`.${DETAIL_LINE_CLASS}`)].filter(
    (element): element is HTMLElement => element instanceof HTMLElement,
  );

  return lineElements.map(detailLineElementToPastePart);
}

function pasteHtmlHasInlineFormatting(html: string) {
  const sanitized = sanitizePastedHtml(html);
  if (!sanitized.trim()) return false;

  if (/<(b|strong|i|em|u|s|strike|mark)\b/i.test(sanitized)) {
    return true;
  }

  const doc = new DOMParser().parseFromString(sanitized, "text/html");
  for (const element of doc.body.querySelectorAll("*")) {
    if (!(element instanceof HTMLElement)) continue;
    if (isBoldStyle(element.style) || isItalicStyle(element.style)) {
      return true;
    }
    if (element.style.color || element.style.backgroundColor) {
      return true;
    }
  }

  return false;
}

/** Prefer HTML parts when clipboard HTML carries structure or inline formatting. */
export function shouldPreferHtmlPasteParts(html: string) {
  if (/<(ul|ol)\b/i.test(html)) return true;
  if (pasteHtmlHasInlineFormatting(html)) return true;
  if (pastedHtmlHasExternalCodeBlocks(html)) return true;
  if (pastedClipboardHtmlHasTextColor(html)) return true;
  return false;
}

function plainLineShouldRetainBold(line: string) {
  return /^\d+[.)]\s+\S/.test(line);
}

function lineHtmlIsFullyBold(html: string) {
  if (!html.trim() || typeof DOMParser === "undefined") {
    return false;
  }

  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root?.textContent?.trim()) {
    return false;
  }

  const textNodes: Text[] = [];
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.textContent?.trim()) {
      textNodes.push(node as Text);
    }
    node = walker.nextNode();
  }

  if (textNodes.length === 0) {
    return false;
  }

  return textNodes.every((textNode) => {
    let parent: HTMLElement | null = textNode.parentElement;
    while (parent && parent !== root) {
      if (parent.tagName === "STRONG" || parent.tagName === "B") {
        return true;
      }
      parent = parent.parentElement;
    }
    return false;
  });
}

function stripOuterBoldTags(html: string) {
  let current = html.trim();

  while (current) {
    const match = current.match(/^<(strong|b)(\s[^>]*)?>([\s\S]*)<\/\1>$/i);
    if (!match) break;
    current = match[3].trim();
  }

  return current || "<br>";
}

function lineHtmlStartsWithBoldWord(html: string) {
  if (!html.trim() || typeof DOMParser === "undefined") {
    return false;
  }

  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) {
    return false;
  }

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNode = walker.nextNode() as Text | null;
  if (!textNode?.textContent?.trim()) {
    return false;
  }

  if (!/^(\s*)(\S+)/.test(textNode.textContent)) {
    return false;
  }

  let parent: HTMLElement | null = textNode.parentElement;
  while (parent && parent !== root) {
    if (parent.tagName === "STRONG" || parent.tagName === "B") {
      return true;
    }
    if (isBoldStyle(parent.style)) {
      return true;
    }
    parent = parent.parentElement;
  }

  return false;
}

function unboldFirstWordInLineHtml(html: string) {
  if (typeof DOMParser === "undefined") {
    return html;
  }

  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) {
    return html;
  }

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNode = walker.nextNode() as Text | null;
  if (!textNode?.textContent) {
    return html;
  }

  const content = textNode.textContent;
  const wordMatch = content.match(/^(\s*)(\S+)([\s\S]*)$/);
  if (!wordMatch) {
    return html;
  }

  const [, leading, word, remainder] = wordMatch;
  let parent: HTMLElement | null = textNode.parentElement;
  let boldElement: HTMLElement | null = null;

  while (parent && parent !== root) {
    if (parent.tagName === "STRONG" || parent.tagName === "B") {
      boldElement = parent;
      break;
    }
    parent = parent.parentElement;
  }

  if (!boldElement) {
    return html;
  }

  textNode.textContent = `${leading}${remainder}`;

  const wordText = doc.createTextNode(word);
  boldElement.parentNode?.insertBefore(wordText, boldElement);

  if (!textNode.textContent?.trim() && !boldElement.textContent?.trim()) {
    boldElement.remove();
  }

  return root.innerHTML.trim() || "<br>";
}

function getPlainTextLines(plainText: string) {
  const lines = normalizeClipboardPlainText(plainText).split("\n");
  if (lines.length > 1 && lines.at(-1) === "") {
    lines.pop();
  }
  return lines;
}

function isPasteListLineType(lineType: PasteLinePart["lineType"]) {
  return lineType === "bullet" || lineType === "numbered" || lineType === "checklist";
}

export function normalizeMultiLinePasteBoldParts(
  parts: PasteLinePart[],
  plainText?: string | null,
) {
  if (parts.length <= 2) {
    return parts;
  }

  const plainLines = plainText?.trim() ? getPlainTextLines(plainText) : [];
  const expectedBoldLines = plainLines.filter((line) =>
    plainLineShouldRetainBold(line.trim()),
  ).length;
  const fullyBoldParts = parts.filter((part) => lineHtmlIsFullyBold(part.html));
  const hasBoldBleed = fullyBoldParts.length > expectedBoldLines;
  // Index-based plain/HTML matching is only meaningful when line counts agree
  // (plain text often has blank lines the HTML parts do not).
  const plainLinesAlignWithParts = plainLines.length === parts.length;

  return parts.map((part, index) => {
    const plainLine = plainLines[index]?.trim() ?? "";
    let html = part.html;

    if (
      hasBoldBleed &&
      lineHtmlIsFullyBold(html) &&
      plainLine &&
      !plainLineShouldRetainBold(plainLine)
    ) {
      html = stripOuterBoldTags(html);
    }

    if (
      hasBoldBleed &&
      index === 0 &&
      parts.length > 2 &&
      plainLine &&
      !plainLineShouldRetainBold(plainLine) &&
      lineHtmlStartsWithBoldWord(html)
    ) {
      html = unboldFirstWordInLineHtml(html);
    }

    if (
      plainLinesAlignWithParts &&
      !isPasteListLineType(part.lineType) &&
      plainLine &&
      plainLineShouldRetainBold(plainLine) &&
      !lineHtmlIsFullyBold(html)
    ) {
      html = `<strong>${html}</strong>`;
    }

    return html === part.html ? part : { ...part, html: html.trim() || "<br>" };
  });
}

function elementSubtreeContainsTextNewline(element: HTMLElement) {
  const walker = element.ownerDocument.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT,
  );
  let node = walker.nextNode();
  while (node) {
    if (node.textContent?.includes("\n")) {
      return true;
    }
    node = walker.nextNode();
  }
  return false;
}

function splitNodeChildrenOnTextNewlines(
  nodes: Node[],
  frames: PasteFormatFrame[],
  doc: Document,
  segments: string[],
) {
  let currentNodes: Node[] = [];

  const flush = () => {
    if (currentNodes.length === 0) {
      return;
    }

    const html = wrapNodesInFormatFrames(currentNodes, frames, doc);
    if (html) {
      segments.push(html);
    }
    currentNodes = [];
  };

  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      if (!text.includes("\n")) {
        if (text) {
          currentNodes.push(doc.createTextNode(text));
        }
        continue;
      }

      const pieces = text.split("\n");
      for (let index = 0; index < pieces.length; index += 1) {
        if (pieces[index]) {
          currentNodes.push(doc.createTextNode(pieces[index]!));
        }
        if (index < pieces.length - 1) {
          flush();
        }
      }
      continue;
    }

    if (node instanceof HTMLElement) {
      if (elementSubtreeContainsTextNewline(node)) {
        flush();
        const childFrames = shouldAddFormatFrameWhenSplittingOnBreaks(node)
          ? [...frames, createPasteFormatFrame(node)]
          : frames;
        splitNodeChildrenOnTextNewlines(
          [...node.childNodes],
          childFrames,
          doc,
          segments,
        );
        continue;
      }

      currentNodes.push(node.cloneNode(true));
      continue;
    }

    currentNodes.push(node.cloneNode(true));
  }

  flush();
}

/** Split HTML on literal newline characters while keeping per-line inline formatting. */
function splitHtmlOnTextNewlines(html: string): string[] | null {
  if (typeof DOMParser === "undefined") {
    return null;
  }

  const doc = new DOMParser().parseFromString(
    `<div id="__paste_split_root__">${html}</div>`,
    "text/html",
  );
  const root = doc.getElementById("__paste_split_root__");
  if (!root || !elementSubtreeContainsTextNewline(root)) {
    return null;
  }

  const segments: string[] = [];
  splitNodeChildrenOnTextNewlines([...root.childNodes], [], doc, segments);
  return segments.length > 1 ? segments : null;
}

function expandHtmlPartsToPlainLineCount(
  htmlParts: PasteLinePart[],
  plainText: string,
): PasteLinePart[] {
  const plainLines = getPlainTextLines(plainText);
  if (plainLines.length <= 2 || plainLines.length <= htmlParts.length) {
    return htmlParts;
  }

  if (htmlParts.length !== 1) {
    return htmlParts;
  }

  const expanded = splitHtmlOnTextNewlines(htmlParts[0]!.html);
  if (!expanded || expanded.length !== plainLines.length) {
    return htmlParts;
  }

  return expanded.map((segment) => ({
    html: sanitizePastedHtml(segment).trim() || "<br>",
  }));
}

/** HTML parts carry indentation or list nesting the plain text cannot. */
function pasteLinePartsHaveStructure(parts: PasteLinePart[]) {
  return parts.some(
    (part) =>
      (part.textIndent ?? 0) > 0 ||
      (part.listIndent ?? 0) > 0 ||
      part.lineType === "bullet" ||
      part.lineType === "numbered",
  );
}

function normalizePasteComparisonText(text: string) {
  return text.replace(/[\s\u00a0]+/g, " ").trim();
}

/**
 * Some sources put indentation only in the plain-text flavor (leading spaces
 * or tabs collapse in their HTML). When HTML and plain lines align 1:1 with
 * the same text, carry the plain-text indent onto the HTML line.
 */
function mergePlainTextIndentIntoHtmlParts(
  htmlParts: PasteLinePart[],
  plainParts: PasteLinePart[],
) {
  if (htmlParts.length !== plainParts.length) return htmlParts;
  if (pasteLinePartsHaveStructure(htmlParts)) return htmlParts;
  if (!plainParts.some((part) => (part.textIndent ?? 0) > 0)) return htmlParts;

  return htmlParts.map((part, index) => {
    const plain = plainParts[index]!;
    if (!plain.textIndent || (part.lineType && part.lineType !== "text")) {
      return part;
    }
    if (
      normalizePasteComparisonText(pastePartPlainText(part)) !==
      normalizePasteComparisonText(pastePartPlainText(plain))
    ) {
      return part;
    }
    return {
      ...part,
      textIndent: plain.textIndent,
      leadingWhitespace: plain.leadingWhitespace,
    };
  });
}

export function choosePasteLineParts(html: string, plainText?: string | null) {
  const hasHtml = Boolean(html?.trim());
  const htmlParts = hasHtml ? htmlToPasteLineParts(html) : [];

  let parts: PasteLinePart[];

  if (!plainText?.trim()) {
    parts = htmlParts.length > 0 ? htmlParts : [{ html: "<br>" }];
  } else {
    const plainParts = plainTextToPasteLineParts(plainText);
    if (!hasHtml) {
      parts = plainParts;
    } else if (
      shouldPreferHtmlPasteParts(html) ||
      pasteLinePartsHaveStructure(htmlParts)
    ) {
      parts = htmlParts.length > 0 ? htmlParts : plainParts;
    } else if (htmlParts.length >= plainParts.length) {
      parts = htmlParts;
    } else {
      parts = plainParts;
    }

    parts = expandHtmlPartsToPlainLineCount(parts, plainText);
    if (parts !== plainParts) {
      parts = mergePlainTextIndentIntoHtmlParts(parts, plainParts);
    }
  }

  parts = normalizeMultiLinePasteBoldParts(parts, plainText);

  if (
    hasHtml &&
    !isDetailLinesClipboardHtml(html) &&
    !pasteLinePartsIncludeCode(parts)
  ) {
    parts = applyPlainTextCodeBlockHeuristics(parts);
  }

  return parts;
}

function normalizeClipboardPlainText(plainText: string) {
  return plainText.replace(/\r\n?|\n/g, "\n");
}

function getUtf8ByteLength(value: string) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(value).length;
  }

  return value.length;
}

export function clampPastePlainText(plainText: string) {
  if (getUtf8ByteLength(plainText) <= MAX_PASTE_TEXT_BYTES) {
    return { text: plainText, truncated: false };
  }

  let truncated = "";
  for (const char of plainText) {
    const next = truncated + char;
    if (getUtf8ByteLength(next) > MAX_PASTE_TEXT_BYTES) {
      break;
    }
    truncated = next;
  }

  return { text: truncated, truncated: true };
}

export function normalizeTitlePasteText(plainText: string) {
  return normalizeClipboardPlainText(plainText)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ")
    .trim();
}

function isSafePasteUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:text/html")
  ) {
    return false;
  }

  return (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("data:image/") ||
    lower.startsWith("/") ||
    lower.startsWith("#") ||
    !/^[a-z][a-z0-9+.-]*:/i.test(trimmed)
  );
}

function unwrapCommentWrappedStyleTag(styleTagHtml: string) {
  return styleTagHtml.replace(
    /(<style\b[^>]*>)\s*<!--([\s\S]*?)-->\s*(<\/style>)/gi,
    "$1$2$3",
  );
}

function stripOfficeHtmlCruft(html: string) {
  const stylePlaceholders: string[] = [];
  const withPreservedStyles = html.replace(
    /<style\b[^>]*>[\s\S]*?<\/style>/gi,
    (match) => {
      const index = stylePlaceholders.length;
      stylePlaceholders.push(unwrapCommentWrappedStyleTag(match));
      return `__PASTE_STYLE_PLACEHOLDER_${index}__`;
    },
  );

  let cleaned = withPreservedStyles
    .replace(/<!--\[if[\s\S]*?endif\]-->/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?o:p[^>]*>/gi, "")
    .replace(/<\/?w:[^>]*>/gi, "")
    .replace(/<\/?m:[^>]*>/gi, "")
    .replace(/<\/?v:[^>]*>/gi, "")
    .replace(/<\/?st1:[^>]*>/gi, "")
    .replace(/<\/?xml[^>]*>/gi, "");

  for (let index = 0; index < stylePlaceholders.length; index += 1) {
    cleaned = cleaned.replace(
      `__PASTE_STYLE_PLACEHOLDER_${index}__`,
      stylePlaceholders[index]!,
    );
  }

  return cleaned;
}

function extractTextColorFromCssDeclarations(declarations: string) {
  for (const property of CLIPBOARD_TEXT_COLOR_STYLE_PROPERTIES) {
    const safeColor = sanitizeCssColor(
      readCssPropertyFromStyleAttr(declarations, property),
    );
    if (safeColor && !isIgnorableDefaultTextColor(safeColor)) {
      return safeColor;
    }
  }

  return null;
}

function normalizeClipboardStylesheetSelector(selector: string) {
  const trimmed = selector.trim();
  if (!trimmed || trimmed.startsWith("@")) {
    return null;
  }

  if (!SIMPLE_CLIPBOARD_COLOR_SELECTOR.test(trimmed)) {
    return null;
  }

  return trimmed.startsWith(".") ? trimmed : trimmed.toLowerCase();
}

function ingestClipboardStylesheetRules(
  cssText: string,
  rules: Map<string, string>,
) {
  const withoutComments = cssText.replace(/\/\*[\s\S]*?\*\//g, "");

  for (const block of withoutComments.split("}")) {
    const openBrace = block.indexOf("{");
    if (openBrace === -1) continue;

    const selectorPart = block.slice(0, openBrace);
    const declarationPart = block.slice(openBrace + 1);
    const color = extractTextColorFromCssDeclarations(declarationPart);
    if (!color) continue;

    for (const rawSelector of selectorPart.split(",")) {
      const key = normalizeClipboardStylesheetSelector(rawSelector);
      if (!key) continue;

      const existing = rules.get(key);
      if (!existing || key.includes(".")) {
        rules.set(key, color);
      }
    }
  }
}

function collectClipboardStylesheetColorRules(doc: Document) {
  const rules = new Map<string, string>();

  for (const style of doc.querySelectorAll("style")) {
    ingestClipboardStylesheetRules(style.textContent ?? "", rules);
  }

  return rules;
}

function elementHasNonDefaultSourceTextColor(element: HTMLElement) {
  const safeColor = readSourceTextColor(element);
  return Boolean(safeColor && !isIgnorableDefaultTextColor(safeColor));
}

/** Inline class-based text colors from clipboard `<style>` before those tags are removed. */
function applyClipboardStylesheetColors(doc: Document) {
  const rules = collectClipboardStylesheetColorRules(doc);
  if (rules.size === 0) {
    return;
  }

  for (const element of doc.body.querySelectorAll("*")) {
    if (!(element instanceof HTMLElement)) continue;
    if (elementHasNonDefaultSourceTextColor(element)) continue;

    let matchedColor: string | null = null;

    for (const className of element.classList) {
      const specificKey = `${element.tagName.toLowerCase()}.${className}`;
      matchedColor =
        rules.get(specificKey) ?? rules.get(`.${className}`) ?? matchedColor;
      if (matchedColor) {
        break;
      }
    }

    if (matchedColor) {
      element.style.color = matchedColor;
    }
  }
}

/**
 * Copies text colors inherited from ancestors (e.g. `<div style="color">`,
 * `<td>`, `<blockquote>`, `<section>`) onto the text itself as
 * `<span style="color">`. Lines are sanitized individually and unknown
 * containers are unwrapped, so inherited colors would otherwise be lost.
 */
function bakeInheritedTextColors(doc: Document) {
  const body = doc.body;
  if (!body) return;

  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.textContent?.trim()) {
      textNodes.push(node);
    }
  }

  for (const textNode of textNodes) {
    const parent = textNode.parentElement;
    if (!parent || parent.closest("pre, code")) continue;

    let color: string | null = null;
    let colorSource: HTMLElement | null = null;
    for (
      let current: HTMLElement | null = parent;
      current && current !== body;
      current = current.parentElement
    ) {
      const found = readSourceTextColor(current);
      if (found) {
        color = found;
        colorSource = current;
        break;
      }
    }

    if (!color || !colorSource || isIgnorableDefaultTextColor(color)) continue;
    // Inline tags that keep their own color through sanitization need no wrapper.
    if (
      colorSource === parent &&
      (parent.tagName === "SPAN" ||
        parent.tagName === "FONT" ||
        parent.tagName === "A" ||
        parent.tagName === "MARK" ||
        FORMATTING_TAGS.has(parent.tagName))
    ) {
      continue;
    }

    const span = doc.createElement("span");
    span.style.color = color;
    textNode.parentNode?.insertBefore(span, textNode);
    span.appendChild(textNode);
  }
}

export const MIN_PASTE_FONT_SIZE_PX = 4;
export const MAX_PASTE_FONT_SIZE_PX = 60;

const FONT_SIZE_KEYWORDS_PX: Record<string, number> = {
  "xx-small": 9,
  "x-small": 10,
  small: 13,
  medium: 16,
  large: 18,
  "x-large": 24,
  "xx-large": 32,
  "xxx-large": 48,
};

/** HTML `<font size="1..7">` in px (browser defaults). */
const FONT_TAG_SIZE_PX = [10, 13, 16, 18, 24, 32, 48];

const ASSUMED_ROOT_FONT_SIZE_PX = 16;

/** `font: italic 700 13px/1.4 Helvetica` → size and line-height parts. */
function parseFontShorthand(value: string | null) {
  if (!value) return null;
  const match = value.match(
    /(?:^|\s)((?:[\d.]+(?:px|pt|em|rem|%))|xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large)(?:\s*\/\s*([\d.]+(?:px|pt|em|rem|%)?|normal))?(?=\s|$)/i,
  );
  if (!match) return null;
  return { size: match[1], lineHeight: match[2] ?? null };
}

function readSourceFontSizeDeclaration(element: HTMLElement) {
  const styleAttr = element.getAttribute("style");
  const longhand = readCssPropertyFromStyleAttr(styleAttr, "font-size");
  if (longhand) return longhand.replace(/\s*!important$/i, "").trim();
  return parseFontShorthand(readCssPropertyFromStyleAttr(styleAttr, "font"))
    ?.size ?? null;
}

function readSourceLineHeightDeclaration(element: HTMLElement) {
  const styleAttr = element.getAttribute("style");
  const longhand = readCssPropertyFromStyleAttr(styleAttr, "line-height");
  if (longhand) return longhand.replace(/\s*!important$/i, "").trim();
  return parseFontShorthand(readCssPropertyFromStyleAttr(styleAttr, "font"))
    ?.lineHeight ?? null;
}

/**
 * Effective source font size in px for an element, from inline styles on it
 * and its ancestors (clipboard HTML carries no page stylesheet). Relative
 * units resolve against the parent. `null` when the source states no size.
 */
function resolveSourceFontSizePx(
  element: HTMLElement,
  cache: Map<HTMLElement, number | null>,
): number | null {
  if (cache.has(element)) return cache.get(element)!;

  const parent = element.parentElement;
  const parentPx =
    parent && parent.tagName !== "HTML"
      ? resolveSourceFontSizePx(parent, cache)
      : null;
  const base = parentPx ?? ASSUMED_ROOT_FONT_SIZE_PX;

  let px = parentPx;
  const declared = readSourceFontSizeDeclaration(element)?.toLowerCase();

  if (declared && declared !== "inherit" && declared !== "initial") {
    const relative = declared.match(/^([\d.]+)(em|%|rem)$/);
    if (relative) {
      const amount = Number.parseFloat(relative[1]);
      if (relative[2] === "em") px = base * amount;
      else if (relative[2] === "%") px = (base * amount) / 100;
      else px = ASSUMED_ROOT_FONT_SIZE_PX * amount;
    } else if (declared in FONT_SIZE_KEYWORDS_PX) {
      px = FONT_SIZE_KEYWORDS_PX[declared]!;
    } else if (declared === "smaller") {
      px = base / 1.2;
    } else if (declared === "larger") {
      px = base * 1.2;
    } else {
      px = parseCssLengthToPx(declared) ?? parentPx;
    }
  } else if (element.tagName === "FONT" && element.hasAttribute("size")) {
    const size = Number.parseInt(element.getAttribute("size") ?? "", 10);
    if (Number.isFinite(size)) {
      px = FONT_TAG_SIZE_PX[Math.max(1, Math.min(7, size)) - 1]!;
    }
  }

  const result = px !== null && Number.isFinite(px) && px > 0 ? px : null;
  cache.set(element, result);
  return result;
}

function clampPasteFontSizePx(px: number) {
  return Math.max(
    MIN_PASTE_FONT_SIZE_PX,
    Math.min(MAX_PASTE_FONT_SIZE_PX, Math.round(px)),
  );
}

/** A safe px font size from an inline `font-size` value (px/pt only). */
export function sanitizePasteFontSize(value: string | null | undefined) {
  if (!value?.trim()) return null;
  const trimmed = value.trim().toLowerCase();
  if (!/^[\d.]+\s*(px|pt)$/.test(trimmed)) return null;
  const px = parseCssLengthToPx(trimmed);
  if (px === null || px <= 0) return null;
  return `${clampPasteFontSizePx(px)}px`;
}

/**
 * Source line height for a block as a unitless ratio (e.g. "1.6"), resolved
 * from inline styles on it or its ancestors. `px` values are divided by the
 * block's font size so the ratio scales with the pasted text.
 */
function resolveSourceLineHeightRatio(
  element: HTMLElement,
  cache: Map<HTMLElement, number | null>,
): string | undefined {
  const own = resolveDeclaredLineHeightRatio(element, cache);
  if (own !== null) return own;

  // Safari / WebKit put the line height on the inner text span instead of
  // the paragraph: use the span holding most of the block's text.
  let best: HTMLElement | null = null;
  let bestLength = 0;
  for (const candidate of element.querySelectorAll("[style]")) {
    if (!(candidate instanceof HTMLElement)) continue;
    if (!readSourceLineHeightDeclaration(candidate)) continue;
    const length = candidate.textContent?.trim().length ?? 0;
    if (length > bestLength) {
      best = candidate;
      bestLength = length;
    }
  }
  const totalLength = element.textContent?.trim().length ?? 0;
  if (best && bestLength * 2 >= totalLength) {
    return resolveDeclaredLineHeightRatio(best, cache) ?? undefined;
  }
  return undefined;
}

/** `null` when no ancestor declares a line height; `undefined` for normal. */
function resolveDeclaredLineHeightRatio(
  element: HTMLElement,
  cache: Map<HTMLElement, number | null>,
): string | undefined | null {
  for (
    let current: HTMLElement | null = element;
    current && current.tagName !== "HTML";
    current = current.parentElement
  ) {
    const declared = readSourceLineHeightDeclaration(current)?.toLowerCase();
    if (!declared || declared === "inherit") continue;
    if (declared === "normal" || declared === "initial") return undefined;

    let ratio: number | null = null;
    if (/^[\d.]+$/.test(declared)) {
      ratio = Number.parseFloat(declared);
    } else if (/^[\d.]+%$/.test(declared)) {
      ratio = Number.parseFloat(declared) / 100;
    } else if (/^[\d.]+r?em$/.test(declared)) {
      ratio = Number.parseFloat(declared);
    } else {
      const lineHeightPx = parseCssLengthToPx(declared);
      const fontPx =
        resolveSourceFontSizePx(current, cache) ?? ASSUMED_ROOT_FONT_SIZE_PX;
      if (lineHeightPx !== null) ratio = lineHeightPx / fontPx;
    }

    if (ratio === null || !Number.isFinite(ratio) || ratio <= 0) {
      return undefined;
    }
    const clamped = Math.max(1, Math.min(2.5, ratio));
    return String(Math.round(clamped * 100) / 100);
  }

  return null;
}

/**
 * Wraps each pasted text run in `<span style="font-size:Npx">` with its
 * resolved source size (same representation as the editor's font size
 * control), so sizes survive per-line sanitization.
 */
function bakeSourceFontSizes(
  doc: Document,
  cache: Map<HTMLElement, number | null>,
) {
  const body = doc.body;
  if (!body) return;

  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.textContent?.trim()) textNodes.push(node);
  }

  for (const textNode of textNodes) {
    const parent = textNode.parentElement;
    if (!parent || parent.closest("pre, code, style, script")) continue;

    const px = resolveSourceFontSizePx(parent, cache);
    if (px === null) continue;

    const size = `${clampPasteFontSizePx(px)}px`;
    if (
      parent.tagName === "SPAN" &&
      sanitizePasteFontSize(parent.style.fontSize) === size
    ) {
      continue;
    }

    const span = doc.createElement("span");
    span.style.fontSize = size;
    textNode.parentNode?.insertBefore(span, textNode);
    span.appendChild(textNode);
  }
}

const STYLESHEET_INDENT_TARGET_TAGS = new Set([
  "P",
  "DIV",
  "LI",
  "UL",
  "OL",
  "BLOCKQUOTE",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
]);

/**
 * Class-based indentation from clipboard `<style>` (Apple Notes / TextEdit /
 * Pages `p.p2 { margin: 0 0 0 36px }`, Word `MsoListParagraph`), inlined as
 * `margin-left` so block structure extraction can read it.
 */
function applyClipboardStylesheetIndents(doc: Document) {
  const rules = new Map<string, number>();
  const typeRules = new Map<
    string,
    { fontSize: string | null; lineHeight: string | null }
  >();

  for (const style of doc.querySelectorAll("style")) {
    const cssText = (style.textContent ?? "").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const block of cssText.split("}")) {
      const openBrace = block.indexOf("{");
      if (openBrace === -1) continue;

      const declarations = block.slice(openBrace + 1).replace(/\s+/g, " ");
      const px = readBlockStartIndentPxFromStyleAttr(declarations);
      const shorthand = parseFontShorthand(
        readCssPropertyFromStyleAttr(declarations, "font"),
      );
      const fontSize =
        readCssPropertyFromStyleAttr(declarations, "font-size") ??
        shorthand?.size ??
        null;
      const lineHeight =
        readCssPropertyFromStyleAttr(declarations, "line-height") ??
        shorthand?.lineHeight ??
        null;

      for (const rawSelector of block.slice(0, openBrace).split(",")) {
        const key = normalizeClipboardStylesheetSelector(rawSelector);
        if (!key?.includes(".")) continue;
        if (px !== null) rules.set(key, px);
        if (fontSize || lineHeight) typeRules.set(key, { fontSize, lineHeight });
      }
    }
  }

  if (typeRules.size > 0) {
    for (const element of doc.body.querySelectorAll("[class]")) {
      if (!(element instanceof HTMLElement)) continue;
      for (const className of element.classList) {
        const rule =
          typeRules.get(`${element.tagName.toLowerCase()}.${className}`) ??
          typeRules.get(`.${className}`);
        if (!rule) continue;
        if (rule.fontSize && !readSourceFontSizeDeclaration(element)) {
          element.style.setProperty("font-size", rule.fontSize);
        }
        if (rule.lineHeight && !readSourceLineHeightDeclaration(element)) {
          element.style.setProperty("line-height", rule.lineHeight);
        }
        break;
      }
    }
  }

  if (rules.size === 0) return;

  for (const element of doc.body.querySelectorAll("[class]")) {
    if (!(element instanceof HTMLElement)) continue;
    if (!STYLESHEET_INDENT_TARGET_TAGS.has(element.tagName)) continue;
    if (
      readBlockStartIndentPxFromStyleAttr(element.getAttribute("style")) !== null
    ) {
      continue;
    }

    for (const className of element.classList) {
      const px =
        rules.get(`${element.tagName.toLowerCase()}.${className}`) ??
        rules.get(`.${className}`);
      if (px !== undefined) {
        if (px > 0) {
          const existing = element.getAttribute("style")?.trim() ?? "";
          element.setAttribute(
            "style",
            `${existing}${existing && !existing.endsWith(";") ? ";" : ""}margin-left:${px}px`,
          );
        }
        break;
      }
    }
  }
}

function parseClipboardHtmlDocument(cleaned: string) {
  const doc = new DOMParser().parseFromString(cleaned, "text/html");
  applyClipboardStylesheetIndents(doc);
  applyClipboardStylesheetColors(doc);
  bakeInheritedTextColors(doc);
  doc
    .querySelectorAll(CLIPBOARD_HEAD_REMOVAL_SELECTOR)
    .forEach((element) => element.remove());
  return doc;
}

function isBoldStyle(style: CSSStyleDeclaration) {
  const weight = style.fontWeight;
  return (
    weight === "bold" ||
    weight === "bolder" ||
    (Number.parseInt(weight, 10) || 0) >= 600
  );
}

function isItalicStyle(style: CSSStyleDeclaration) {
  return style.fontStyle === "italic" || style.fontStyle === "oblique";
}

const INLINE_FORMATTING_WRAP_TAGS = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
]);

function childIsBoldFormatting(element: HTMLElement) {
  if (element.tagName === "B" || element.tagName === "STRONG") {
    return true;
  }

  return isBoldStyle(element.style);
}

/** True when a bold/italic wrapper contains both formatted and normal runs. */
function formattingWrapperHasMixedContent(element: HTMLElement) {
  if (element.querySelector("br")) {
    if (element.tagName === "STRONG" || element.tagName === "EM") {
      return element.querySelector("span, p, div, li, font") !== null;
    }
    return true;
  }

  const textNodes = [...element.childNodes].filter(
    (node) =>
      node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim(),
  );
  const elementChildren = [...element.children].filter(
    (child): child is HTMLElement => child instanceof HTMLElement,
  );

  if (textNodes.length > 0 && elementChildren.length > 0) {
    return true;
  }

  if (elementChildren.length > 1) {
    const allBoldChildren = elementChildren.every((child) =>
      childIsBoldFormatting(child),
    );
    if (!allBoldChildren) {
      return true;
    }
  }

  for (const descendant of element.querySelectorAll(
    "span, p, div, li, font",
  )) {
    if (!(descendant instanceof HTMLElement)) continue;
    const weight = descendant.style.fontWeight;
    if (weight && !isBoldStyle(descendant.style)) {
      return true;
    }
  }

  return false;
}

/**
 * Google Docs and similar apps wrap copied ranges in `<b style="font-weight:
 * normal">` (or semantic `<b>` with `<br>` / mixed spans). After we strip the
 * neutralizing style, the bare tag would incorrectly bold/italicize descendants.
 */
function formattingWrapperShouldUnwrap(element: HTMLElement) {
  if (element.classList.contains(INLINE_PASTE_CODE_CLASS)) {
    return false;
  }

  if (element.tagName === "SPAN" && spanHasOnlySafeTextColor(element)) {
    return false;
  }

  if (elementHasDirectBlockChild(element)) {
    return true;
  }

  if (INLINE_FORMATTING_WRAP_TAGS.has(element.tagName)) {
    if (formattingWrapperHasMixedContent(element)) {
      return true;
    }
  }

  if (element.tagName === "SPAN" && elementHasDirectBlockChild(element)) {
    return true;
  }

  const styleAttr = element.getAttribute("style");
  if (!styleAttr?.trim()) {
    return false;
  }

  if (element.tagName === "B" || element.tagName === "STRONG") {
    // Only an explicit non-bold weight (Google Docs wrapper) neutralizes the tag;
    // color-only styles must keep both the bold and the color.
    return Boolean(element.style.fontWeight) && !isBoldStyle(element.style);
  }

  if (element.tagName === "I" || element.tagName === "EM") {
    return Boolean(element.style.fontStyle) && !isItalicStyle(element.style);
  }

  if (element.tagName === "SPAN") {
    const hasWeight = Boolean(element.style.fontWeight);
    const hasStyle = Boolean(element.style.fontStyle);
    if (hasWeight && !isBoldStyle(element.style)) {
      return true;
    }
    if (hasStyle && !isItalicStyle(element.style)) {
      return true;
    }
  }

  return false;
}

function unwrapSpuriousFormattingContainers(root: ParentNode) {
  const elements = [...root.querySelectorAll("b, strong, i, em, span")].reverse();

  for (const element of elements) {
    if (!(element instanceof HTMLElement)) continue;
    if (formattingWrapperShouldUnwrap(element)) {
      unwrapElement(element);
    }
  }
}

function sanitizeCssColor(value: string | null | undefined) {
  if (!value?.trim()) return null;

  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();

  if (
    lower.includes("url(") ||
    lower.includes("expression") ||
    lower.includes("javascript") ||
    lower === "inherit" ||
    lower === "initial" ||
    lower === "unset" ||
    lower === "currentcolor" ||
    lower === "windowtext" ||
    lower === "windowframe"
  ) {
    return null;
  }

  if (typeof document === "undefined") {
    if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) return trimmed;
    if (/^rgba?\(/i.test(trimmed)) return trimmed;
    return null;
  }

  const probe = document.createElement("span");
  probe.style.color = trimmed;
  if (!probe.style.color) return null;

  return probe.style.color;
}

function getInlineStylePropertyNames(element: HTMLElement) {
  const style = element.style;
  const names: string[] = [];

  for (let index = 0; index < style.length; index += 1) {
    const name = style.item(index);
    if (name) {
      names.push(name);
    }
  }

  return names;
}

function isIgnorableDefaultTextColor(color: string) {
  const normalized = color.replace(/\s/g, "").toLowerCase();
  return (
    normalized === "rgb(0,0,0)" ||
    normalized === "#000" ||
    normalized === "#000000" ||
    normalized === "black"
  );
}

function sanitizeCssBackgroundColor(value: string | null | undefined) {
  if (!value?.trim()) return null;

  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();

  if (
    lower.includes("url(") ||
    lower.includes("expression") ||
    lower.includes("javascript") ||
    lower === "inherit" ||
    lower === "initial" ||
    lower === "unset" ||
    lower === "transparent"
  ) {
    return null;
  }

  if (typeof document === "undefined") {
    if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) return trimmed;
    if (/^rgba?\(/i.test(trimmed)) return trimmed;
    return null;
  }

  const probe = document.createElement("span");
  probe.style.backgroundColor = trimmed;
  if (!probe.style.backgroundColor) return null;

  return probe.style.backgroundColor;
}

function isAllowedInlineCodeBackground(value: string | null | undefined) {
  const safe = sanitizeCssBackgroundColor(value);
  if (!safe) return null;

  if (typeof document === "undefined") {
    return safe;
  }

  const probe = document.createElement("span");
  probe.style.backgroundColor = safe;
  const computed = probe.style.backgroundColor;
  const match = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) {
    return safe;
  }

  const [r, g, b] = match.slice(1, 4).map((channel) => Number(channel));
  const average = (r + g + b) / 3;
  if (average < 180) {
    return null;
  }

  return computed;
}

function isPasteCodeBlockChromeText(text: string) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized || normalized.length > 48) {
    return false;
  }

  if (/^(copy|copied)$/i.test(normalized)) {
    return true;
  }

  if (/^copy\s+code$/i.test(normalized)) {
    return true;
  }

  const parts = normalized.split(/\s+/).filter(Boolean);
  if (
    parts.length <= 2 &&
    parts.every(
      (part) => PASTE_CODE_LANGUAGE_LABEL.test(part) || /^copy$/i.test(part),
    )
  ) {
    return true;
  }

  if (parts.length === 1 && PASTE_CODE_LANGUAGE_LABEL.test(parts[0]!)) {
    return true;
  }

  return false;
}

function isPasteCodeBlockChromeLineHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const text = (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
  return isPasteCodeBlockChromeText(text);
}

function isCodeBlockSiblingToolbar(element: HTMLElement) {
  const parent = element.parentElement;
  if (!parent?.querySelector("pre")) {
    return false;
  }

  if (element.querySelector("pre")) {
    return false;
  }

  const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
  if (!text) {
    return true;
  }

  return isPasteCodeBlockChromeText(text);
}

function isInlinePasteCodeElement(element: HTMLElement) {
  if (element.tagName.toUpperCase() !== "CODE") {
    return false;
  }

  const text = element.textContent ?? "";
  if (text.includes("\n")) {
    return false;
  }

  const styleAttr = element.getAttribute("style") ?? "";
  const whiteSpace = readCssPropertyFromStyleAttr(styleAttr, "white-space");
  if (whiteSpace && /pre/.test(whiteSpace)) {
    return false;
  }

  return true;
}

export function sanitizeLineHeight(value: string | null | undefined) {
  if (!value?.trim()) return null;

  const trimmed = value.trim();
  if (/^[\d.]+$/.test(trimmed)) {
    const unitless = Number.parseFloat(trimmed);
    if (unitless >= 1 && unitless <= 2.5) {
      return trimmed;
    }
    return null;
  }

  const match = trimmed.match(/^([\d.]+)(px|em|rem)$/i);
  if (!match) return null;

  const amount = Number.parseFloat(match[1]);
  if (!Number.isFinite(amount)) return null;

  const unit = match[2].toLowerCase();
  if (unit === "px" && amount >= 12 && amount <= 48) {
    return trimmed;
  }
  if ((unit === "em" || unit === "rem") && amount >= 1 && amount <= 2.5) {
    return trimmed;
  }

  return null;
}

function readCssPropertyFromStyleAttr(
  styleAttr: string | null,
  property: string,
): string | null {
  if (!styleAttr) return null;

  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|;)\\s*${escaped}\\s*:\\s*([^;]+)`, "i");
  const match = styleAttr.match(pattern);
  return match ? match[1].trim() : null;
}

export function readLineHeightFromStyleAttr(styleAttr: string | null) {
  return sanitizeLineHeight(readCssPropertyFromStyleAttr(styleAttr, "line-height"));
}

const CLIPBOARD_TEXT_COLOR_STYLE_PROPERTIES = [
  "color",
  "-webkit-text-fill-color",
  "mso-ansi-font-color",
  "mso-style-textfill-fill-color",
] as const;

const CLIPBOARD_HEAD_REMOVAL_SELECTOR =
  "script, style, meta, link, head, title, iframe, object, embed";

const SIMPLE_CLIPBOARD_COLOR_SELECTOR =
  /^(?:([a-z][a-z0-9]*)\.([a-zA-Z0-9_-]+)|\.([a-zA-Z0-9_-]+))$/;

function readTextColorFromStyleAttribute(styleAttr: string | null) {
  if (!styleAttr) return null;

  for (const property of CLIPBOARD_TEXT_COLOR_STYLE_PROPERTIES) {
    const safeColor = sanitizeCssColor(
      readCssPropertyFromStyleAttr(styleAttr, property),
    );
    if (safeColor) {
      return safeColor;
    }
  }

  return null;
}

function readSourceTextColor(source: HTMLElement) {
  const fromStyle = sanitizeCssColor(source.style.color);
  if (fromStyle) return fromStyle;

  const fromStyleAttr = readTextColorFromStyleAttribute(
    source.getAttribute("style"),
  );
  if (fromStyleAttr) return fromStyleAttr;

  if (source.tagName === "FONT") {
    return sanitizeCssColor(source.getAttribute("color"));
  }

  return null;
}

function readBlockTextColor(block: HTMLElement) {
  if (!BLOCK_PASTE_TAGS.has(block.tagName)) {
    return null;
  }

  const safeColor = readSourceTextColor(block);
  if (!safeColor || isIgnorableDefaultTextColor(safeColor)) {
    return null;
  }

  return safeColor;
}

function lineHtmlHasNonDefaultTextColor(html: string) {
  const trimmed = html.trim();
  if (!trimmed || trimmed === "<br>") {
    return false;
  }

  const doc = new DOMParser().parseFromString(
    `<div id="__paste_color_probe__">${trimmed}</div>`,
    "text/html",
  );
  const root = doc.getElementById("__paste_color_probe__");
  if (!root) return false;

  for (const element of root.querySelectorAll("*")) {
    if (!(element instanceof HTMLElement)) continue;
    const safeColor = readSourceTextColor(element);
    if (safeColor && !isIgnorableDefaultTextColor(safeColor)) {
      return true;
    }
  }

  return false;
}

function ensureLineHtmlPreservesBlockTextColor(
  block: HTMLElement,
  innerHtml: string,
) {
  const trimmed = innerHtml.trim() || "<br>";
  if (trimmed === "<br>" || lineHtmlHasNonDefaultTextColor(trimmed)) {
    return trimmed;
  }

  const blockColor = readBlockTextColor(block);
  if (!blockColor) {
    return trimmed;
  }

  return `<span style="color: ${blockColor}">${trimmed}</span>`;
}

export function spanHasOnlySafeTextColor(element: HTMLElement) {
  return spanHasOnlySafeSyntaxColor(element);
}

function applySafeTextColor(source: HTMLElement, target: HTMLElement) {
  const safeColor = readSourceTextColor(source);
  if (safeColor && !isIgnorableDefaultTextColor(safeColor)) {
    target.style.color = safeColor;
  }
}

/**
 * Copies over the specific inline style properties needed to detect bold /
 * italic / color from the *source* clipboard element onto the sanitized
 * *clone*, before normalizeInlineFormatting() runs. Without this, formatting
 * applied purely via CSS (e.g. `<span style="font-weight:700">`, common from
 * Google Docs, Apple Notes, and web pages) would be silently dropped, since
 * the clone otherwise starts with no inline style at all.
 */
function applySourceInlineFormatting(source: HTMLElement, target: HTMLElement) {
  const fontWeight = source.style.fontWeight;
  if (fontWeight) {
    target.style.fontWeight = fontWeight;
  }

  const fontStyle = source.style.fontStyle;
  if (fontStyle) {
    target.style.fontStyle = fontStyle;
  }

  if (!BLOCK_PASTE_TAGS.has(target.tagName)) {
    const safeFontSize = sanitizePasteFontSize(source.style.fontSize);
    if (safeFontSize) {
      target.style.fontSize = safeFontSize;
    }
  }

  applySafeTextColor(source, target);
}

function retainOnlySafeTextColorStyle(
  element: HTMLElement,
  options: SanitizePastedHtmlOptions = DEFAULT_SANITIZE_OPTIONS,
) {
  const safeColor = readSourceTextColor(element);
  const fontWeight = element.style.fontWeight;
  const fontStyle = element.style.fontStyle;
  const safeFontSize =
    options.mode !== "externalCode" && !BLOCK_PASTE_TAGS.has(element.tagName)
      ? sanitizePasteFontSize(element.style.fontSize)
      : null;
  const safeLineHeight =
    options.mode === "externalBody"
      ? sanitizeLineHeight(element.style.lineHeight)
      : null;
  const safeInlineCodeBackground = element.classList.contains(
    INLINE_PASTE_CODE_CLASS,
  )
    ? isAllowedInlineCodeBackground(element.style.backgroundColor)
    : null;

  element.removeAttribute("style");

  if (safeColor && !isIgnorableDefaultTextColor(safeColor)) {
    element.style.color = safeColor;
  }

  if (safeInlineCodeBackground) {
    element.style.backgroundColor = safeInlineCodeBackground;
  }

  if (safeFontSize) {
    element.style.fontSize = safeFontSize;
  }

  if (safeLineHeight && BLOCK_PASTE_TAGS.has(element.tagName)) {
    element.style.lineHeight = safeLineHeight;
  }

  // Keep explicit normal weight/style so text stays unbold inside stray wrappers.
  if (options.mode !== "externalCode") {
    if (fontWeight && !isBoldStyle({ fontWeight } as CSSStyleDeclaration)) {
      element.style.fontWeight = fontWeight;
    }

    if (fontStyle && !isItalicStyle({ fontStyle } as CSSStyleDeclaration)) {
      element.style.fontStyle = fontStyle;
    }
  }
}

export function spanHasOnlySafeSyntaxColor(element: HTMLElement) {
  if (element.tagName !== "SPAN") return false;
  const safeColor = sanitizeCssColor(element.style.color);
  if (!safeColor || isIgnorableDefaultTextColor(safeColor)) return false;

  for (const property of getInlineStylePropertyNames(element)) {
    const lower = property.toLowerCase();
    if (lower !== "color") {
      return false;
    }
  }

  return true;
}

function unwrapElement(element: HTMLElement) {
  const parent = element.parentNode;
  if (!parent) return;

  while (element.firstChild) {
    parent.insertBefore(element.firstChild, element);
  }

  parent.removeChild(element);
}

function wrapNodeContents(element: HTMLElement, wrapperTag: "strong" | "em") {
  const wrapper = element.ownerDocument.createElement(wrapperTag);
  while (element.firstChild) {
    wrapper.appendChild(element.firstChild);
  }
  element.appendChild(wrapper);
}

function normalizeInlineFormatting(
  element: HTMLElement,
  options: SanitizePastedHtmlOptions = DEFAULT_SANITIZE_OPTIONS,
) {
  if (
    element.classList.contains(INLINE_PASTE_CODE_CLASS) &&
    options.mode !== "externalCode"
  ) {
    const safeColor = sanitizeCssColor(element.style.color);
    const safeBackground = isAllowedInlineCodeBackground(
      element.style.backgroundColor,
    );

    element.removeAttribute("style");
    element.className = INLINE_PASTE_CODE_CLASS;

    if (safeColor && !isIgnorableDefaultTextColor(safeColor)) {
      element.style.color = safeColor;
    }

    if (safeBackground) {
      element.style.backgroundColor = safeBackground;
    }

    return;
  }

  // Bold/italic can arrive as CSS (font-weight/font-style) on inline elements.
  // Never wrap entire block tags (<p>, <div>, …) in <strong>/<em> — that
  // would bold every line when a container style leaks onto a block.
  const style = element.style;
  const isBlock = BLOCK_PASTE_TAGS.has(element.tagName);

  if (!isBlock) {
    if (isBoldStyle(style)) {
      wrapNodeContents(element, "strong");
      element.style.removeProperty("font-weight");
    }

    if (isItalicStyle(style)) {
      wrapNodeContents(element, "em");
      element.style.removeProperty("font-style");
    }
  } else {
    if (style.fontWeight) {
      element.style.removeProperty("font-weight");
    }
    if (style.fontStyle) {
      element.style.removeProperty("font-style");
    }
  }

  if (element.tagName === "SPAN" || element.tagName === "FONT") {
    if (
      options.mode === "externalCode" &&
      element.tagName === "SPAN" &&
      spanHasOnlySafeSyntaxColor(element)
    ) {
      retainOnlySafeTextColorStyle(element, options);
      return;
    }

    element.style.removeProperty("background-color");
    element.style.removeProperty("background");
    element.style.removeProperty("font-family");
    element.style.removeProperty("line-height");
    element.style.removeProperty("text-decoration");
    for (const property of getInlineStylePropertyNames(element)) {
      if (property.toLowerCase().startsWith("mso-")) {
        element.style.removeProperty(property);
      }
    }
    element.style.removeProperty("letter-spacing");
    element.style.removeProperty("text-indent");
    element.style.removeProperty("margin");
    element.style.removeProperty("padding");
    element.style.removeProperty("width");
    element.style.removeProperty("height");
    element.style.removeProperty("position");
    element.style.removeProperty("top");
    element.style.removeProperty("left");
    element.style.removeProperty("display");

    retainOnlySafeTextColorStyle(element, options);

    if (
      options.mode !== "externalCode" &&
      (element.tagName === "FONT" ||
        (element.tagName === "SPAN" &&
          element.attributes.length === 0 &&
          element.childNodes.length === 1 &&
          element.firstChild instanceof HTMLElement &&
          (element.firstChild.tagName === "STRONG" ||
            element.firstChild.tagName === "EM")))
    ) {
      unwrapElement(element);
    }
  }

  if (element.tagName === "FONT") {
    retainOnlySafeTextColorStyle(element, options);
  }

  if (
    FORMATTING_TAGS.has(element.tagName) ||
    element.tagName === "A" ||
    element.tagName === "MARK"
  ) {
    retainOnlySafeTextColorStyle(element, options);
  }
}

function stripUnsafeAttributes(
  element: HTMLElement,
  options: SanitizePastedHtmlOptions = DEFAULT_SANITIZE_OPTIONS,
) {
  const keepInlineCodeClass =
    element.tagName === "SPAN" &&
    element.classList.contains(INLINE_PASTE_CODE_CLASS);

  for (const attribute of [...element.attributes]) {
    const name = attribute.name.toLowerCase();

    if (name.startsWith("on")) {
      element.removeAttribute(attribute.name);
      continue;
    }

    if (name === "style") {
      retainOnlySafeTextColorStyle(element, options);
      continue;
    }

    if (name === "class" && keepInlineCodeClass) {
      continue;
    }

    if (name === "href" && element.tagName === "A") {
      if (!isSafePasteUrl(attribute.value)) {
        element.removeAttribute("href");
      }
      continue;
    }

    if (name === "src" && element.tagName === "IMG") {
      if (!isSafePasteUrl(attribute.value)) {
        element.removeAttribute("src");
      }
      continue;
    }

    if (
      name !== "href" &&
      name !== "src" &&
      name !== "alt" &&
      name !== "type" &&
      name !== "checked" &&
      name !== "role"
    ) {
      element.removeAttribute(attribute.name);
    }
  }

  element.removeAttribute("contenteditable");
  element.removeAttribute("spellcheck");
  if (!keepInlineCodeClass) {
    element.removeAttribute("class");
  }
  element.removeAttribute("id");
  element.draggable = false;

  if (keepInlineCodeClass) {
    element.className = INLINE_PASTE_CODE_CLASS;
  }
}

function appendSanitizedNodes(
  target: HTMLElement | DocumentFragment,
  source: Node,
  doc: Document,
  options: SanitizePastedHtmlOptions = DEFAULT_SANITIZE_OPTIONS,
) {
  if (source.nodeType === Node.TEXT_NODE) {
    target.appendChild(source.cloneNode(true));
    return;
  }

  if (source.nodeType !== Node.ELEMENT_NODE) {
    return;
  }

  const element = source as HTMLElement;

  if (DANGEROUS_PASTE_TAGS.has(element.tagName)) {
    return;
  }

  const sourceTag = element.tagName.toUpperCase();
  if (sourceTag === "CODE" && isInlinePasteCodeElement(element)) {
    const span = doc.createElement("span");
    span.className = INLINE_PASTE_CODE_CLASS;

    const styleAttr = element.getAttribute("style") ?? "";
    const background =
      readCssPropertyFromStyleAttr(styleAttr, "background-color") ??
      readCssPropertyFromStyleAttr(styleAttr, "background");
    const safeBackground = isAllowedInlineCodeBackground(background);
    if (safeBackground) {
      span.style.backgroundColor = safeBackground;
    }

    for (const child of [...element.childNodes]) {
      appendSanitizedNodes(span, child, doc, options);
    }

    applySourceInlineFormatting(element, span);
    normalizeInlineFormatting(span, options);
    stripUnsafeAttributes(span, options);

    if (span.childNodes.length === 0) {
      span.innerHTML = "<br>";
    }

    target.appendChild(span);
    return;
  }

  if (element.tagName === "INPUT") {
    if (element.getAttribute("type")?.toLowerCase() === "checkbox") {
      return;
    }
    return;
  }

  if (!ALLOWED_PASTE_TAGS.has(element.tagName)) {
    for (const child of [...element.childNodes]) {
      appendSanitizedNodes(target, child, doc, options);
    }
    return;
  }

  if (
    options.mode !== "externalCode" &&
    (INLINE_FORMATTING_WRAP_TAGS.has(element.tagName) ||
      element.tagName === "SPAN") &&
    formattingWrapperShouldUnwrap(element)
  ) {
    for (const child of [...element.childNodes]) {
      appendSanitizedNodes(target, child, doc, options);
    }
    return;
  }

  const clone =
    element.tagName === "FONT"
      ? doc.createElement("span")
      : doc.createElement(element.tagName.toLowerCase());

  if (element.tagName === "A") {
    const href = element.getAttribute("href");
    if (href && isSafePasteUrl(href)) {
      clone.setAttribute("href", href);
    }
  }

  if (element.tagName === "IMG") {
    const src = element.getAttribute("src");
    if (src && isSafePasteUrl(src)) {
      clone.setAttribute("src", src);
    }
    clone.setAttribute("alt", element.getAttribute("alt") ?? "");
  }

  for (const child of [...element.childNodes]) {
    appendSanitizedNodes(clone, child, doc, options);
  }

  applySourceInlineFormatting(element, clone);
  normalizeInlineFormatting(clone, options);
  stripUnsafeAttributes(clone, options);

  if (
    options.mode !== "externalCode" &&
    clone.tagName === "SPAN" &&
    clone.attributes.length === 0 &&
    clone.childNodes.length === 1
  ) {
    target.appendChild(clone.firstChild!.cloneNode(true));
    return;
  }

  target.appendChild(clone);
}

export function sanitizePastedHtml(
  html: string,
  options: SanitizePastedHtmlOptions = DEFAULT_SANITIZE_OPTIONS,
) {
  const cleaned = stripOfficeHtmlCruft(html);
  const doc = parseClipboardHtmlDocument(cleaned);

  const container = doc.createElement("div");

  for (const child of [...doc.body.childNodes]) {
    appendSanitizedNodes(container, child, doc, options);
  }

  for (const element of container.querySelectorAll("*")) {
    if (element instanceof HTMLElement) {
      normalizeInlineFormatting(element, options);
      stripUnsafeAttributes(element, options);
    }
  }

  if (options.mode !== "externalCode") {
    unwrapSpuriousFormattingContainers(container);
  }

  return container.innerHTML;
}

export function sanitizePastedHtmlForCodeLine(html: string) {
  return sanitizePastedHtml(html, { mode: "externalCode" });
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Many apps (Google Docs, Notion, Confluence, ...) wrap each list item's
 * text in its own nested `<p>`/`<div>` (e.g. `<li><p role="presentation">
 * text</p></li>`). Embedding that block tag verbatim inside a single-line
 * `.detail-line` causes a stray blank line to render below the marker
 * (block elements get their own box). Unwrap a lone nested P/DIV wrapper so
 * only its inline content is used for the line.
 */
function unwrapSingleBlockChild(element: HTMLElement) {
  let current: HTMLElement = element;

  while (true) {
    const meaningfulChildren = [...current.childNodes].filter(
      (child) =>
        !(
          child.nodeType === Node.TEXT_NODE &&
          !(child.textContent ?? "").trim()
        ),
    );

    const onlyChild = meaningfulChildren[0];
    if (
      meaningfulChildren.length !== 1 ||
      !(onlyChild instanceof HTMLElement) ||
      (onlyChild.tagName !== "P" && onlyChild.tagName !== "DIV")
    ) {
      break;
    }

    current = onlyChild;
  }

  return current;
}

function getInlineLineHtml(element: HTMLElement) {
  const html = unwrapSingleBlockChild(element).innerHTML.trim();
  return html || "<br>";
}

function getBlockLineHtmlForPaste(element: HTMLElement) {
  const block = unwrapSingleBlockChild(element);
  const innerHtml = block.innerHTML.trim() || "<br>";
  return ensureLineHtmlPreservesBlockTextColor(block, innerHtml);
}

function elementHasDirectBlockChild(element: HTMLElement) {
  return [...element.children].some(
    (child) => child instanceof HTMLElement && BLOCK_PASTE_TAGS.has(child.tagName),
  );
}

function isChecklistList(element: HTMLElement) {
  if (element.getAttribute("role") === "list") {
    return element.querySelector('[role="checkbox"]') !== null;
  }

  if (
    element.classList.contains("contains-task-list") ||
    element.classList.contains("task-list")
  ) {
    return true;
  }

  return element.querySelector(':scope > li input[type="checkbox"]') !== null;
}

function isListItemChecked(element: HTMLElement) {
  const checkbox = element.querySelector(':scope > input[type="checkbox"]');
  if (checkbox instanceof HTMLInputElement) {
    return checkbox.checked;
  }

  const ariaChecked = element.getAttribute("aria-checked");
  if (ariaChecked === "true") return true;

  const roleCheckbox = element.querySelector('[role="checkbox"]');
  if (roleCheckbox instanceof HTMLElement) {
    return roleCheckbox.getAttribute("aria-checked") === "true";
  }

  return false;
}

function headingLineType(tagName: string): PasteLinePart["lineType"] | undefined {
  if (tagName === "H2") return "h2";
  if (tagName === "H3") return "h3";
  return undefined;
}

/**
 * Converts a CSS length (e.g. "36pt", "0.5in", "48px") to an approximate
 * pixel value so indentation from different sources can be compared on a
 * common scale.
 */
function parseCssLengthToPx(value: string | null | undefined): number | null {
  if (!value) return null;

  const match = value
    .trim()
    .replace(/\s*!important$/i, "")
    .match(/^(-?[\d.]+)\s*(px|pt|in|cm|mm|pc|q|em|rem)?$/i);
  if (!match) return null;

  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num)) return null;

  const unit = (match[2] ?? "px").toLowerCase();
  switch (unit) {
    case "pt":
      return num * (96 / 72);
    case "in":
      return num * 96;
    case "cm":
      return num * (96 / 2.54);
    case "mm":
      return num * (96 / 25.4);
    case "pc":
      return num * 16;
    case "q":
      return num * (96 / 101.6);
    case "em":
    case "rem":
      return num * 16;
    default:
      return num;
  }
}

/**
 * Reads a CSS length directly from an element's raw `style` attribute
 * string. Using the raw attribute (rather than the parsed CSSStyleDeclaration)
 * avoids cross-browser inconsistencies in how logical properties like
 * `padding-inline-start` get normalized, and lets us inspect indentation
 * *before* sanitization strips the style attribute.
 */
function readCssLengthFromStyleAttr(
  styleAttr: string | null,
  property: string,
): number | null {
  if (!styleAttr) return null;

  const pattern = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "i");
  const match = styleAttr.match(pattern);
  if (!match) return null;

  return parseCssLengthToPx(match[1].trim());
}

/** Left (start) value of a `margin` / `padding` shorthand, in px. */
function readCssShorthandStartFromStyleAttr(
  styleAttr: string | null,
  property: "margin" | "padding",
): number | null {
  if (!styleAttr) return null;

  const pattern = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "i");
  const match = styleAttr.match(pattern);
  if (!match) return null;

  const values = match[1]
    .trim()
    .replace(/\s*!important$/i, "")
    .split(/\s+/);
  const start =
    values.length === 4
      ? values[3]
      : values.length >= 2
        ? values[1]
        : values[0];
  return parseCssLengthToPx(start);
}

/**
 * Start-side block indentation from a raw `style` attribute: explicit
 * longhands first, then `margin` + `padding` shorthands (Apple Notes /
 * TextEdit / Pages write `margin: 0px 0px 0px 36px`).
 */
function readBlockStartIndentPxFromStyleAttr(
  styleAttr: string | null,
): number | null {
  if (!styleAttr) return null;

  const longhand =
    readCssLengthFromStyleAttr(styleAttr, "padding-inline-start") ??
    readCssLengthFromStyleAttr(styleAttr, "margin-inline-start") ??
    readCssLengthFromStyleAttr(styleAttr, "-webkit-padding-start") ??
    readCssLengthFromStyleAttr(styleAttr, "padding-left") ??
    readCssLengthFromStyleAttr(styleAttr, "margin-left");
  if (longhand !== null) return longhand;

  const margin = readCssShorthandStartFromStyleAttr(styleAttr, "margin");
  const padding = readCssShorthandStartFromStyleAttr(styleAttr, "padding");
  if (margin === null && padding === null) return null;
  return Math.max(0, margin ?? 0) + Math.max(0, padding ?? 0);
}

/**
 * Many word processors (Google Docs in particular) represent multi-level
 * bullet/numbered lists as a *flat* sequence of sibling `<ul>`/`<ol>`
 * elements — each wrapping a single `<li>` — rather than real nested
 * `<ul><li><ul>...` structure. The indentation level lives only in an
 * inline `padding-inline-start`/`padding-left`/`margin-left` style on the
 * list (or its `<li>`), which increases with each nesting level. This reads
 * that indentation, falling back to the first `<li>` child when the list
 * itself has no indent styling.
 */
function getListElementIndentPx(listElement: HTMLElement): number | null {
  const candidates = [listElement, listElement.querySelector(":scope > li")];

  for (const candidate of candidates) {
    if (!candidate) continue;

    const styleAttr = candidate.getAttribute("style");
    const px = readBlockStartIndentPxFromStyleAttr(styleAttr);

    if (px !== null && px > 0) {
      return px;
    }
  }

  return null;
}

/**
 * Tracks measured list indentation (in px) across an entire pasted
 * document and maps each measured value to a stable zero-based nesting
 * level, treating close values (within `TOLERANCE_PX`) as the same level.
 * This lets flat sibling lists with only CSS-based indentation (see
 * `getListElementIndentPx`) be reconstructed into proper nesting levels.
 */
function createListIndentTracker() {
  const TOLERANCE_PX = 6;
  const stack: number[] = [];

  return {
    levelFor(indentPx: number) {
      while (
        stack.length > 0 &&
        indentPx < stack[stack.length - 1] - TOLERANCE_PX
      ) {
        stack.pop();
      }

      if (
        stack.length > 0 &&
        Math.abs(indentPx - stack[stack.length - 1]) <= TOLERANCE_PX
      ) {
        return stack.length - 1;
      }

      stack.push(indentPx);
      return stack.length - 1;
    },
  };
}

type ListIndentTracker = ReturnType<typeof createListIndentTracker>;

/** Matches `TEXT_BLOCK_INDENT_STEP_REM` at a 16px root (1.5rem). */
const TEXT_BLOCK_INDENT_STEP_PX = 24;
const MAX_PASTE_TEXT_BLOCK_INDENT = 12;

function getBlockElementIndentPx(element: HTMLElement): number | null {
  const styleAttr = element.getAttribute("style");
  const blockPx = readBlockStartIndentPxFromStyleAttr(styleAttr);
  // Hanging indents (`margin-left:.5in; text-indent:-.25in`) still start at
  // the margin; a positive first-line indent alone counts as an indent.
  const firstLinePx = readCssLengthFromStyleAttr(styleAttr, "text-indent");
  const px =
    blockPx !== null && blockPx > 0
      ? blockPx
      : firstLinePx !== null && firstLinePx > 0
        ? firstLinePx
        : null;

  // Ignore sub-step offsets (e.g. 4px paragraph insets from web pages).
  if (px !== null && px >= TEXT_BLOCK_INDENT_STEP_PX / 2) {
    return px;
  }

  return null;
}

function blockIndentPxToLevel(px: number): number {
  return Math.max(
    1,
    Math.min(
      MAX_PASTE_TEXT_BLOCK_INDENT,
      Math.round(px / TEXT_BLOCK_INDENT_STEP_PX),
    ),
  );
}

function blockIndentLevelForElement(element: HTMLElement): number | undefined {
  const px = getBlockElementIndentPx(element);
  if (px === null) return undefined;
  const level = blockIndentPxToLevel(px);
  return level > 0 ? level : undefined;
}

function isMonospaceFontFamily(value: string) {
  return /mono|courier|consolas|menlo|monaco|sfmono|lucida\s+console/i.test(
    value,
  );
}

function isMostlyCodeWrapperWithPre(element: HTMLElement, pre: HTMLElement) {
  if (!element.contains(pre)) {
    return false;
  }

  let outsideText = "";

  const collectOutside = (node: Node) => {
    if (pre.contains(node)) {
      return;
    }

    if (node.nodeType === Node.TEXT_NODE) {
      outsideText += node.textContent ?? "";
      return;
    }

    if (!(node instanceof HTMLElement)) {
      return;
    }

    for (const child of [...node.childNodes]) {
      collectOutside(child);
    }
  };

  for (const child of [...element.childNodes]) {
    collectOutside(child);
  }

  const trimmed = outsideText.replace(/\s+/g, " ").trim();
  if (!trimmed) {
    return true;
  }

  return isPasteCodeBlockChromeText(trimmed);
}

function isCodeContainerElement(element: HTMLElement) {
  const tag = element.tagName;
  if (tag === "PRE") {
    return true;
  }

  if (tag === "CODE") {
    const styleAttr = element.getAttribute("style") ?? "";
    const whiteSpace = readCssPropertyFromStyleAttr(styleAttr, "white-space");
    if (whiteSpace && /pre/.test(whiteSpace)) {
      return true;
    }
    return (element.textContent ?? "").includes("\n");
  }

  if (tag !== "DIV" && tag !== "P") {
    return false;
  }

  const directPre = element.querySelector(":scope > pre");
  if (directPre instanceof HTMLElement) {
    return true;
  }

  const nestedPre = element.querySelector("pre");
  if (
    nestedPre instanceof HTMLElement &&
    isMostlyCodeWrapperWithPre(element, nestedPre)
  ) {
    return true;
  }

  const styleAttr = element.getAttribute("style") ?? "";
  const whiteSpace = readCssPropertyFromStyleAttr(styleAttr, "white-space");
  const fontFamily = readCssPropertyFromStyleAttr(styleAttr, "font-family");
  const background =
    readCssPropertyFromStyleAttr(styleAttr, "background-color") ??
    readCssPropertyFromStyleAttr(styleAttr, "background");

  const hasMono = Boolean(fontFamily && isMonospaceFontFamily(fontFamily));
  const hasPreWrap = Boolean(whiteSpace && /pre/.test(whiteSpace));
  const hasBackground = Boolean(
    background && sanitizeCssBackgroundColor(background),
  );

  return (
    (hasMono && hasPreWrap) ||
    (hasMono && hasBackground) ||
    (hasPreWrap && hasBackground)
  );
}

function resolveCodePasteTarget(element: HTMLElement) {
  if (element.tagName === "PRE") {
    const code = element.querySelector(":scope > code");
    return code instanceof HTMLElement ? code : element;
  }

  if (element.tagName === "CODE" && isCodeContainerElement(element)) {
    return element;
  }

  const pre =
    element.querySelector(":scope > pre") ??
    (() => {
      const nested = element.querySelector("pre");
      return nested instanceof HTMLElement ? nested : null;
    })();

  if (pre instanceof HTMLElement) {
    const code = pre.querySelector(":scope > code");
    return code instanceof HTMLElement ? code : pre;
  }

  return element;
}

function splitCodeContainerIntoLineHtmls(element: HTMLElement) {
  const doc = element.ownerDocument;
  const lines: string[] = [];
  let currentNodes: Node[] = [];

  const flush = () => {
    if (currentNodes.length === 0) {
      lines.push("<br>");
      return;
    }

    const wrapper = doc.createElement("div");
    for (const node of currentNodes) {
      wrapper.appendChild(node.cloneNode(true));
    }
    lines.push(sanitizePastedHtmlForCodeLine(wrapper.innerHTML.trim()) || "<br>");
    currentNodes = [];
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      const segments = text.split("\n");
      for (let index = 0; index < segments.length; index += 1) {
        if (index > 0) {
          flush();
        }
        if (segments[index]) {
          currentNodes.push(doc.createTextNode(segments[index]));
        }
      }
      return;
    }

    if (!(node instanceof HTMLElement)) {
      return;
    }

    if (node.tagName === "BR") {
      flush();
      return;
    }

    currentNodes.push(node.cloneNode(true));
  };

  for (const child of [...element.childNodes]) {
    walk(child);
  }
  flush();

  return lines.length > 0 ? lines : ["<br>"];
}

function pushCodeContainerLines(element: HTMLElement, lines: PasteLinePart[]) {
  const target = resolveCodePasteTarget(element);

  for (const lineHtml of splitCodeContainerIntoLineHtmls(target)) {
    if (isPasteCodeBlockChromeLineHtml(lineHtml)) {
      continue;
    }

    if (isEmptyPasteLineHtml(lineHtml)) {
      if (lines.at(-1)?.lineType === "code") {
        pushPasteLine(lines, "<br>", "code");
      }
      continue;
    }
    pushPasteLine(lines, lineHtml, "code");
  }
}

export function pastedHtmlHasExternalCodeBlocks(html: string) {
  const cleaned = stripOfficeHtmlCruft(html);
  if (!cleaned.trim()) return false;
  if (/<pre\b/i.test(cleaned)) return true;

  const doc = new DOMParser().parseFromString(cleaned, "text/html");
  for (const element of doc.body.querySelectorAll("*")) {
    if (element instanceof HTMLElement && isCodeContainerElement(element)) {
      return true;
    }
  }

  return false;
}

export function pastedClipboardHtmlHasTextColor(html: string) {
  const cleaned = stripOfficeHtmlCruft(html);
  if (!cleaned.trim()) {
    return false;
  }

  if (/\bcolor\s*:\s*[^;"'<]+/i.test(cleaned)) {
    return true;
  }

  if (/\b-webkit-text-fill-color\s*:/i.test(cleaned)) {
    return true;
  }

  if (/\bmso-ansi-font-color\s*:/i.test(cleaned)) {
    return true;
  }

  if (/\bmso-style-textfill-fill-color\s*:/i.test(cleaned)) {
    return true;
  }

  if (/<font\b[^>]*\bcolor\s*=/i.test(cleaned)) {
    return true;
  }

  return false;
}

export function pastedHtmlHasExternalRichContent(html: string) {
  if (pasteHtmlHasInlineFormatting(html)) return true;
  if (pastedHtmlHasExternalCodeBlocks(html)) return true;
  return pastedClipboardHtmlHasTextColor(html);
}

export function pasteLinePartsIncludeCode(parts: PasteLinePart[]) {
  return parts.some((part) => part.lineType === "code");
}

function isEmptyPasteLineHtml(html: string) {
  const trimmed = html.trim();
  if (!trimmed || trimmed === "<br>") return true;

  const doc = new DOMParser().parseFromString(trimmed, "text/html");
  const text = (doc.body.textContent ?? "").replace(/\u00a0/g, " ").trim();
  return !text;
}

function pushPasteLine(
  lines: PasteLinePart[],
  html: string,
  lineType?: PasteLinePart["lineType"],
  checked?: boolean,
  listIndent?: number,
  lineHeight?: string,
  textIndent?: number,
) {
  const trimmed = html.trim();
  lines.push({
    html: trimmed || "<br>",
    lineType,
    checked,
    listIndent,
    textIndent,
    lineHeight,
  });
}

function getListItemInlineHtml(item: HTMLElement) {
  const clone = item.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(":scope > ul, :scope > ol")
    .forEach((nestedList) => nestedList.remove());

  return getInlineLineHtml(clone);
}

function processPasteListItems(
  listElement: HTMLElement,
  lines: PasteLinePart[],
  depth: number,
  indentTracker: ListIndentTracker,
) {
  const checklist = isChecklistList(listElement);

  if (checklist) {
    const measuredIndentPx = getListElementIndentPx(listElement);
    const level =
      measuredIndentPx !== null ? indentTracker.levelFor(measuredIndentPx) : depth;

    for (const item of listElement.querySelectorAll(":scope > li")) {
      if (!(item instanceof HTMLElement)) continue;

      const inlineHtml = getListItemInlineHtml(item);
      if (isEmptyPasteLineHtml(inlineHtml)) continue;

      pushPasteLine(
        lines,
        inlineHtml,
        "checklist",
        isListItemChecked(item),
        level > 0 ? level : undefined,
        sourceLineHeightFor(item),
      );

      for (const nestedList of item.querySelectorAll(":scope > ul, :scope > ol")) {
        if (nestedList instanceof HTMLElement) {
          processPasteListItems(nestedList, lines, level + 1, indentTracker);
        }
      }
    }
    return;
  }

  const isOrdered = listElement.tagName === "OL";
  const measuredIndentPx = getListElementIndentPx(listElement);
  const level =
    measuredIndentPx !== null ? indentTracker.levelFor(measuredIndentPx) : depth;
  const listLineType: PasteLinePart["lineType"] = isOrdered
    ? "numbered"
    : "bullet";

  for (const item of listElement.querySelectorAll(":scope > li")) {
    if (!(item instanceof HTMLElement)) continue;

    const inlineHtml = getListItemInlineHtml(item);
    if (isEmptyPasteLineHtml(inlineHtml)) continue;

    pushPasteLine(
      lines,
      inlineHtml,
      listLineType,
      undefined,
      level > 0 ? level : undefined,
      sourceLineHeightFor(item),
    );

    for (const nestedList of item.querySelectorAll(":scope > ul, :scope > ol")) {
      if (nestedList instanceof HTMLElement) {
        processPasteListItems(nestedList, lines, level + 1, indentTracker);
      }
    }
  }
}

function processPasteBlockNode(
  node: Node,
  lines: PasteLinePart[],
  indentTracker: ListIndentTracker,
  inheritedTextIndent?: number,
) {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
    if (text) {
      pushPasteLine(lines, escapeHtml(text));
    }
    return;
  }

  if (!(node instanceof HTMLElement)) return;

  if (isCodeBlockSiblingToolbar(node)) {
    return;
  }

  if (node.tagName === "UL" || node.tagName === "OL") {
    processPasteListItems(node, lines, 0, indentTracker);
    return;
  }

  if (isCodeContainerElement(node)) {
    pushCodeContainerLines(node, lines);
    return;
  }

  // Some sources (most notably Google Docs, which wraps the entire copied
  // range in a single top-level `<b id="docs-internal-guid-...">` element)
  // nest real block structure (<p>/<ul>/<ol>/<h*>) inside a tag that isn't
  // itself a block tag. Descending into any element that directly contains
  // block children — regardless of the wrapper's own tag — keeps that
  // structure (and each list's bullet/numbered semantics) intact instead of
  // collapsing everything into one flattened line.
  if (elementHasDirectBlockChild(node)) {
    const childTextIndent =
      node.tagName === "BLOCKQUOTE"
        ? (blockIndentLevelForElement(node) ?? inheritedTextIndent)
        : inheritedTextIndent;
    for (const child of [...node.childNodes]) {
      processPasteBlockNode(child, lines, indentTracker, childTextIndent);
    }
    return;
  }

  if (BLOCK_PASTE_TAGS.has(node.tagName)) {
    const lineHeight = sourceLineHeightFor(node);
    const wordList = takeWordListParagraphInfo(node);
    if (wordList) {
      pushPasteLineSegments(
        lines,
        getBlockLineHtmlForPaste(node),
        wordList.lineType,
        undefined,
        wordList.level > 0 ? wordList.level : undefined,
        lineHeight,
      );
      return;
    }
    const headingType = headingLineType(node.tagName);
    const textIndent =
      headingType === undefined
        ? (blockIndentLevelForElement(node) ?? inheritedTextIndent)
        : undefined;
    pushPasteLineSegments(
      lines,
      getBlockLineHtmlForPaste(node),
      headingType,
      undefined,
      undefined,
      lineHeight,
      textIndent,
    );
    return;
  }

  pushPasteLineSegments(lines, getInlineLineHtml(node));
}

const WORD_LIST_MARKER_STYLE = /mso-list\s*:\s*ignore/i;
const WORD_NUMBERED_MARKER = /^\(?([0-9]+|[a-z]{1,2}|[ivxlc]+)[.)]$/i;

/**
 * Microsoft Word / Outlook copy list items as `<p style="mso-list:l0 level2
 * lfo1">` with the bullet glyph in a `mso-list:Ignore` span. Removes that
 * glyph from `element` and returns the list type and zero-based level.
 */
function takeWordListParagraphInfo(
  element: HTMLElement,
): { lineType: "bullet" | "numbered"; level: number } | null {
  const match = element
    .getAttribute("style")
    ?.match(/mso-list\s*:\s*l\d+\s+level(\d+)/i);
  if (!match) return null;

  let marker = "";
  for (const candidate of element.querySelectorAll("[style]")) {
    if (WORD_LIST_MARKER_STYLE.test(candidate.getAttribute("style") ?? "")) {
      marker += candidate.textContent ?? "";
      candidate.remove();
    }
  }

  const level = Math.max(0, (Number.parseInt(match[1], 10) || 1) - 1);
  const markerText = marker.replace(/[\s\u00a0]+/g, "");
  return {
    lineType: WORD_NUMBERED_MARKER.test(markerText) ? "numbered" : "bullet",
    level,
  };
}

/**
 * Converts leading spaces / non-breaking spaces / tabs at the start of a
 * text line (VS Code, terminals, `white-space: pre` spans, `&nbsp;` runs) to
 * a block indent so the editor shows it as real indentation.
 */
function extractLeadingWhitespaceIndent(
  html: string,
): { html: string; level: number; whitespace: string } | null {
  if (typeof DOMParser === "undefined") return null;
  if (!/^(?:\s|&nbsp;|&#160;|\u00a0|<[^>]+>)*?(?:[ \t]|&nbsp;|&#160;|\u00a0)/i.test(html)) {
    return null;
  }

  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return null;

  const walker = doc.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );
  let whitespace = "";
  const consumed: Array<{ node: Text; length: number }> = [];
  let foundContent = false;

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = (node as Element).tagName;
      if (tag === "IMG" || tag === "BR") return null;
      continue;
    }

    const text = node.textContent ?? "";
    const leading = text.match(/^[ \t\u00a0]*/)?.[0] ?? "";
    whitespace += leading;
    consumed.push({ node: node as Text, length: leading.length });
    if (leading.length < text.length) {
      foundContent = true;
      break;
    }
  }

  if (!foundContent) return null;

  const normalized = whitespace.replace(/\u00a0/g, " ");
  const level = plainTextListIndentLevel(normalized);
  if (level < 1) return null;

  for (const { node, length } of consumed) {
    node.textContent = (node.textContent ?? "").slice(length);
  }

  return { html: root.innerHTML, level, whitespace: normalized };
}

function applyLeadingWhitespaceIndents(lines: PasteLinePart[]) {
  for (const line of lines) {
    if (line.lineType && line.lineType !== "text") continue;
    if (line.textIndent) continue;

    const extracted = extractLeadingWhitespaceIndent(line.html);
    if (!extracted) continue;

    line.html = extracted.html.trim() || "<br>";
    line.textIndent = Math.min(MAX_PASTE_TEXT_BLOCK_INDENT, extracted.level);
    line.leadingWhitespace = extracted.whitespace;
  }
}

type PasteFormatFrame = {
  tag: string;
  attributes: Array<[string, string]>;
};

function isPasteFormatWrapper(element: HTMLElement) {
  if (INLINE_FORMATTING_WRAP_TAGS.has(element.tagName)) {
    return true;
  }

  if (element.tagName === "SPAN" || element.tagName === "FONT") {
    return element.attributes.length > 0;
  }

  return element.tagName === "A" || element.tagName === "MARK";
}

function shouldAddFormatFrameWhenSplittingOnBreaks(element: HTMLElement) {
  if (element.tagName === "B") {
    return false;
  }

  if (formattingWrapperHasMixedContent(element)) {
    return false;
  }

  return isPasteFormatWrapper(element);
}

function createPasteFormatFrame(element: HTMLElement): PasteFormatFrame {
  const attributes: Array<[string, string]> = [];

  for (const attribute of [...element.attributes]) {
    const name = attribute.name.toLowerCase();
    if (
      name === "style" ||
      name === "href" ||
      name === "color" ||
      name === "face"
    ) {
      attributes.push([attribute.name, attribute.value]);
    }
  }

  return {
    tag: element.tagName.toLowerCase(),
    attributes,
  };
}

function wrapNodesInFormatFrames(
  nodes: Node[],
  frames: PasteFormatFrame[],
  doc: Document,
): string {
  if (nodes.length === 0) {
    return "";
  }

  const container = doc.createElement("div");
  let parent: HTMLElement = container;

  for (const frame of frames) {
    const wrapper = doc.createElement(frame.tag);
    for (const [name, value] of frame.attributes) {
      wrapper.setAttribute(name, value);
    }
    parent.appendChild(wrapper);
    parent = wrapper;
  }

  for (const node of nodes) {
    parent.appendChild(node);
  }

  return container.innerHTML.trim();
}

function splitNodeChildrenOnBreaks(
  nodes: Node[],
  frames: PasteFormatFrame[],
  doc: Document,
  segments: string[],
) {
  let currentNodes: Node[] = [];

  const flush = () => {
    if (currentNodes.length === 0) {
      return;
    }

    const html = wrapNodesInFormatFrames(currentNodes, frames, doc);
    if (html) {
      segments.push(html);
    }
    currentNodes = [];
  };

  for (const node of nodes) {
    if (node instanceof HTMLElement && node.tagName === "BR") {
      flush();
      continue;
    }

    if (node instanceof HTMLElement && node.querySelector("br")) {
      flush();
      const childFrames = shouldAddFormatFrameWhenSplittingOnBreaks(node)
        ? [...frames, createPasteFormatFrame(node)]
        : frames;
      splitNodeChildrenOnBreaks(
        [...node.childNodes],
        childFrames,
        doc,
        segments,
      );
      continue;
    }

    currentNodes.push(node.cloneNode(true));
  }

  flush();
}

/** Split HTML on <br> while keeping balanced inline formatting per segment. */
function splitHtmlOnBreaksToSegments(html: string): string[] {
  const doc = new DOMParser().parseFromString(
    `<div id="__paste_split_root__">${html}</div>`,
    "text/html",
  );
  const root = doc.getElementById("__paste_split_root__");
  if (!root || !root.querySelector("br")) {
    return [html.trim() || "<br>"];
  }

  const segments: string[] = [];
  splitNodeChildrenOnBreaks([...root.childNodes], [], doc, segments);
  return segments.length > 0 ? segments : ["<br>"];
}

function pushPasteLineSegments(
  lines: PasteLinePart[],
  html: string,
  lineType?: PasteLinePart["lineType"],
  checked?: boolean,
  listIndent?: number,
  lineHeight?: string,
  textIndent?: number,
) {
  if (!/<br\b/i.test(html)) {
    pushPasteLine(
      lines,
      html,
      lineType,
      checked,
      listIndent,
      lineHeight,
      textIndent,
    );
    return;
  }

  for (const segment of splitHtmlOnBreaksToSegments(html)) {
    if (isEmptyPasteLineHtml(segment)) continue;
    pushPasteLine(
      lines,
      segment,
      lineType,
      checked,
      listIndent,
      lineHeight,
      textIndent,
    );
  }
}

const PLAIN_BULLET_LINE = /^(\s*)([-*•⁃]\s+)(.*)$/;
const PLAIN_NUMBERED_LINE = /^(\s*)(\d+[.)]\s+)(.*)$/;
const PLAIN_CHECKLIST_LINE = /^(\s*)\[( |x|X)\]\s+(.*)$/;
const PLAIN_LIST_INDENT_SPACES = 2;

function plainTextListIndentLevel(leadingWhitespace: string) {
  const normalized = leadingWhitespace.replace(/\t/g, "  ");
  return Math.max(0, Math.floor(normalized.length / PLAIN_LIST_INDENT_SPACES));
}

export function plainTextLineToPastePart(line: string): PasteLinePart {
  const checklistMatch = line.match(PLAIN_CHECKLIST_LINE);
  if (checklistMatch) {
    const listIndent = plainTextListIndentLevel(checklistMatch[1]);
    return {
      html: escapeHtml(checklistMatch[3].trim()) || "<br>",
      lineType: "checklist",
      checked: checklistMatch[2].toLowerCase() === "x",
      listIndent: listIndent > 0 ? listIndent : undefined,
    };
  }

  const bulletMatch = line.match(PLAIN_BULLET_LINE);
  if (bulletMatch) {
    const listIndent = plainTextListIndentLevel(bulletMatch[1]);
    return {
      html: escapeHtml(bulletMatch[3].trim()) || "<br>",
      lineType: "bullet",
      listIndent: listIndent > 0 ? listIndent : undefined,
    };
  }

  const numberedMatch = line.match(PLAIN_NUMBERED_LINE);
  if (numberedMatch) {
    const listIndent = plainTextListIndentLevel(numberedMatch[1]);
    return {
      html: escapeHtml(numberedMatch[3].trim()) || "<br>",
      lineType: "numbered",
      listIndent: listIndent > 0 ? listIndent : undefined,
    };
  }

  if (line && !plainTextLineLooksLikeCode(line)) {
    const leadingMatch = line.match(/^(\s+)(\S[\s\S]*)$/);
    if (leadingMatch) {
      const textIndent = plainTextListIndentLevel(leadingMatch[1]);
      const content = leadingMatch[2];
      if (textIndent > 0 && content.trim()) {
        return {
          html: escapeHtml(content) || "<br>",
          textIndent,
          leadingWhitespace: leadingMatch[1],
        };
      }
    }
  }

  return {
    html: line ? escapeHtml(line) : "<br>",
  };
}

function pastePartPlainText(part: PasteLinePart) {
  if (typeof DOMParser === "undefined") {
    return part.html.replace(/<[^>]+>/g, "");
  }

  const doc = new DOMParser().parseFromString(part.html, "text/html");
  return (doc.body.textContent ?? "").replace(/\u00a0/g, " ");
}

function plainTextLineLooksLikeCode(line: string) {
  const trimmed = line.trim();
  if (!trimmed) return false;

  if (
    /^(<\?php|class\s+\w|interface\s+\w|function\s+\w|public\s+function|private\s+|protected\s+|\$\w|namespace\s+|use\s+[\w\\])/i.test(
      trimmed,
    )
  ) {
    return true;
  }

  if (
    /^(if\s*\(|for\s*\(|foreach\s*\(|while\s*\(|switch\s*\(|return\s+|echo\s+|new\s+\w|throw\s+)/.test(
      trimmed,
    )
  ) {
    return true;
  }

  if (/^[{}();]+$/.test(trimmed)) return true;
  if (/^->\w|^\$\w+\s*=|^\$this->/.test(trimmed)) return true;
  if (/^\w+\s*\([^)]*\)\s*:\s*\w+/.test(trimmed)) return true;
  if (/^}\s*(else|catch|finally)\b/.test(trimmed)) return true;

  return false;
}

/** Turns a text part into a code line, restoring indent stripped earlier. */
function pastePartAsCodeLine(part: PasteLinePart): PasteLinePart {
  if (part.lineType && part.lineType !== "text") {
    return part;
  }

  const { textIndent, leadingWhitespace, ...rest } = part;
  const indent =
    leadingWhitespace ?? (textIndent ? " ".repeat(textIndent * 2) : "");
  return {
    ...rest,
    html: indent ? `${escapeHtml(indent)}${rest.html}` : rest.html,
    lineType: "code",
  };
}

function applyPlainTextCodeBlockHeuristics(parts: PasteLinePart[]) {
  if (parts.length === 0) return parts;

  if (
    parts.length === 1 &&
    plainTextLineLooksLikeCode(pastePartPlainText(parts[0]!))
  ) {
    return [pastePartAsCodeLine(parts[0]!)];
  }

  const result: PasteLinePart[] = [];
  let index = 0;

  while (index < parts.length) {
    const current = parts[index]!;
    if (
      current.lineType &&
      current.lineType !== "text" &&
      current.lineType !== "code"
    ) {
      result.push(current);
      index += 1;
      continue;
    }

    if (!plainTextLineLooksLikeCode(pastePartPlainText(current))) {
      result.push(current);
      index += 1;
      continue;
    }

    let end = index;
    while (end < parts.length) {
      const part = parts[end]!;
      if (
        part.lineType &&
        part.lineType !== "text" &&
        part.lineType !== "code"
      ) {
        break;
      }

      const linePlain = pastePartPlainText(part);
      const trimmed = linePlain.trim();
      if (trimmed === "") {
        if (
          end + 1 < parts.length &&
          plainTextLineLooksLikeCode(pastePartPlainText(parts[end + 1]!))
        ) {
          end += 1;
          continue;
        }
        break;
      }

      if (
        !plainTextLineLooksLikeCode(linePlain) &&
        !/^\s{2,}/.test(linePlain) &&
        !part.textIndent
      ) {
        break;
      }

      end += 1;
    }

    const runLength = end - index;
    if (runLength >= 2) {
      for (let runIndex = index; runIndex < end; runIndex += 1) {
        result.push(pastePartAsCodeLine(parts[runIndex]!));
      }
    } else {
      result.push(current);
    }

    index = end;
  }

  return result;
}

export function plainTextToPasteLineParts(plainText: string): PasteLinePart[] {
  const normalized = normalizeClipboardPlainText(plainText);
  const lines = normalized.split("\n");

  if (lines.length > 1 && lines.at(-1) === "") {
    lines.pop();
  }

  if (lines.length === 0) {
    return [{ html: "<br>" }];
  }

  return applyPlainTextCodeBlockHeuristics(
    lines.map((line) => plainTextLineToPastePart(line)),
  );
}

function pastedHtmlHasBlockStructure(html: string) {
  return /<(p|div|ul|ol|li|h[1-6]|pre)\b/i.test(html);
}

const INLINE_CLIPBOARD_TAGS = new Set([
  "SPAN",
  "FONT",
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "DEL",
  "INS",
  "MARK",
  "SUB",
  "SUP",
  "A",
  "CODE",
  "KBD",
  "SAMP",
  "VAR",
  "SMALL",
  "BIG",
  "ABBR",
  "CITE",
  "Q",
  "TIME",
  "LABEL",
]);

function isInlineClipboardNode(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) return true;
  if (!(node instanceof HTMLElement)) return false;
  if (!INLINE_CLIPBOARD_TAGS.has(node.tagName)) return false;
  return [...node.children].every((child) => isInlineClipboardNode(child));
}

function splitNonBlockClipboardHtml(cleaned: string): string[] {
  const doc = parseClipboardHtmlDocument(cleaned);

  if (doc.body.querySelector("br")) {
    return splitHtmlOnBreaksToSegments(cleaned);
  }

  const meaningfulNodes = [...doc.body.childNodes].filter((node) =>
    node.nodeType === Node.TEXT_NODE
      ? Boolean(node.textContent?.trim())
      : node.nodeType === Node.ELEMENT_NODE,
  );

  // A partial-paragraph copy (e.g. `<span style="color">Red</span> normal`) is
  // a single line of inline runs, not one line per node.
  if (
    meaningfulNodes.length > 1 &&
    meaningfulNodes.some((node) => node.nodeType === Node.TEXT_NODE) &&
    meaningfulNodes.every(isInlineClipboardNode)
  ) {
    return [doc.body.innerHTML.trim() || "<br>"];
  }

  if (meaningfulNodes.length > 1) {
    return meaningfulNodes
      .map((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          return escapeHtml(node.textContent ?? "");
        }
        if (node instanceof HTMLElement) {
          // Keep inline wrappers so their color / formatting survives.
          return isInlineClipboardNode(node)
            ? node.outerHTML.trim()
            : node.innerHTML.trim();
        }
        return "";
      })
      .filter((segment) => segment.trim());
  }

  if (meaningfulNodes.length === 1 && meaningfulNodes[0] instanceof HTMLElement) {
    const element = meaningfulNodes[0];

    if (elementHasDirectBlockChild(element)) {
      const blockChildren = [...element.children].filter(
        (child): child is HTMLElement =>
          child instanceof HTMLElement && BLOCK_PASTE_TAGS.has(child.tagName),
      );
      if (blockChildren.length > 1) {
        return blockChildren.map((child) => getInlineLineHtml(child));
      }
    }

    const inlineChildren = [...element.children].filter(
      (child): child is HTMLElement => child instanceof HTMLElement,
    );
    if (
      inlineChildren.length > 1 &&
      (formattingWrapperShouldUnwrap(element) ||
        INLINE_FORMATTING_WRAP_TAGS.has(element.tagName))
    ) {
      return inlineChildren
        .map((child) => child.innerHTML.trim())
        .filter(Boolean);
    }
  }

  return [cleaned.trim() || "<br>"];
}

/** Font-size resolution cache for the paste currently being converted. */
let pasteFontSizeCache: Map<HTMLElement, number | null> | null = null;

function sourceLineHeightFor(element: HTMLElement) {
  return resolveSourceLineHeightRatio(element, pasteFontSizeCache ?? new Map());
}

export function htmlToPasteLineParts(html: string): PasteLinePart[] {
  // Structure (list nesting, indentation) is extracted from the lightly
  // cleaned — but not yet attribute-stripped — HTML, since full
  // sanitization (via `sanitizePastedHtml`) removes the inline
  // `padding-inline-start`/`margin-left` styles that encode indentation
  // for sources like Google Docs. Each line's own content is sanitized
  // individually afterward, so this is not a security trade-off.
  const cleaned = stripOfficeHtmlCruft(html);
  if (!cleaned.trim()) {
    return [{ html: "<br>" }];
  }

  if (isDetailLinesClipboardHtml(cleaned)) {
    const parts = detailLinesHtmlToPasteLineParts(cleaned);
    for (const line of parts) {
      line.html = prepareDetailLinesClipboardLineHtml(line.html);
    }
    return parts.length > 0 ? parts : [{ html: "<br>" }];
  }

  if (!pastedHtmlHasBlockStructure(cleaned)) {
    return splitNonBlockClipboardHtml(cleaned).map((segment) => ({
      html: sanitizePastedHtml(segment).trim() || "<br>",
    }));
  }

  const doc = parseClipboardHtmlDocument(cleaned);
  // Line heights are resolved against the source sizes before text runs are
  // wrapped, so both read the same inline styles.
  pasteFontSizeCache = new Map();
  bakeSourceFontSizes(doc, pasteFontSizeCache);

  const lines: PasteLinePart[] = [];
  const indentTracker = createListIndentTracker();

  try {
    for (const child of [...doc.body.childNodes]) {
      processPasteBlockNode(child, lines, indentTracker);
    }
  } finally {
    pasteFontSizeCache = null;
  }

  if (lines.length === 0) {
    const sanitized = sanitizePastedHtml(cleaned);
    return [{ html: sanitized.trim() || "<br>" }];
  }

  for (const line of lines) {
    if (line.lineType === "code") {
      line.html = sanitizePastedHtmlForCodeLine(line.html).trim() || "<br>";
    } else if (line.lineHeight) {
      line.html =
        sanitizePastedHtml(line.html, { mode: "externalBody" }).trim() || "<br>";
    } else {
      line.html = sanitizePastedHtml(line.html).trim() || "<br>";
    }
  }

  applyLeadingWhitespaceIndents(lines);

  return lines;
}
