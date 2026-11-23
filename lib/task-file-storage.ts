import { mkdir, readFile, rm, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

export const MAX_TASK_PDF_BYTES = 25 * 1024 * 1024;

const UPLOAD_ROOT = path.join(process.cwd(), "uploads", "task-files");

const SAFE_TASK_ID = /^[a-z0-9]+$/i;
const SAFE_FILENAME = /^[a-z0-9-]+\.pdf$/i;

function assertSafeTaskId(taskId: string) {
  if (!SAFE_TASK_ID.test(taskId)) {
    throw new Error("Invalid task id");
  }
}

function assertSafeFilename(filename: string) {
  if (!SAFE_FILENAME.test(filename)) {
    throw new Error("Invalid filename");
  }
}

export function getTaskFilePublicUrl(taskId: string, filename: string) {
  assertSafeTaskId(taskId);
  assertSafeFilename(filename);
  return `/api/task-files/${taskId}/${filename}`;
}

export function getTaskFilePath(taskId: string, filename: string) {
  assertSafeTaskId(taskId);
  assertSafeFilename(filename);
  return path.join(UPLOAD_ROOT, taskId, filename);
}

async function ensureTaskFileDir(taskId: string) {
  assertSafeTaskId(taskId);
  await mkdir(path.join(UPLOAD_ROOT, taskId), { recursive: true });
}

export async function saveTaskPdf(taskId: string, buffer: Buffer, mimeType: string) {
  const normalizedMime = mimeType.toLowerCase();
  if (normalizedMime !== "application/pdf" && normalizedMime !== "") {
    throw new Error("File must be a PDF");
  }

  if (buffer.byteLength > MAX_TASK_PDF_BYTES) {
    throw new Error("PDF is too large");
  }

  if (buffer.byteLength < 5 || buffer.subarray(0, 5).toString() !== "%PDF-") {
    throw new Error("File must be a PDF");
  }

  await ensureTaskFileDir(taskId);

  const filename = `${randomUUID()}.pdf`;
  const filePath = getTaskFilePath(taskId, filename);

  await writeFile(filePath, buffer);

  return getTaskFilePublicUrl(taskId, filename);
}

export async function readTaskFile(taskId: string, filename: string) {
  const filePath = getTaskFilePath(taskId, filename);
  return readFile(filePath);
}

export async function deleteTaskFile(taskId: string, filename: string) {
  assertSafeTaskId(taskId);
  assertSafeFilename(filename);
  await rm(getTaskFilePath(taskId, filename), { force: true });
}

export function extractReferencedPdfFilenames(taskId: string, detailsHtml: string) {
  assertSafeTaskId(taskId);

  const filenames = new Set<string>();
  const pattern = new RegExp(
    `/api/task-files/${taskId}/([a-z0-9-]+\\.pdf)`,
    "gi",
  );

  for (const match of detailsHtml.matchAll(pattern)) {
    filenames.add(match[1]);
  }

  return filenames;
}