import { DETAIL_PDF_PREVIEW_HEIGHT_PX } from "@/lib/pdf-first-page-preview";

export const PDF_PREVIEW_RESIZE_MIN_HEIGHT_PX = 80;
export const PDF_PREVIEW_RESIZE_MAX_HEIGHT_PX = DETAIL_PDF_PREVIEW_HEIGHT_PX;

/** Bootstrap Icons `BsTextareaResize` (react-icons/bs) — inlined for contenteditable DOM. */
const BS_TEXTAREA_RESIZE_ICON =
  '<svg stroke="currentColor" fill="currentColor" stroke-width="0" viewBox="0 0 16 16" aria-hidden="true"><path d="M0 4.5A2.5 2.5 0 0 1 2.5 2h11A2.5 2.5 0 0 1 16 4.5v7a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 0 11.5zM2.5 3A1.5 1.5 0 0 0 1 4.5v7A1.5 1.5 0 0 0 2.5 13h11a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 13.5 3zm10.854 4.646a.5.5 0 0 1 0 .708l-3 3a.5.5 0 0 1-.708-.708l3-3a.5.5 0 0 1 .708 0m0 2.5a.5.5 0 0 1 0 .708l-.5.5a.5.5 0 0 1-.708-.708l.5-.5a.5.5 0 0 1 .708 0"></path></svg>';

function clampPreviewHeight(value: number) {
  return Math.min(
    PDF_PREVIEW_RESIZE_MAX_HEIGHT_PX,
    Math.max(PDF_PREVIEW_RESIZE_MIN_HEIGHT_PX, Math.round(value)),
  );
}

export function readPdfPreviewDisplayHeight(image: HTMLImageElement): number {
  const fromData = image.dataset.pdfPreviewHeight;
  if (fromData) {
    const parsed = Number.parseFloat(fromData);
    if (Number.isFinite(parsed) && parsed > 0) {
      return clampPreviewHeight(parsed);
    }
  }

  const fromStyle = Number.parseFloat(image.style.height);
  if (Number.isFinite(fromStyle) && fromStyle > 0) {
    return clampPreviewHeight(fromStyle);
  }

  return PDF_PREVIEW_RESIZE_MAX_HEIGHT_PX;
}

export function applyPdfPreviewDisplaySize(
  image: HTMLImageElement,
  height: number,
) {
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;
  const aspectRatio =
    naturalWidth > 0 && naturalHeight > 0
      ? naturalWidth / naturalHeight
      : readPdfPreviewDisplayHeight(image) > 0
        ? image.offsetWidth / Math.max(1, image.offsetHeight)
        : 0.75;

  const clampedHeight = clampPreviewHeight(height);
  const width = Math.max(1, Math.round(clampedHeight * aspectRatio));

  image.dataset.pdfPreviewHeight = String(clampedHeight);
  if (naturalWidth > 0 && naturalHeight > 0) {
    image.style.aspectRatio = `${naturalWidth} / ${naturalHeight}`;
  }
  image.style.height = `${clampedHeight}px`;
  image.style.width = `${width}px`;
  image.style.maxWidth = "100%";
}

function getPdfPreviewImageSize(image: HTMLImageElement) {
  const height = readPdfPreviewDisplayHeight(image);
  const rect = image.getBoundingClientRect();
  const width =
    image.offsetWidth ||
    rect.width ||
    Math.max(
      1,
      Math.round(
        height * (image.naturalWidth / Math.max(1, image.naturalHeight)),
      ),
    );

  return {
    width: Math.max(1, Math.round(width)),
    height: clampPreviewHeight(height),
  };
}

export function ensurePdfPreviewResizeHandle(previewHost: HTMLElement) {
  if (previewHost.querySelector(".detail-pdf-preview-resize-handle")) return;

  const handle = document.createElement("button");
  handle.type = "button";
  handle.className = "detail-pdf-preview-resize-handle";
  handle.dataset.pdfPreviewResize = "se";
  handle.contentEditable = "false";
  handle.setAttribute("aria-label", "Resize PDF preview");
  handle.innerHTML = BS_TEXTAREA_RESIZE_ICON;
  previewHost.appendChild(handle);
}

export function isPdfPreviewResizeHandle(element: EventTarget | null) {
  return (
    element instanceof HTMLElement &&
    Boolean(element.closest("[data-pdf-preview-resize]"))
  );
}

export function startPdfPreviewResize(
  event: PointerEvent,
  previewHost: HTMLElement,
  onComplete: () => void,
) {
  const rawImage = previewHost.querySelector(
    "img.detail-file-attachment-preview-image",
  );
  if (!(rawImage instanceof HTMLImageElement)) return;
  const previewImage: HTMLImageElement = rawImage;

  const handleTarget = event.target;
  if (!(handleTarget instanceof HTMLElement)) return;

  const rawHandle = handleTarget.closest<HTMLElement>(
    "[data-pdf-preview-resize]",
  );
  if (!(rawHandle instanceof HTMLElement)) return;
  const resizeHandle: HTMLElement = rawHandle;

  event.preventDefault();
  event.stopPropagation();

  const startY = event.clientY;
  const { height: startHeight, width: startWidth } =
    getPdfPreviewImageSize(previewImage);
  const aspectRatio = startWidth / startHeight;

  previewHost.dataset.resizing = "true";
  resizeHandle.setPointerCapture(event.pointerId);
  document.body.style.cursor = "nwse-resize";
  document.body.style.userSelect = "none";

  function onPointerMove(moveEvent: PointerEvent) {
    const deltaY = moveEvent.clientY - startY;
    let nextHeight = startHeight + deltaY;
    nextHeight = clampPreviewHeight(nextHeight);
    const nextWidth = nextHeight * aspectRatio;

    previewImage.dataset.pdfPreviewHeight = String(nextHeight);
    previewImage.style.height = `${nextHeight}px`;
    previewImage.style.width = `${Math.max(1, Math.round(nextWidth))}px`;
    previewImage.style.maxWidth = "100%";
  }

  function onPointerUp() {
    if (resizeHandle.hasPointerCapture(event.pointerId)) {
      resizeHandle.releasePointerCapture(event.pointerId);
    }
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerUp);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    delete previewHost.dataset.resizing;
    applyPdfPreviewDisplaySize(
      previewImage,
      readPdfPreviewDisplayHeight(previewImage),
    );
    onComplete();
  }

  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerUp);
}