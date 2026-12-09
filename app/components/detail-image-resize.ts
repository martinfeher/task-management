import {
  syncImageCanvasLineBounds,
  writeFreeImagePlacement,
} from "./detail-image-canvas";
import { getMinAllowedWrapperTop } from "./detail-image-text-clearance";
import { syncDetailImageControlLayout } from "./detail-image-control-layout";

export type ImageResizeHandle =
  | "n"
  | "s"
  | "e"
  | "w"
  | "ne"
  | "nw"
  | "se"
  | "sw";

const RESIZE_HANDLES: ImageResizeHandle[] = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
];

const MIN_IMAGE_WIDTH = 80;
const MIN_IMAGE_HEIGHT = 60;

/** Minimum display width for a newly inserted task-detail image. */
export const MIN_DETAIL_IMAGE_DISPLAY_WIDTH = 250;

/** Cap initial uploaded image width to this fraction of the task details panel. */
export const DETAIL_IMAGE_MAX_PANEL_WIDTH_RATIO = 0.75;

function resolveTaskDetailsPanelWidth(
  editor: HTMLElement | null | undefined,
): number | null {
  if (!editor) return null;

  const panel = editor.closest<HTMLElement>("[data-task-details-panel]");
  const width = panel?.clientWidth ?? editor.clientWidth;
  if (!Number.isFinite(width) || width <= 0) return null;

  return width;
}

export function resolveMaxDetailImageDisplayWidth(
  editor: HTMLElement | null | undefined,
): number | null {
  const panelWidth = resolveTaskDetailsPanelWidth(editor);
  if (panelWidth == null) return null;

  return Math.max(1, Math.floor(panelWidth * DETAIL_IMAGE_MAX_PANEL_WIDTH_RATIO));
}

function clampDetailImageDisplayWidth(
  width: number,
  maxDisplayWidth?: number | null,
): number {
  if (
    maxDisplayWidth == null ||
    !Number.isFinite(maxDisplayWidth) ||
    maxDisplayWidth <= 0
  ) {
    return width;
  }

  return Math.min(width, maxDisplayWidth);
}

/** First image in the editor (no existing detail images): scale tiny sources up. */
const FIRST_DETAIL_IMAGE_WIDTH_SCALE_UNDER_300 = 2;
const FIRST_DETAIL_IMAGE_WIDTH_SCALE_UNDER_500 = 1.5;
const FIRST_DETAIL_IMAGE_SMALL_ORIGINAL_MAX = 300;
const FIRST_DETAIL_IMAGE_MEDIUM_ORIGINAL_MAX = 500;

const CURSOR_BY_HANDLE: Record<ImageResizeHandle, string> = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  nw: "nwse-resize",
  se: "nwse-resize",
};

