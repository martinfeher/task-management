export const PDF_PREVIEW_MAX_WIDTH = 900;
export const PDF_PREVIEW_MODAL_MIN_WIDTH = 700;
/** Max modal shell height as a fraction of the viewport (task detail PDF preview). */
export const PDF_PREVIEW_MODAL_MAX_VIEWPORT_HEIGHT = 0.92;
/** Minimum modal shell height in px (also used as SSR fallback). */
export const PDF_PREVIEW_MODAL_MIN_HEIGHT_PX = 600;
/** Preferred modal height as a fraction of the viewport when opening. */
export const PDF_PREVIEW_MODAL_TARGET_VIEWPORT_HEIGHT = 0.75;

export function getPdfPreviewModalMinShellHeight(): number {
  if (typeof window === "undefined") {
    return PDF_PREVIEW_MODAL_MIN_HEIGHT_PX;
  }

  const maxShellHeight =
    window.innerHeight * PDF_PREVIEW_MODAL_MAX_VIEWPORT_HEIGHT;
  const preferredHeight = Math.max(
    PDF_PREVIEW_MODAL_MIN_HEIGHT_PX,
    window.innerHeight * PDF_PREVIEW_MODAL_TARGET_VIEWPORT_HEIGHT,
  );
  return Math.min(maxShellHeight, preferredHeight);
}
/** Fixed height for the first-page JPEG shown on PDF attachment cards in task details. */
export const DETAIL_PDF_PREVIEW_HEIGHT_PX = 300;

/** Chrome's embedded PDF viewer thumbnail sidebar. */
const PDF_VIEWER_SIDEBAR_WIDTH = 188;
/** Chrome PDF viewer top toolbar inside the iframe. */
const PDF_VIEWER_TOOLBAR_HEIGHT = 56;
/** Modal chrome: filename header plus shell padding. */
const PDF_MODAL_HEADER_HEIGHT = 46;

export type PdfPageDimensions = {
  width: number;
  height: number;
};

export type PdfPreviewModalSize = {
  width: number;
  height: number;
};

export function getDefaultPdfPreviewModalSize(): PdfPreviewModalSize {
  if (typeof window === "undefined") {
    return {
      width: Math.max(PDF_PREVIEW_MODAL_MIN_WIDTH, PDF_PREVIEW_MAX_WIDTH),
      height: PDF_PREVIEW_MODAL_MIN_HEIGHT_PX,
    };
  }

  const maxWidth = Math.min(window.innerWidth * 0.94, PDF_PREVIEW_MAX_WIDTH);
  const minWidth = Math.min(window.innerWidth * 0.94, PDF_PREVIEW_MODAL_MIN_WIDTH);

  return {
    width: Math.max(minWidth, maxWidth),
    height: getPdfPreviewModalMinShellHeight(),
  };
}

export function computePdfPreviewModalSize(
  page: PdfPageDimensions,
): PdfPreviewModalSize {
  if (typeof window === "undefined") {
    return getDefaultPdfPreviewModalSize();
  }

  const maxShellWidth = Math.min(window.innerWidth * 0.94, 1024);
  const maxShellHeight =
    window.innerHeight * PDF_PREVIEW_MODAL_MAX_VIEWPORT_HEIGHT;
  const minShellWidth = Math.min(
    window.innerWidth * 0.94,
    PDF_PREVIEW_MODAL_MIN_WIDTH,
  );
  const minShellHeight = getPdfPreviewModalMinShellHeight();

  const maxPageWidth = Math.max(
    240,
    maxShellWidth - PDF_VIEWER_SIDEBAR_WIDTH - 12,
  );
  const maxPageHeight = Math.max(
    320,
    maxShellHeight -
      PDF_VIEWER_TOOLBAR_HEIGHT -
      PDF_MODAL_HEADER_HEIGHT -
      10,
  );

  const scale = Math.min(
    maxPageWidth / Math.max(page.width, 1),
    maxPageHeight / Math.max(page.height, 1),
    1.35,
  );

  const shellWidth = Math.round(
    page.width * scale + PDF_VIEWER_SIDEBAR_WIDTH + 16,
  );
  const shellHeight = Math.round(
    page.height * scale +
      PDF_VIEWER_TOOLBAR_HEIGHT +
      PDF_MODAL_HEADER_HEIGHT +
      12,
  );

  return {
    width: Math.min(maxShellWidth, Math.max(minShellWidth, shellWidth)),
    height: Math.min(maxShellHeight, Math.max(minShellHeight, shellHeight)),
  };
}

