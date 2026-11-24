const PDF_PREVIEW_MAX_WIDTH = 900;

let workerSrcPromise: Promise<void> | null = null;

async function ensurePdfJsWorker() {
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