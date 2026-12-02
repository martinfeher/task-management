import { isCroppableImageSrc } from "@/lib/image-crop";

/**
 * A text label placed on an image. Position is the top-left of the text block in
 * natural (source) image pixels. `fontSize` is expressed relative to
 * `ANNOTATION_REFERENCE_WIDTH`, so a given size looks the same on any image.
 */
export type TextAnnotation = {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
};

export type ShapeAnnotationKind = "rectangle" | "line" | "arrow";

/**
 * A drawn shape. Coordinates are in natural (source) image pixels.
 * `strokeWidth` is relative to `ANNOTATION_REFERENCE_WIDTH`, like font size.
 */
export type ShapeAnnotation = {
  id: string;
  kind: ShapeAnnotationKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  strokeWidth: number;
};

export type ImageAnnotation = TextAnnotation | ShapeAnnotation;

/** A size of N renders with a glyph height of N px on an image this wide. */
export const ANNOTATION_REFERENCE_WIDTH = 800;
export const ANNOTATION_LINE_HEIGHT = 1.2;
export const ANNOTATION_FONT_WEIGHT = 600;
export const ANNOTATION_FONT_FAMILY =
  'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const ANNOTATION_FONT_SIZES = [12, 16, 20, 24, 32, 40, 48, 64, 96] as const;
export const DEFAULT_ANNOTATION_FONT_SIZE = 24;

export const ANNOTATION_STROKE_WIDTHS = [2, 3, 4, 6, 8, 12] as const;
export const DEFAULT_ANNOTATION_STROKE_WIDTH = 4;

export const ANNOTATION_COLORS = [
  "#ef4444",
  "#f97316",
  "#facc15",
  "#22c55e",
  "#3b82f6",
  "#a855f7",
  "#ffffff",
  "#18181b",
] as const;
export const DEFAULT_ANNOTATION_COLOR = ANNOTATION_COLORS[0];

/** Animated GIFs / SVGs cannot be annotated without flattening them. */
export function isAnnotatableImageSrc(src: string) {
  return isCroppableImageSrc(src);
}

export function isShapeAnnotation(
  annotation: ImageAnnotation,
): annotation is ShapeAnnotation {
  return (
    "kind" in annotation &&
    (annotation.kind === "rectangle" ||
      annotation.kind === "line" ||
      annotation.kind === "arrow")
  );
}

export function isTextAnnotation(
  annotation: ImageAnnotation,
): annotation is TextAnnotation {
  return !isShapeAnnotation(annotation);
}

/** Converts a relative font size to pixels for an image `imageWidth` px wide. */
export function annotationFontPx(fontSize: number, imageWidth: number) {
  return (fontSize * imageWidth) / ANNOTATION_REFERENCE_WIDTH;
}

/** Converts a relative stroke width to pixels for an image `imageWidth` px wide. */
export function annotationStrokePx(strokeWidth: number, imageWidth: number) {
  return Math.max(1, (strokeWidth * imageWidth) / ANNOTATION_REFERENCE_WIDTH);
}

export function annotationLines(text: string) {
  return text.split("\n");
}

export function shapeBounds(shape: ShapeAnnotation) {
  return {
    left: Math.min(shape.x1, shape.x2),
    top: Math.min(shape.y1, shape.y2),
    right: Math.max(shape.x1, shape.x2),
    bottom: Math.max(shape.y1, shape.y2),
  };
}

export function shapeHasDrawableSize(shape: ShapeAnnotation, minSpan = 4) {
  if (shape.kind === "rectangle") {
    const bounds = shapeBounds(shape);
    return (
      bounds.right - bounds.left >= minSpan &&
      bounds.bottom - bounds.top >= minSpan
    );
  }

  const dx = shape.x2 - shape.x1;
  const dy = shape.y2 - shape.y1;
  return Math.hypot(dx, dy) >= minSpan;
}

export type RenderedAnnotation = {
  blob: Blob;
  width: number;
  height: number;
};

function drawArrowHead(
  context: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  strokePx: number,
) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLength = Math.max(strokePx * 3.2, 8);
  const headWidth = headLength * 0.55;

  context.beginPath();
  context.moveTo(x2, y2);
  context.lineTo(
    x2 - headLength * Math.cos(angle) + headWidth * Math.sin(angle),
    y2 - headLength * Math.sin(angle) - headWidth * Math.cos(angle),
  );
  context.lineTo(
    x2 - headLength * Math.cos(angle) - headWidth * Math.sin(angle),
    y2 - headLength * Math.sin(angle) + headWidth * Math.cos(angle),
  );
  context.closePath();
  context.fill();
}

function drawShapeAnnotation(
  context: CanvasRenderingContext2D,
  shape: ShapeAnnotation,
  imageWidth: number,
) {
  if (!shapeHasDrawableSize(shape)) return;

  const strokePx = annotationStrokePx(shape.strokeWidth, imageWidth);
  context.save();
  context.strokeStyle = shape.color;
  context.fillStyle = shape.color;
  context.lineWidth = strokePx;
  context.lineCap = "round";
  context.lineJoin = "round";

  if (shape.kind === "rectangle") {
    const bounds = shapeBounds(shape);
    context.strokeRect(
      bounds.left,
      bounds.top,
      bounds.right - bounds.left,
      bounds.bottom - bounds.top,
    );
  } else {
    context.beginPath();
    context.moveTo(shape.x1, shape.y1);
    context.lineTo(shape.x2, shape.y2);
    context.stroke();

    if (shape.kind === "arrow") {
      drawArrowHead(context, shape.x1, shape.y1, shape.x2, shape.y2, strokePx);
    }
  }

  context.restore();
}

function drawTextAnnotation(
  context: CanvasRenderingContext2D,
  annotation: TextAnnotation,
  imageWidth: number,
) {
  if (!annotation.text.trim()) return;

  const px = annotationFontPx(annotation.fontSize, imageWidth);
  context.font = `${ANNOTATION_FONT_WEIGHT} ${px}px ${ANNOTATION_FONT_FAMILY}`;
  context.fillStyle = annotation.color;

  annotationLines(annotation.text).forEach((line, index) => {
    context.fillText(
      line,
      annotation.x,
      annotation.y + (index + 0.5) * ANNOTATION_LINE_HEIGHT * px,
    );
  });
}

export async function renderAnnotatedImage(
  image: HTMLImageElement,
  annotations: ImageAnnotation[],
  mimeType: string,
): Promise<RenderedAnnotation> {
  const width = image.naturalWidth;
  const height = image.naturalHeight;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Annotating is not supported in this browser.");
  }

  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);

  context.textAlign = "left";
  // "middle" is the center of the em box, which is where the browser centers
  // text inside a line box — so the canvas output matches the on-screen text.
  context.textBaseline = "middle";

  for (const annotation of annotations) {
    if (isShapeAnnotation(annotation)) {
      drawShapeAnnotation(context, annotation, width);
    } else {
      drawTextAnnotation(context, annotation, width);
    }
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob(
        resolve,
        mimeType,
        mimeType === "image/jpeg" ? 0.92 : undefined,
      );
    } catch {
      resolve(null);
    }
  });

  if (!blob) {
    throw new Error("Could not annotate this image.");
  }

  return { blob, width, height };
}