export async function readPdfFirstPageDimensions(
  data: ArrayBuffer,
): Promise<PdfPageDimensions | null> {
  if (typeof window === "undefined") return null;

  try {
    await ensurePdfJsWorker();
    const pdfjs = await import("pdfjs-dist");
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
    const firstPage = await pdf.getPage(1);
    const viewport = firstPage.getViewport({ scale: 1 });
    return {
      width: Math.max(1, viewport.width),
      height: Math.max(1, viewport.height),
    };
  } catch {
    return null;
  }
}

let workerSrcPromise: Promise<void> | null = null;

export async function ensurePdfJsWorker() {
  if (typeof window === "undefined") return;

  if (!workerSrcPromise) {
    workerSrcPromise = (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
    })();
  }

  await workerSrcPromise;
}

export type PdfJsDocument = import("pdfjs-dist").PDFDocumentProxy;

export async function loadPdfDocumentFromUrl(
  url: string,
): Promise<PdfJsDocument | null> {
  if (typeof window === "undefined") return null;

  try {
    await ensurePdfJsWorker();
    const response = await fetch(url, { credentials: "include" });
    if (!response.ok) return null;

    const pdfjs = await import("pdfjs-dist");
    return await pdfjs
      .getDocument({ data: new Uint8Array(await response.arrayBuffer()) })
      .promise;
  } catch {
    return null;
  }
}

export async function renderPdfPageToCanvas(
  pdf: PdfJsDocument,
  pageNumber: number,
  scale: number,
  canvas: HTMLCanvasElement,
  options?: {
    cancelPrevious?: () => void;
    onTask?: (cancel: () => void) => void;
  },
) {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const width = Math.max(1, Math.floor(viewport.width));
  const height = Math.max(1, Math.floor(viewport.height));

  options?.cancelPrevious?.();

  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) return null;

  const task = page.render({ canvasContext: context, viewport });
  options?.onTask?.(() => {
    task.cancel();
  });

  try {
    await task.promise;
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "RenderingCancelledException"
    ) {
      return null;
    }
    throw error;
  }

  return { width, height };
}

export async function renderPdfPageThumbnailDataUrl(
  pdf: PdfJsDocument,
  pageNumber: number,
  maxWidth = 128,
) {
  if (typeof document === "undefined") return null;

  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(1.5, maxWidth / Math.max(base.width, 1));
  const canvas = document.createElement("canvas");

  const rendered = await renderPdfPageToCanvas(pdf, pageNumber, scale, canvas);
  if (!rendered) return null;

  return canvas.toDataURL("image/jpeg", 0.82);
}

/** Renders the first page of a PDF to a JPEG file for task-detail preview. */
export async function renderPdfFirstPagePreviewFile(pdfFile: File) {
  if (typeof window === "undefined") return null;

  try {
    await ensurePdfJsWorker();
    const pdfjs = await import("pdfjs-dist");
    const data = new Uint8Array(await pdfFile.arrayBuffer());
    const pdf = await pdfjs.getDocument({ data }).promise;
    const page = await pdf.getPage(1);

    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(
      2,
      PDF_PREVIEW_MAX_WIDTH / Math.max(baseViewport.width, 1),
    );
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const context = canvas.getContext("2d");
    if (!context) return null;

    await page.render({ canvasContext: context, viewport }).promise;

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.88);
    });
    if (!blob) return null;

    const stem =
      pdfFile.name.replace(/\.pdf$/i, "").trim() || "document";
    return new File([blob], `${stem}-preview.jpg`, { type: "image/jpeg" });
  } catch {
    return null;
  }
}