function parseMarginLeft(element: HTMLElement) {
  const parsed = parseFloat(element.style.marginLeft);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseMarginTop(element: HTMLElement) {
  const parsed = parseFloat(element.style.marginTop);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseOffsetPx(element: HTMLElement, property: "left" | "top") {
  const fromAttr =
    property === "left"
      ? element.getAttribute("data-free-x")
      : element.getAttribute("data-free-y");
  if (fromAttr != null && fromAttr !== "") {
    const parsedAttr = Number.parseFloat(fromAttr);
    if (Number.isFinite(parsedAttr)) return Math.round(parsedAttr);
  }
  const parsed = Number.parseFloat(element.style[property]);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function isFreePositionedWrapper(wrapper: HTMLElement) {
  return (
    wrapper.dataset.freePosition === "true" ||
    wrapper.hasAttribute("data-free-x") ||
    wrapper.hasAttribute("data-free-y")
  );
}

function isUpwardHeightHandle(handle: ImageResizeHandle) {
  return handle === "n" || handle === "ne" || handle === "nw";
}

/** Handles whose drag moves the left edge (right edge/opposite side stays fixed). */
function isWestHandle(handle: ImageResizeHandle) {
  return handle === "w" || handle === "nw" || handle === "sw";
}

type ResizeStartState = {
  startWidth: number;
  startHeight: number;
  startMarginLeft: number;
  startMarginTop: number;
  startWrapperTop: number;
  minAllowedTop: number;
  lineWidth: number;
};

function clampResizeLayout(
  handle: ImageResizeHandle,
  aspectRatio: number,
  deltaX: number,
  deltaY: number,
  state: ResizeStartState,
) {
  // The aspect ratio is always preserved: every handle (edges and corners)
  // derives the other dimension from the width/height ratio.
  let { width, height } = computeResizeSize(
    handle,
    state.startWidth,
    state.startHeight,
    aspectRatio,
    deltaX,
    deltaY,
  );

  const maxUpward = Math.max(0, state.startWrapperTop - state.minAllowedTop);
  const maxHeightFromTop = state.startHeight + 2 * maxUpward;

  if (isUpwardHeightHandle(handle) && height > maxHeightFromTop) {
    height = maxHeightFromTop;
    width = height * aspectRatio;
  }

  // The edge opposite the dragged handle stays fixed, so the available growth
  // room is bounded by the space between that fixed edge and the line's own
  // edge (not a symmetric/centered allowance).
  const minWidth = Math.max(MIN_IMAGE_WIDTH, MIN_IMAGE_HEIGHT * aspectRatio);
  let maxWidth = isWestHandle(handle)
    ? state.startWidth + state.startMarginLeft
    : state.lineWidth - state.startMarginLeft;
  maxWidth = Math.min(state.lineWidth, maxWidth);
  maxWidth = Math.max(minWidth, maxWidth);

  if (width > maxWidth) {
    width = maxWidth;
    height = width / aspectRatio;
    if (isUpwardHeightHandle(handle) && height > maxHeightFromTop) {
      height = maxHeightFromTop;
      width = height * aspectRatio;
    }
  }

  width = Math.max(minWidth, Math.round(width));
  height = Math.max(1, Math.round(width / aspectRatio));

  // Keep the edge opposite the dragged handle fixed: east handles grow the
  // image to the right (left edge/marginLeft unchanged); west handles grow
  // it to the left (right edge stays fixed by shifting marginLeft back by
  // the full width delta, not half of it).
  let marginLeft = state.startMarginLeft;
  if (isWestHandle(handle)) {
    marginLeft = state.startMarginLeft - (width - state.startWidth);
  }
  let marginTop = state.startMarginTop;

  if (isUpwardHeightHandle(handle)) {
    marginTop = state.startMarginTop + (state.startHeight - height);

    const estimatedTop = state.startWrapperTop - (height - state.startHeight) / 2;
    if (estimatedTop < state.minAllowedTop) {
      marginTop += state.minAllowedTop - estimatedTop;
    }
  }

  marginLeft = Math.max(
    0,
    Math.min(state.lineWidth - width, Math.round(marginLeft)),
  );

  return { width, height, marginLeft, marginTop };
}

function applyWrapperPosition(
  line: HTMLElement,
  wrapper: HTMLElement,
  marginLeft: number,
  marginTop: number,
  imageWidth: number,
) {
  const maxHorizontalOffset = Math.max(0, line.clientWidth - imageWidth);
  const clampedLeft = Math.max(
    0,
    Math.min(maxHorizontalOffset, Math.round(marginLeft)),
  );
  const clampedTop = Math.max(0, Math.round(marginTop));

  if (isFreePositionedWrapper(wrapper)) {
    writeFreeImagePlacement(wrapper, {
      x: clampedLeft,
      y: clampedTop,
      w: imageWidth,
    });
    return;
  }

  wrapper.style.marginLeft = clampedLeft === 0 ? "" : `${clampedLeft}px`;
  wrapper.style.marginTop =
    Math.abs(marginTop) < 0.5 ? "" : `${Math.round(marginTop)}px`;
}

function enforceLayoutBounds(
  line: HTMLElement,
  wrapper: HTMLElement,
  image: HTMLImageElement,
  minAllowedTop: number,
  handle: ImageResizeHandle,
) {
  const lineRect = line.getBoundingClientRect();
  let wrapperRect = wrapper.getBoundingClientRect();

  if (
    isUpwardHeightHandle(handle) &&
    wrapperRect.top < minAllowedTop - 0.5
  ) {
    const marginTop = parseMarginTop(wrapper) + (minAllowedTop - wrapperRect.top);
    wrapper.style.marginTop =
      Math.abs(marginTop) < 0.5 ? "" : `${Math.round(marginTop)}px`;
    wrapperRect = wrapper.getBoundingClientRect();
  }

  if (wrapperRect.left < lineRect.left - 0.5) {
    const marginLeft = parseMarginLeft(wrapper) + (lineRect.left - wrapperRect.left);
    wrapper.style.marginLeft =
      marginLeft <= 0 ? "" : `${Math.round(marginLeft)}px`;
    wrapperRect = wrapper.getBoundingClientRect();
  }

  if (wrapperRect.right > lineRect.right + 0.5) {
    const overflow = wrapperRect.right - lineRect.right;
    let marginLeft = parseMarginLeft(wrapper) - overflow;
    const { width: imageWidth, height: imageHeight } =
      getImageDimensions(image);

    if (marginLeft < 0) {
      const nextWidth = Math.max(
        MIN_IMAGE_WIDTH,
        (MIN_IMAGE_HEIGHT * imageWidth) / imageHeight,
        Math.round(imageWidth - (overflow + Math.abs(marginLeft))),
      );
      // Scale the height with the width so the aspect ratio stays fixed.
      applyImageSize(
        image,
        nextWidth,
        Math.round((nextWidth * imageHeight) / imageWidth),
      );
      marginLeft = 0;
    }

    wrapper.style.marginLeft =
      marginLeft <= 0 ? "" : `${Math.round(marginLeft)}px`;
  }
}

function computeResizeSize(
  handle: ImageResizeHandle,
  startWidth: number,
  startHeight: number,
  aspectRatio: number,
  deltaX: number,
  deltaY: number,
) {
  let nextWidth = startWidth;
  let nextHeight = startHeight;

  switch (handle) {
    case "e":
      nextWidth = startWidth + deltaX;
      nextHeight = nextWidth / aspectRatio;
      break;
    case "w":
      nextWidth = startWidth - deltaX;
      nextHeight = nextWidth / aspectRatio;
      break;
    case "s":
      nextHeight = startHeight + deltaY;
      nextWidth = nextHeight * aspectRatio;
      break;
    case "n":
      nextHeight = startHeight - deltaY;
      nextWidth = nextHeight * aspectRatio;
      break;
    case "se":
      nextHeight = startHeight + deltaY;
      nextWidth = nextHeight * aspectRatio;
      break;
    case "sw":
      nextHeight = startHeight + deltaY;
      nextWidth = nextHeight * aspectRatio;
      break;
    case "ne":
      nextHeight = startHeight - deltaY;
      nextWidth = nextHeight * aspectRatio;
      break;
    case "nw":
      nextHeight = startHeight - deltaY;
      nextWidth = nextHeight * aspectRatio;
      break;
    default:
      break;
  }

  // Minimum sizes are applied by the caller so the aspect ratio is kept.
  return {
    width: Math.round(nextWidth),
    height: Math.round(nextHeight),
  };
}

function getImageDimensions(image: HTMLImageElement) {
  const rect = image.getBoundingClientRect();
  const width = image.offsetWidth || rect.width;
  const height = image.offsetHeight || rect.height;

  return {
    width: Math.max(width, MIN_IMAGE_WIDTH),
    height: Math.max(height, MIN_IMAGE_HEIGHT),
  };
}

function applyImageSize(image: HTMLImageElement, width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || height <= 0) {
    return;
  }

  const ratio = width / height;
  let w = Math.max(MIN_IMAGE_WIDTH, Math.round(width));
  let h = Math.max(MIN_IMAGE_HEIGHT, Math.round(height));

  if (h < MIN_IMAGE_HEIGHT) {
    h = MIN_IMAGE_HEIGHT;
    w = Math.max(MIN_IMAGE_WIDTH, Math.round(h * ratio));
  }
  if (w < MIN_IMAGE_WIDTH) {
    w = MIN_IMAGE_WIDTH;
    h = Math.max(MIN_IMAGE_HEIGHT, Math.round(w / ratio));
  }

  image.style.width = `${w}px`;
  image.style.height = "auto";
  image.style.aspectRatio = `${w} / ${h}`;
  image.style.maxWidth = "100%";
  image.style.objectFit = "contain";
}

function readDetailImageDisplayWidth(image: HTMLImageElement): number | null {
  const inlineWidth = Number.parseFloat(image.style.width);
  if (Number.isFinite(inlineWidth) && inlineWidth > 0) {
    return inlineWidth;
  }

  const wrapper = image.closest(".detail-image-wrapper");
  if (wrapper instanceof HTMLElement) {
    const freeWidth = Number.parseFloat(wrapper.getAttribute("data-free-w") ?? "");
    if (Number.isFinite(freeWidth) && freeWidth > 0) {
      return freeWidth;
    }
  }

  if (image.complete && image.naturalWidth > 0 && image.offsetWidth > 0) {
    return image.offsetWidth;
  }

  return null;
}

export function collectDetailImageDisplayWidths(
  editor: HTMLElement,
  excludeImage?: HTMLImageElement | null,
): number[] {
  const widths: number[] = [];

  editor.querySelectorAll("img.detail-image").forEach((node) => {
    if (!(node instanceof HTMLImageElement)) return;
    if (excludeImage && node === excludeImage) return;
    if (node.closest(".detail-file-attachment-wrapper")) return;

    const width = readDetailImageDisplayWidth(node);
    if (width != null) {
      widths.push(width);
    }
  });

  return widths;
}

/**
 * Display width for a task-detail image being inserted or normalized.
 *
 * - When other images already exist in the editor: average their display widths,
 *   but never below {@link MIN_DETAIL_IMAGE_DISPLAY_WIDTH}.
 * - When this is the first image: scale from the original pixel width —
 *   2× if original &lt; 300px, 1.5× if original &lt; 500px, otherwise natural width —
 *   then enforce the same minimum.
 * - Never wider than {@link DETAIL_IMAGE_MAX_PANEL_WIDTH_RATIO} of the task details panel
 *   when {@link maxDisplayWidth} is provided.
 *
 * Height is always derived from width using the original aspect ratio.
 */
export function computeInitialDetailImageDisplayWidth(
  naturalWidth: number,
  existingDisplayWidths: number[],
  maxDisplayWidth?: number | null,
): number {
  if (!Number.isFinite(naturalWidth) || naturalWidth <= 0) {
    return clampDetailImageDisplayWidth(
      MIN_DETAIL_IMAGE_DISPLAY_WIDTH,
      maxDisplayWidth,
    );
  }

  let targetWidth: number;

  if (existingDisplayWidths.length > 0) {
    const averageWidth =
      existingDisplayWidths.reduce((sum, value) => sum + value, 0) /
      existingDisplayWidths.length;
    targetWidth = Math.max(MIN_DETAIL_IMAGE_DISPLAY_WIDTH, averageWidth);
  } else if (naturalWidth < FIRST_DETAIL_IMAGE_SMALL_ORIGINAL_MAX) {
    targetWidth = naturalWidth * FIRST_DETAIL_IMAGE_WIDTH_SCALE_UNDER_300;
  } else if (naturalWidth < FIRST_DETAIL_IMAGE_MEDIUM_ORIGINAL_MAX) {
    targetWidth = naturalWidth * FIRST_DETAIL_IMAGE_WIDTH_SCALE_UNDER_500;
  } else {
    targetWidth = naturalWidth;
  }

  const width = Math.max(
    MIN_DETAIL_IMAGE_DISPLAY_WIDTH,
    Math.round(targetWidth),
  );

  return clampDetailImageDisplayWidth(width, maxDisplayWidth);
}

export function computeInitialDetailImageDisplaySize(
  naturalWidth: number,
  naturalHeight: number,
  existingDisplayWidths: number[],
  maxDisplayWidth?: number | null,
): { width: number; height: number } {
  const width = computeInitialDetailImageDisplayWidth(
    naturalWidth,
    existingDisplayWidths,
    maxDisplayWidth,
  );
  const height = Math.max(
    1,
    Math.round((width * naturalHeight) / naturalWidth),
  );

  return { width, height };
}

export function applyInitialImageDisplaySize(
  image: HTMLImageElement,
  editor?: HTMLElement | null,
) {
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;

  if (!naturalWidth || !naturalHeight) return false;

  const host =
    editor ?? image.closest<HTMLElement>(".task-details-editor");
  const existingDisplayWidths = host
    ? collectDetailImageDisplayWidths(host, image)
    : [];
  const maxDisplayWidth = resolveMaxDetailImageDisplayWidth(host);
  const { width, height } = computeInitialDetailImageDisplaySize(
    naturalWidth,
    naturalHeight,
    existingDisplayWidths,
    maxDisplayWidth,
  );

  applyImageSize(image, width, height);

  return true;
}

/** Re-apply width + aspect-ratio from inline styles (fixes legacy fixed-height markup). */
export function normalizeDetailImageDisplaySize(image: HTMLImageElement) {
  const w = Number.parseFloat(image.style.width);
  if (!Number.isFinite(w) || w <= 0) return false;

  let h = Number.parseFloat(image.style.height);
  if (
    (!Number.isFinite(h) || h <= 0) &&
    image.naturalWidth > 0 &&
    image.naturalHeight > 0
  ) {
    h = Math.round((w * image.naturalHeight) / image.naturalWidth);
  }
  if (!Number.isFinite(h) || h <= 0) return false;

  applyImageSize(image, w, h);
  return true;
}

export function waitForInitialImageDisplaySize(
  image: HTMLImageElement,
  editor?: HTMLElement | null,
): Promise<void> {
  return new Promise((resolve) => {
    const tryApply = () => {
      if (image.naturalWidth > 0 && image.naturalHeight > 0) {
        applyInitialImageDisplaySize(image, editor);
        resolve();
        return true;
      }
      return false;
    };

    const onReady = () => {
      if (tryApply()) {
        image.removeEventListener("load", onReady);
      }
    };

    if (tryApply()) {
      return;
    }

    image.addEventListener("load", onReady);
    image.addEventListener(
      "error",
      () => {
        image.removeEventListener("load", onReady);
        resolve();
      },
      { once: true },
    );
  });
}

export function ensureImageResizeHandles(wrapper: HTMLElement) {
  if (wrapper.querySelector(".detail-image-resize-handles")) return;

  const handles = document.createElement("div");
  handles.className = "detail-image-resize-handles";
  handles.contentEditable = "false";

  for (const direction of RESIZE_HANDLES) {
    const handle = document.createElement("span");
    handle.className = `detail-image-resize-handle detail-image-resize-handle-${direction}`;
    handle.dataset.resize = direction;
    handle.contentEditable = "false";
    handle.setAttribute("aria-hidden", "true");
    handles.appendChild(handle);
  }

  wrapper.appendChild(handles);
}

export function startImageResize(
  event: PointerEvent,
  handle: ImageResizeHandle,
  wrapper: HTMLElement,
  onComplete: () => void,
) {
  const rawImage = wrapper.querySelector("img.detail-image");
  if (!(rawImage instanceof HTMLImageElement)) return;

  const image: HTMLImageElement = rawImage;

  event.preventDefault();
  event.stopPropagation();

  const handleTarget = event.target;
  if (!(handleTarget instanceof HTMLElement)) return;

  const handleElement: HTMLElement = handleTarget;
  const lineElement = wrapper.closest(".detail-line");
  if (!(lineElement instanceof HTMLElement)) return;
  const line: HTMLElement = lineElement;

  const startX = event.clientX;
  const startY = event.clientY;
  const { width: startWidth, height: startHeight } = getImageDimensions(image);
  const aspectRatio = startWidth / startHeight;
  const freePositioned = isFreePositionedWrapper(wrapper);
  const startMarginLeft = freePositioned
    ? parseOffsetPx(wrapper, "left")
    : parseMarginLeft(wrapper);
  const startMarginTop = freePositioned
    ? parseOffsetPx(wrapper, "top")
    : parseMarginTop(wrapper);
  const startWrapperTop = wrapper.getBoundingClientRect().top;
  const minAllowedTop = getMinAllowedWrapperTop(line, wrapper);
  const resizeState: ResizeStartState = {
    startWidth,
    startHeight,
    startMarginLeft,
    startMarginTop,
    startWrapperTop,
    minAllowedTop,
    lineWidth: line.clientWidth,
  };

  applyImageSize(image, startWidth, startHeight);
  wrapper.dataset.resizing = "true";

  handleElement.setPointerCapture(event.pointerId);
  document.body.style.cursor = CURSOR_BY_HANDLE[handle];
  document.body.style.userSelect = "none";

  function onPointerMove(moveEvent: PointerEvent) {
    const deltaX = moveEvent.clientX - startX;
    const deltaY = moveEvent.clientY - startY;
    const layout = clampResizeLayout(
      handle,
      aspectRatio,
      deltaX,
      deltaY,
      resizeState,
    );

    applyImageSize(image, layout.width, layout.height);
    applyWrapperPosition(
      line,
      wrapper,
      layout.marginLeft,
      layout.marginTop,
      layout.width,
    );
    if (!freePositioned) {
      enforceLayoutBounds(line, wrapper, image, minAllowedTop, handle);
    }
    syncImageCanvasLineBounds(line);
    syncDetailImageControlLayout(wrapper);
  }

  function onPointerUp() {
    if (handleElement.hasPointerCapture(event.pointerId)) {
      handleElement.releasePointerCapture(event.pointerId);
    }
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerUp);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    delete wrapper.dataset.resizing;
    syncDetailImageControlLayout(wrapper);
    if (freePositioned) {
      const { width } = getImageDimensions(image);
      writeFreeImagePlacement(wrapper, {
        x: parseOffsetPx(wrapper, "left"),
        y: parseOffsetPx(wrapper, "top"),
        w: width,
      });
      syncImageCanvasLineBounds(line);
    }
    onComplete();
  }

  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerUp);
}

export function isImageResizeHandle(element: EventTarget | null) {
  return element instanceof HTMLElement && Boolean(element.dataset.resize);
}

export function getImageResizeHandle(
  element: EventTarget | null,
): ImageResizeHandle | null {
  if (!(element instanceof HTMLElement)) return null;

  const handle = element.closest<HTMLElement>("[data-resize]");
  const direction = handle?.dataset.resize;

  if (
    direction === "n" ||
    direction === "s" ||
    direction === "e" ||
    direction === "w" ||
    direction === "ne" ||
    direction === "nw" ||
    direction === "se" ||
    direction === "sw"
  ) {
    return direction;
  }

  return null;
}
