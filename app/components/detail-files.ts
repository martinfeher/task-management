import { renderPdfFirstPagePreviewFile } from "@/lib/pdf-first-page-preview";
import {
  getImageFilesFromDataTransfer,
  isImageFile,
  uploadImageFile,
} from "./detail-images";

export type UploadedPdfAttachment = {
  url: string;
  displayName: string;
  previewUrl?: string;
};

export const MAX_PDF_BYTES = 25 * 1024 * 1024;

export type EditorDropFileKind = "image" | "pdf" | "mixed";

export function isPdfFile(file: File) {
  if (file.type === "application/pdf") return true;
  return /\.pdf$/i.test(file.name);
}

export function isAllowedEditorUploadFile(file: File) {
  return isImageFile(file) || isPdfFile(file);
}

function pdfFileIdentity(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}:${file.type}`;
}

export function getPdfFilesFromDataTransfer(dataTransfer: DataTransfer) {
  const filesByIdentity = new Map<string, File>();

  const addFile = (file: File | null) => {
    if (!file || !isPdfFile(file) || file.size > MAX_PDF_BYTES) return;
    filesByIdentity.set(pdfFileIdentity(file), file);
  };

  for (const file of Array.from(dataTransfer.files ?? [])) {
    addFile(file);
  }

  for (const item of Array.from(dataTransfer.items ?? [])) {
    if (item.kind !== "file") continue;
    if (item.type && item.type !== "application/pdf") continue;
    addFile(item.getAsFile());
  }

  return Array.from(filesByIdentity.values()).filter((file) => isPdfFile(file));
}

export function getEditorDropFileKind(
  dataTransfer: DataTransfer,
): EditorDropFileKind | null {
  const images = getImageFilesFromDataTransfer(dataTransfer);
  const pdfs = getPdfFilesFromDataTransfer(dataTransfer);

  if (images.length === 0 && pdfs.length === 0) return null;
  if (images.length > 0 && pdfs.length > 0) return "mixed";
  if (pdfs.length > 0) return "pdf";
  return "image";
}

export function hasAllowedEditorDropFiles(dataTransfer: DataTransfer) {
  return getEditorDropFileKind(dataTransfer) !== null;
}

export function editorDropOverlayMessage(
  kind: EditorDropFileKind,
  isNote: boolean,
) {
  const item = isNote ? "note" : "task";

  switch (kind) {
    case "pdf":
      return `Drop to upload and save this PDF in the ${item}.`;
    case "image":
      return `Drop to upload and save this image in the ${item}.`;
    case "mixed":
      return `Drop to upload and save these files in the ${item}.`;
  }
}

export async function uploadPdfFile(taskId: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`/api/tasks/${taskId}/files`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(errorBody?.error ?? "PDF upload failed");
  }

  const data = (await response.json()) as { url: string };
  const displayName = file.name?.trim() || "document.pdf";

  let previewUrl: string | undefined;
  const previewFile = await renderPdfFirstPagePreviewFile(file);
  if (previewFile) {
    try {
      previewUrl = await uploadImageFile(taskId, previewFile);
    } catch {
      previewUrl = undefined;
    }
  }

  return {
    url: data.url,
    displayName,
    previewUrl,
  };
}

export async function uploadPdfFiles(taskId: string, files: File[]) {
  const uploads: UploadedPdfAttachment[] = [];

  for (const file of files) {
    uploads.push(await uploadPdfFile(taskId, file));
  }

  return uploads;
}

export function extractTaskFileFilename(taskId: string, href: string) {
  const pattern = new RegExp(
    `/api/task-files/${taskId}/([a-z0-9-]+\\.pdf)`,
    "i",
  );
  return href.match(pattern)?.[1] ?? null;
}

export async function deleteUploadedTaskFile(taskId: string, filename: string) {
  const response = await fetch(`/api/tasks/${taskId}/files/${filename}`, {
    method: "DELETE",
  });

  if (!response.ok && response.status !== 404) {
    const errorBody = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(errorBody?.error ?? "Failed to delete file");
  }
}