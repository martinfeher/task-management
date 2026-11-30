import { createWorker, type Worker } from "tesseract.js";
import {
  type CropRect,
  type CropBounds,
} from "@/lib/image-crop";

const OCR_MIN_LONG_EDGE_PX = 1200;
const OCR_MAX_SCALE = 3;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

let sharedWorker: Worker | null = null;
let sharedWorkerLanguages: string | null = null;
let sharedWorkerPromise: Promise<Worker> | null = null;

function normalizeOcrText(text: string) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Crops `image` to `crop` and upscales small regions so OCR has enough pixels.
 * Returns a PNG blob suitable for Tesseract.
 */
export async function renderCroppedImageForOcr(
  image: HTMLImageElement,
  crop: CropRect,
): Promise<Blob> {
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;

  const sx = clamp(Math.round(crop.x), 0, Math.max(0, naturalWidth - 1));
  const sy = clamp(Math.round(crop.y), 0, Math.max(0, naturalHeight - 1));
  const width = clamp(Math.round(crop.w), 1, naturalWidth - sx);
  const height = clamp(Math.round(crop.h), 1, naturalHeight - sy);

  const longEdge = Math.max(width, height);
  const scale = clamp(
    Math.ceil(OCR_MIN_LONG_EDGE_PX / Math.max(1, longEdge)),
    1,
    OCR_MAX_SCALE,
  );

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Text extraction is not supported in this browser.");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    sx,
    sy,
    width,
    height,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob(resolve, "image/png");
    } catch {
      resolve(null);
    }
  });

  if (!blob) {
    throw new Error("Could not prepare this image region for text extraction.");
  }

  return blob;
}

async function getOcrWorker(languages = "eng"): Promise<Worker> {
  if (sharedWorker && sharedWorkerLanguages === languages) {
    return sharedWorker;
  }

  if (sharedWorkerPromise && sharedWorkerLanguages === languages) {
    return sharedWorkerPromise;
  }

  if (sharedWorker) {
    await sharedWorker.terminate();
    sharedWorker = null;
    sharedWorkerLanguages = null;
  }

  sharedWorkerLanguages = languages;
  sharedWorkerPromise = (async () => {
    const worker = await createWorker(languages);
    sharedWorker = worker;
    return worker;
  })();

  try {
    return await sharedWorkerPromise;
  } finally {
    sharedWorkerPromise = null;
  }
}

export async function recognizeTextFromImageBlob(
  blob: Blob,
  options?: { languages?: string },
): Promise<string> {
  const languages = options?.languages ?? "eng";
  const worker = await getOcrWorker(languages);
  const result = await worker.recognize(blob);
  return normalizeOcrText(result.data.text ?? "");
}

export async function extractTextFromImageRegion(
  image: HTMLImageElement,
  crop: CropRect,
  options?: { languages?: string },
): Promise<string> {
  const blob = await renderCroppedImageForOcr(image, crop);
  const text = await recognizeTextFromImageBlob(blob, options);
  if (!text) {
    throw new Error("No text found in the selected area.");
  }
  return text;
}

export function isOcrExtractableImageSrc(src: string) {
  const lower = src.toLowerCase();
  return !(
    lower.startsWith("data:image/gif") ||
    lower.startsWith("data:image/svg") ||
    /\.(?:gif|svg)(?:[?#]|$)/.test(lower)
  );
}

export type { CropRect, CropBounds };
