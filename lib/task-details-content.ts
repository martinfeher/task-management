const EMPTY_DETAILS_HTML = new Set([
  "",
  "<br>",
  "<div><br></div>",
  "<p><br></p>",
]);

export function taskDetailsToPlainText(details: string) {
  if (!details.trim()) return "";

  return details
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#160;|&#x0*a0;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\u00a0|\u200B/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function plainTextToTaskDetails(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return "";

  return trimmed
    .split("\n")
    .map(
      (line) =>
        `<div class="detail-line" data-line-type="text">${line ? escapeHtml(line) : "<br>"}</div>`,
    )
    .join("");
}

const TASK_IMAGE_URL_PATTERN =
  /\/api\/task-images\/[a-z0-9]+\/[a-z0-9-]+\.(?:jpe?g|png|gif|webp|svg|bmp|avif|heic|heif)/gi;

const TASK_RASTER_IMAGE_URL_PATTERN =
  /\/api\/task-images\/[a-z0-9]+\/[a-z0-9-]+\.(?:jpe?g|png|gif|webp|bmp|avif|heic|heif)/i;

const PDF_PREVIEW_ATTR_PATTERN =
  /data-detail-file-preview=["']([^"']+)["']/i;

const PDF_PREVIEW_IMAGE_PATTERNS = [
  /<img[^>]*class=["'][^"']*detail-file-attachment-preview-image[^"']*["'][^>]*src=["']([^"']+)["'][^>]*>/i,
  /<img[^>]*src=["']([^"']+)["'][^>]*class=["'][^"']*detail-file-attachment-preview-image[^"']*["'][^>]*>/i,
] as const;

function normalizeTaskImageApiPath(src: string) {
  const trimmed = src.trim();
  const match = trimmed.match(/\/api\/task-images\/[a-z0-9]+\/[a-z0-9-]+\.[a-z0-9]+/i);
  return match?.[0] ?? (trimmed.startsWith("/api/task-images/") ? trimmed.split("?")[0] : null);
}

function isVectorTaskImagePath(path: string) {
  return /\.svg(?:\?|$)/i.test(path);
}

/** First-page JPEG/PNG stored for a PDF attachment (`data-detail-file-preview` or preview img). */
export function extractPdfAttachmentPreviewImageSrc(details: string): string | null {
  if (!details) return null;

  const fromAttr = PDF_PREVIEW_ATTR_PATTERN.exec(details)?.[1];
  if (fromAttr) {
    const normalized = normalizeTaskImageApiPath(fromAttr);
    if (normalized) return normalized;
  }

  for (const pattern of PDF_PREVIEW_IMAGE_PATTERNS) {
    const src = pattern.exec(details)?.[1];
    if (!src) continue;
    const normalized = normalizeTaskImageApiPath(src);
    if (normalized) return normalized;
  }

  return null;
}

/**
 * Thumbnail for task lists / search: prefer a PDF first-page raster, then the first
 * non-SVG task image (skip vector placeholders when a raster exists).
 */
export function extractTaskListPreviewImage(details: string): string | null {
  const pdfPreview = extractPdfAttachmentPreviewImageSrc(details);
  if (pdfPreview) return pdfPreview;

  if (!details?.includes("/api/task-images/")) return null;

  let fallbackSvg: string | null = null;
  for (const match of details.matchAll(TASK_IMAGE_URL_PATTERN)) {
    const path = match[0];
    if (isVectorTaskImagePath(path)) {
      fallbackSvg ??= path;
      continue;
    }
    return path;
  }

  return fallbackSvg;
}

/** Stored task image URLs referenced in details HTML, in document order (unique). */
export function extractTaskDetailImageSrcs(details: string): string[] {
  if (!details || !details.includes("/api/task-images/")) return [];

  const srcs: string[] = [];
  const seen = new Set<string>();

  for (const match of details.matchAll(TASK_IMAGE_URL_PATTERN)) {
    if (seen.has(match[0])) continue;
    seen.add(match[0]);
    srcs.push(match[0]);
  }

  return srcs;
}

/** Like {@link extractTaskDetailImageSrcs} but lists the list-preview image first when set. */
export function extractTaskDetailImageSrcsForListPreview(details: string): string[] {
  const srcs = extractTaskDetailImageSrcs(details);
  const preview = extractTaskListPreviewImage(details);
  if (!preview || srcs[0] === preview) {
    return srcs;
  }
  return [preview, ...srcs.filter((path) => path !== preview)];
}

export function isTaskRasterImageApiPath(path: string) {
  return TASK_RASTER_IMAGE_URL_PATTERN.test(path);
}

/** No title and no meaningful body (used for completed/archive cleanup). */
export function isTaskTitleAndDetailsEmpty(name: string, details: string) {
  return !name.trim() && !taskDetailsHasContent(details);
}

export function taskDetailsHasContent(details: string) {
  const trimmed = details.trim();
  if (!trimmed || EMPTY_DETAILS_HTML.has(trimmed)) {
    return false;
  }

  if (
    trimmed.includes("detail-image-wrapper") ||
    /<img[\s>]/i.test(trimmed)
  ) {
    return true;
  }

  const text = trimmed
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#160;|&#x0*a0;/gi, " ")
    .replace(/\u00a0|\u200B/g, " ")
    .trim();

  return text.length > 0;
}

type ResolveTaskDetailsForSaveOptions = {
  /** When true, an intentional clear (empty body) is persisted. */
  allowClear?: boolean;
};

/** Avoid overwriting meaningful saved details with an empty snapshot during load. */
export function shouldPersistTaskDetails(
  nextDetails: string,
  savedDetails: string,
  options?: ResolveTaskDetailsForSaveOptions,
) {
  if (nextDetails === savedDetails) return false;

  if (
    !options?.allowClear &&
    !taskDetailsHasContent(nextDetails) &&
    taskDetailsHasContent(savedDetails)
  ) {
    return false;
  }

  return true;
}

export function resolveTaskDetailsForSave(
  nextDetails: string,
  savedDetails: string,
  options?: ResolveTaskDetailsForSaveOptions,
) {
  return shouldPersistTaskDetails(nextDetails, savedDetails, options)
    ? nextDetails
    : savedDetails;
}

/** Note editor shows the title in the first line; drop body that only repeats the title. */
export function noteDetailsWithoutRedundantTitle(
  title: string,
  details: string,
  isNote: boolean,
) {
  if (!isNote) return details;

  const trimmedTitle = title.trim();
  if (!trimmedTitle || !taskDetailsHasContent(details)) return details;

  if (taskDetailsToPlainText(details) === trimmedTitle) {
    return "";
  }

  return details;
}
