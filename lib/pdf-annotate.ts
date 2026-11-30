import { PDFDocument } from "pdf-lib";
import {
  ANNOTATION_FONT_FAMILY,
  ANNOTATION_FONT_WEIGHT,
  ANNOTATION_LINE_HEIGHT,
  annotationFontPx,
  annotationLines,
  type TextAnnotation,
} from "@/lib/image-annotate";

/** Default ink for PDF text annotations (image annotate keeps its own default). */
export const DEFAULT_PDF_ANNOTATION_COLOR = "#18181b";
import {
  loadPdfDocumentFromUrl,
  renderPdfPageToCanvas,
} from "@/lib/pdf-first-page-preview";

/** Text label on a PDF page. `x`/`y` are top-left in page space at pdf.js scale 1. */
export type PdfTextAnnotation = TextAnnotation & {
  /** 1-based page index. */
  pageNumber: number;
};

export type RenderedAnnotatedPdf = {
  blob: Blob;
  fileName: string;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function parseHexColor(color: string): { r: number; g: number; b: number } {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) {
    return { r: 239, g: 68, b: 68 };
  }
  const value = Number.parseInt(match[1], 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
}

function drawAnnotationsOnCanvas(
  context: CanvasRenderingContext2D,
  pageWidth: number,
  pageHeight: number,
  annotations: PdfTextAnnotation[],
) {
  context.textAlign = "left";
  context.textBaseline = "middle";

  for (const annotation of annotations) {
    if (!annotation.text.trim()) continue;

    const px = annotationFontPx(annotation.fontSize, pageWidth);
    context.font = `${ANNOTATION_FONT_WEIGHT} ${px}px ${ANNOTATION_FONT_FAMILY}`;
    context.fillStyle = annotation.color;

    annotationLines(annotation.text).forEach((line, index) => {
      const x = clamp(annotation.x, 0, Math.max(0, pageWidth - 1));
      const y = clamp(
        annotation.y + (index + 0.5) * ANNOTATION_LINE_HEIGHT * px,
        0,
        Math.max(0, pageHeight - 1),
      );
      context.fillText(line, x, y);
    });
  }
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob(resolve, "image/png");
    } catch {
      resolve(null);
    }
  });
  if (!blob) {
    throw new Error("Could not render annotated PDF page.");
  }
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Burns text annotations into a copy of the PDF.
 * Annotated pages are flattened to images so font size/color/position match the preview;
 * untouched pages stay as original vector content.
 */
export async function renderAnnotatedPdf(
  sourceUrl: string,
  annotations: PdfTextAnnotation[],
  options?: { fileName?: string },
): Promise<RenderedAnnotatedPdf> {
  const filled = annotations.filter((item) => item.text.trim() !== "");
  if (filled.length === 0) {
    throw new Error("Add at least one text label before applying.");
  }

  const sourceResponse = await fetch(sourceUrl);
  if (!sourceResponse.ok) {
    throw new Error("Could not load this PDF.");
  }
  const sourceBytes = new Uint8Array(await sourceResponse.arrayBuffer());

  const [sourceDoc, pdfJsDoc] = await Promise.all([
    PDFDocument.load(sourceBytes, { ignoreEncryption: true }),
    loadPdfDocumentFromUrl(sourceUrl),
  ]);

  if (!pdfJsDoc) {
    throw new Error("Could not open this PDF for annotation.");
  }

  const pageCount = sourceDoc.getPageCount();
  if (pageCount < 1 || pdfJsDoc.numPages < 1) {
    throw new Error("This PDF has no pages.");
  }

  const byPage = new Map<number, PdfTextAnnotation[]>();
  for (const annotation of filled) {
    if (annotation.pageNumber < 1 || annotation.pageNumber > pageCount) {
      continue;
    }
    const list = byPage.get(annotation.pageNumber) ?? [];
    list.push(annotation);
    byPage.set(annotation.pageNumber, list);
  }

  if (byPage.size === 0) {
    throw new Error("Text labels must be placed on a valid page.");
  }

  const output = await PDFDocument.create();
  const renderScale = 2;

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    const pageNumber = pageIndex + 1;
    const pageAnnotations = byPage.get(pageNumber);

    if (!pageAnnotations || pageAnnotations.length === 0) {
      const [copied] = await output.copyPages(sourceDoc, [pageIndex]);
      output.addPage(copied);
      continue;
    }

    const pdfJsPage = await pdfJsDoc.getPage(pageNumber);
    const baseViewport = pdfJsPage.getViewport({ scale: 1 });
    const canvas = document.createElement("canvas");

    await renderPdfPageToCanvas(pdfJsDoc, pageNumber, renderScale, canvas);

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Annotating PDFs is not supported in this browser.");
    }

    // Annotations are stored in scale-1 page space; canvas is renderScale larger.
    context.save();
    context.scale(renderScale, renderScale);
    drawAnnotationsOnCanvas(
      context,
      baseViewport.width,
      baseViewport.height,
      pageAnnotations,
    );
    context.restore();

    const pngBytes = await canvasToPngBytes(canvas);
    const image = await output.embedPng(pngBytes);
    const page = output.addPage([baseViewport.width, baseViewport.height]);
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: baseViewport.width,
      height: baseViewport.height,
    });
  }

  const saved = await output.save({ useObjectStreams: false });
  const baseName = (options?.fileName ?? "document.pdf").replace(/\.pdf$/i, "");
  return {
    blob: new Blob([Uint8Array.from(saved)], { type: "application/pdf" }),
    fileName: `${baseName || "document"}.pdf`,
  };
}
