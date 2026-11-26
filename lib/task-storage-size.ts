import { readdir, rm, stat } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { formatStorageBytes, permanentDeleteFreesLabel } from "@/lib/format-storage-bytes";

export { formatStorageBytes, permanentDeleteFreesLabel };

const TASK_IMAGE_DIR = path.join(process.cwd(), "uploads", "tasks");
const TASK_FILE_DIR = path.join(process.cwd(), "uploads", "task-files");
const TASK_AUDIO_DIR = path.join(process.cwd(), "uploads", "task-audio");

const SAFE_TASK_ID = /^[a-z0-9]+$/i;

function assertSafeTaskId(taskId: string) {
  if (!SAFE_TASK_ID.test(taskId)) {
    throw new Error("Invalid task id");
  }
}

function utf8ByteLength(value: string) {
  return Buffer.byteLength(value, "utf8");
}

function jsonByteLength(value: unknown) {
  if (value === undefined || value === null) return 0;
  return utf8ByteLength(JSON.stringify(value));
}

async function directoryBytesOnDisk(rootDir: string, taskId: string) {
  assertSafeTaskId(taskId);
  const dirPath = path.join(rootDir, taskId);

  let entries: string[];
  try {
    entries = await readdir(dirPath);
  } catch {
    return 0;
  }

  let total = 0;
  await Promise.all(
    entries.map(async (entry) => {
      try {
        const fileStat = await stat(path.join(dirPath, entry));
        if (fileStat.isFile()) {
          total += fileStat.size;
        }
      } catch {
        // ignore missing files between readdir and stat
      }
    }),
  );

  return total;
}

export async function getTaskUploadBytesById(taskId: string) {
  const [images, files, audio] = await Promise.all([
    directoryBytesOnDisk(TASK_IMAGE_DIR, taskId),
    directoryBytesOnDisk(TASK_FILE_DIR, taskId),
    directoryBytesOnDisk(TASK_AUDIO_DIR, taskId),
  ]);

  return images + files + audio;
}

function taskRecordDatabaseBytes(task: {
  name: string;
  details: string;
  detailsText: string;
  detailsDoc: unknown;
}) {
  return (
    utf8ByteLength(task.name) +
    utf8ByteLength(task.details) +
    utf8ByteLength(task.detailsText) +
    jsonByteLength(task.detailsDoc)
  );
}

function taskVersionDatabaseBytes(version: {
  name: string;
  details: string;
  detailsDoc: unknown;
  contentHash: string;
  source: string;
}) {
  return (
    utf8ByteLength(version.name) +
    utf8ByteLength(version.details) +
    jsonByteLength(version.detailsDoc) +
    utf8ByteLength(version.contentHash) +
    utf8ByteLength(version.source)
  );
}

export async function getTaskStoredBytes(taskIds: string[]) {
  if (taskIds.length === 0) return 0;

  const uniqueIds = [...new Set(taskIds)];

  const [tasks, versions, uploadBytes] = await Promise.all([
    prisma.task.findMany({
      where: { id: { in: uniqueIds } },
      select: {
        id: true,
        name: true,
        details: true,
        detailsText: true,
        detailsDoc: true,
      },
    }),
    prisma.taskVersion.findMany({
      where: { taskId: { in: uniqueIds } },
      select: {
        taskId: true,
        name: true,
        details: true,
        detailsDoc: true,
        contentHash: true,
        source: true,
      },
    }),
    Promise.all(uniqueIds.map((id) => getTaskUploadBytesById(id))),
  ]);

  const taskDb = tasks.reduce(
    (sum, task) => sum + taskRecordDatabaseBytes(task),
    0,
  );
  const versionDb = versions.reduce(
    (sum, version) => sum + taskVersionDatabaseBytes(version),
    0,
  );
  const uploads = uploadBytes.reduce((sum, bytes) => sum + bytes, 0);

  return taskDb + versionDb + uploads;
}

export async function deleteAllTaskUploadArtifacts(taskId: string) {
  assertSafeTaskId(taskId);

  await Promise.all([
    rm(path.join(TASK_IMAGE_DIR, taskId), { recursive: true, force: true }),
    rm(path.join(TASK_FILE_DIR, taskId), { recursive: true, force: true }),
    rm(path.join(TASK_AUDIO_DIR, taskId), { recursive: true, force: true }),
  ]);
}