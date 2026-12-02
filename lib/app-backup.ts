import { ZipArchive, type Archiver } from "archiver";
import { randomUUID } from "crypto";
import { createWriteStream, existsSync } from "fs";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "fs/promises";
import path from "path";
import { PassThrough, Readable } from "stream";
import { finished } from "stream/promises";
import { strFromU8, unzipSync } from "fflate";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { repairBrokenTaskImageReferences } from "@/lib/task-image-storage";
import { ACTIVE_TEMPLATE_STYLE_KEY } from "@/lib/template-style-types";

function createZipArchive(options?: { zlib?: { level?: number } }): Archiver {
  return new ZipArchive(options);
}

export const APP_BACKUP_FORMAT_VERSION = 2;
export const APP_BACKUP_MANIFEST_NAME = "manifest.json";
export const APP_BACKUP_DATABASE_NAME = "database.json";
export const APP_BACKUP_UPLOADS_PREFIX = "uploads/";

const UPLOAD_BUCKETS = new Set(["tasks", "task-audio", "task-files"]);

/** Guard against decompression bombs in uploaded backup zips. */
const MAX_BACKUP_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024; // 1 GB

const UPLOAD_TASKS_DIR = path.join(process.cwd(), "uploads", "tasks");
const UPLOAD_AUDIO_DIR = path.join(process.cwd(), "uploads", "task-audio");
const UPLOAD_FILES_DIR = path.join(process.cwd(), "uploads", "task-files");

export type AppBackupManifest = {
  formatVersion: number;
  exportedAt: string;
  app: "todolistWeb";
  /** The account this backup belongs to; restore only ever targets this same user. */
  ownerUserId: string;
};

export type AppBackupDatabase = {
  listFolders: Awaited<ReturnType<typeof prisma.listFolder.findMany>>;
  todoLists: Awaited<ReturnType<typeof prisma.todoList.findMany>>;
  kanbanColumns: Awaited<ReturnType<typeof prisma.kanbanColumn.findMany>>;
  tasks: Awaited<ReturnType<typeof prisma.task.findMany>>;
  taskVersions: Awaited<ReturnType<typeof prisma.taskVersion.findMany>>;
  tags: Awaited<ReturnType<typeof prisma.tag.findMany>>;
  taskTags: Awaited<ReturnType<typeof prisma.taskTag.findMany>>;
  appSettings: Awaited<ReturnType<typeof prisma.appSetting.findMany>>;
  sidebarTemplateSettings: Awaited<
    ReturnType<typeof prisma.sidebarTemplateSetting.findMany>
  >;
  taskListTemplateSettings: Awaited<
    ReturnType<typeof prisma.taskListTemplateSetting.findMany>
  >;
  calendarTaskTemplateSettings: Awaited<
    ReturnType<typeof prisma.calendarTaskTemplateSetting.findMany>
  >;
  tooltipTemplateSettings: Awaited<
    ReturnType<typeof prisma.tooltipTemplateSetting.findMany>
  >;
  templateStyles: Awaited<ReturnType<typeof prisma.templateStyle.findMany>>;
};

/** Loads only the data owned by `userId` — backups never span users. */
export async function loadAppBackupDatabase(
  userId: string,
): Promise<AppBackupDatabase> {
  const [
    listFolders,
    todoLists,
    kanbanColumns,
    tasks,
    taskVersions,
    tags,
    taskTags,
    appSettings,
    sidebarTemplateSettings,
    taskListTemplateSettings,
    calendarTaskTemplateSettings,
    tooltipTemplateSettings,
    templateStyles,
  ] = await Promise.all([
    prisma.listFolder.findMany({ where: { userId } }),
    prisma.todoList.findMany({ where: { userId } }),
    prisma.kanbanColumn.findMany({ where: { list: { userId } } }),
    prisma.task.findMany({ where: { userId } }),
    prisma.taskVersion.findMany({ where: { task: { userId } } }),
    prisma.tag.findMany({ where: { userId } }),
    prisma.taskTag.findMany({ where: { task: { userId } } }),
    prisma.appSetting.findMany({ where: { userId } }),
    prisma.sidebarTemplateSetting.findMany({ where: { userId } }),
    prisma.taskListTemplateSetting.findMany({ where: { userId } }),
    prisma.calendarTaskTemplateSetting.findMany({ where: { userId } }),
    prisma.tooltipTemplateSetting.findMany({ where: { userId } }),
    prisma.templateStyle.findMany({ where: { userId } }),
  ]);

  return {
    listFolders,
    todoLists,
    kanbanColumns,
    tasks,
    taskVersions,
    tags,
    taskTags,
    appSettings,
    sidebarTemplateSettings,
    taskListTemplateSettings,
    calendarTaskTemplateSettings,
    tooltipTemplateSettings,
    templateStyles,
  };
}

async function collectUploadFiles(
  baseDir: string,
  zipPrefix: string,
  allowedDirNames?: Set<string>,
) {
  const entries: { archivePath: string; absolutePath: string }[] = [];

  if (!existsSync(baseDir)) return entries;

  const topLevelNames = await readdir(baseDir);
  for (const name of topLevelNames) {
    if (allowedDirNames && !allowedDirNames.has(name)) continue;

    const absoluteTop = path.join(baseDir, name);
    const info = await stat(absoluteTop);
    if (!info.isDirectory()) continue;

    async function walk(relativeDir: string) {
      const absoluteDir = path.join(baseDir, relativeDir);
      const names = await readdir(absoluteDir);
      for (const entryName of names) {
        const rel = path.join(relativeDir, entryName);
        const absolutePath = path.join(baseDir, rel);
        const entryInfo = await stat(absolutePath);
        if (entryInfo.isDirectory()) {
          await walk(rel);
          continue;
        }
        entries.push({
          archivePath: `${zipPrefix}${rel.split(path.sep).join("/")}`,
          absolutePath,
        });
      }
    }

    await walk(name);
  }

  return entries;
}

async function populateBackupArchive(archive: Archiver, userId: string) {
  const manifest: AppBackupManifest = {
    formatVersion: APP_BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    app: "todolistWeb",
    ownerUserId: userId,
  };
  const database = await loadAppBackupDatabase(userId);
  const ownedTaskIds = new Set(database.tasks.map((task) => task.id));

  archive.append(JSON.stringify(manifest, null, 2), {
    name: APP_BACKUP_MANIFEST_NAME,
  });
  archive.append(JSON.stringify(database, null, 2), {
    name: APP_BACKUP_DATABASE_NAME,
  });

  const uploadEntries = [
    ...(await collectUploadFiles(
      UPLOAD_TASKS_DIR,
      `${APP_BACKUP_UPLOADS_PREFIX}tasks/`,
      ownedTaskIds,
    )),
    ...(await collectUploadFiles(
      UPLOAD_AUDIO_DIR,
      `${APP_BACKUP_UPLOADS_PREFIX}task-audio/`,
      ownedTaskIds,
    )),
    ...(await collectUploadFiles(
      UPLOAD_FILES_DIR,
      `${APP_BACKUP_UPLOADS_PREFIX}task-files/`,
      ownedTaskIds,
    )),
  ];

  for (const entry of uploadEntries) {
    archive.file(entry.absolutePath, { name: entry.archivePath });
  }
}

export function createBackupZipStream(userId: string) {
  const archive = createZipArchive({ zlib: { level: 6 } });
  const output = new PassThrough();
  archive.pipe(output);

  void (async () => {
    try {
      await populateBackupArchive(archive, userId);
      await archive.finalize();
    } catch (error) {
      archive.destroy(error instanceof Error ? error : new Error(String(error)));
    }
  })();

  return Readable.toWeb(output) as ReadableStream<Uint8Array>;
}

/** Fully buffered zip for HTTP download (errors surface before the response is sent). */
export async function createBackupZipBuffer(userId: string): Promise<Buffer> {
  const archive = createZipArchive({ zlib: { level: 6 } });
  const chunks: Buffer[] = [];

  await new Promise<void>((resolve, reject) => {
    archive.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });
    archive.on("end", () => resolve());
    archive.on("error", reject);

    void (async () => {
      try {
        await populateBackupArchive(archive, userId);
        await archive.finalize();
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    })();
  });

  return Buffer.concat(chunks);
}

export function getBackupDownloadFilename(exportedAt = new Date()) {
  const stamp = exportedAt.toISOString().slice(0, 10);
  return `todolist-backup-${stamp}.zip`;
}

const BACKUP_DATE_FIELD_NAMES = new Set([
  "createdAt",
  "updatedAt",
  "dueDate",
  "recurrenceAnchor",
  "deletedAt",
]);

function isIsoDateTimeString(value: string) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value);
}

function parseBackupDatabaseJson(text: string): AppBackupDatabase {
  const raw = JSON.parse(text, (key, value) => {
    if (
      typeof value === "string" &&
      BACKUP_DATE_FIELD_NAMES.has(key) &&
      isIsoDateTimeString(value)
    ) {
      return new Date(value);
    }
    return value;
  });

  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid backup: database.json is missing or malformed");
  }

  const record = raw as Record<string, unknown>;
  const requiredKeys: (keyof AppBackupDatabase)[] = [
    "listFolders",
    "todoLists",
    "kanbanColumns",
    "tasks",
    "taskVersions",
    "tags",
    "taskTags",
    "appSettings",
    "sidebarTemplateSettings",
    "taskListTemplateSettings",
    "calendarTaskTemplateSettings",
    "tooltipTemplateSettings",
    "templateStyles",
  ];

  for (const key of requiredKeys) {
    if (!Array.isArray(record[key])) {
      throw new Error(`Invalid backup: database.json missing array "${key}"`);
    }
  }

  return raw as AppBackupDatabase;
}

function newBackupEntityId() {
  return randomUUID().replace(/-/g, "");
}

function buildIdMap(ids: Iterable<string>) {
  const map = new Map<string, string>();
  for (const id of ids) {
    if (!id || map.has(id)) continue;
    map.set(id, newBackupEntityId());
  }
  return map;
}

function mappedId(map: Map<string, string>, id: string) {
  const next = map.get(id);
  if (!next) {
    throw new Error(`Backup restore missing id mapping for "${id}"`);
  }
  return next;
}

function rewriteTaskMediaUrls(
  value: string,
  taskIdMap: Map<string, string>,
): string {
  if (!value.includes("/api/task-")) return value;
  return value.replace(
    /\/api\/task-(images|audio|files)\/([^/]+)\//g,
    (match, kind: string, oldId: string) => {
      const nextId = taskIdMap.get(oldId);
      return nextId ? `/api/task-${kind}/${nextId}/` : match;
    },
  );
}

function rewriteJsonTaskMediaUrls(
  value: Prisma.JsonValue | null | undefined,
  taskIdMap: Map<string, string>,
): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;
  const raw = JSON.stringify(value);
  const next = rewriteTaskMediaUrls(raw, taskIdMap);
  if (next === raw) return value as Prisma.InputJsonValue;
  return JSON.parse(next) as Prisma.InputJsonValue;
}

/**
 * Makes the backup insertable for `userId`:
 * - synthesizes any lists referenced by tasks but missing from `todoLists`
 *   (avoids Task_listId_fkey on corrupt / partial backups)
 * - drops broken folder / kanban / parent / tag FKs
 * - allocates fresh primary keys so restore never collides with another
 *   account's rows that still share the backup's original ids
 */
function prepareBackupPayloadForRestore(
  payload: AppBackupDatabase,
  userId: string,
) {
  const folderIds = new Set(
    payload.listFolders.map((folder) => folder.id).filter(Boolean),
  );

  const todoLists = payload.todoLists.map((list) => ({
    ...list,
    folderId:
      list.folderId && folderIds.has(list.folderId) ? list.folderId : null,
    userId,
  }));

  const listIds = new Set(todoLists.map((list) => list.id).filter(Boolean));
  const missingListIds = new Set<string>();
  for (const task of payload.tasks) {
    if (task.listId && !listIds.has(task.listId)) {
      missingListIds.add(task.listId);
    }
  }

  let recoveredListPosition =
    todoLists.reduce((max, list) => Math.max(max, list.position ?? 0), 0) + 1;
  for (const listId of missingListIds) {
    todoLists.push({
      id: listId,
      name: "Recovered list",
      color: null,
      position: recoveredListPosition,
      folderId: null,
      viewMode: "stack",
      defaultCreateAsNote: false,
      userId,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    listIds.add(listId);
    recoveredListPosition += 1;
  }

  const kanbanColumns = payload.kanbanColumns.filter((column) =>
    listIds.has(column.listId),
  );
  const kanbanColumnIds = new Set(
    kanbanColumns.map((column) => column.id).filter(Boolean),
  );

  const taskIds = new Set(payload.tasks.map((task) => task.id).filter(Boolean));
  const tasks = payload.tasks.map((task) => ({
    ...task,
    listId: task.listId,
    parentId:
      task.parentId && taskIds.has(task.parentId) ? task.parentId : null,
    kanbanColumnId:
      task.kanbanColumnId && kanbanColumnIds.has(task.kanbanColumnId)
        ? task.kanbanColumnId
        : null,
    userId,
  }));

  const tags = payload.tags.map((tag) => ({ ...tag, userId }));
  const tagIds = new Set(tags.map((tag) => tag.id).filter(Boolean));

  const taskTags = payload.taskTags.filter(
    (row) => taskIds.has(row.taskId) && tagIds.has(row.tagId),
  );
  const taskVersions = payload.taskVersions.filter((version) =>
    taskIds.has(version.taskId),
  );

  const listFolders = payload.listFolders.map((folder) => ({
    ...folder,
    userId,
  }));

  const folderIdMap = buildIdMap(listFolders.map((folder) => folder.id));
  const listIdMap = buildIdMap(todoLists.map((list) => list.id));
  const kanbanColumnIdMap = buildIdMap(
    kanbanColumns.map((column) => column.id),
  );
  const tagIdMap = buildIdMap(tags.map((tag) => tag.id));
  const taskIdMap = buildIdMap(tasks.map((task) => task.id));
  const taskVersionIdMap = buildIdMap(
    taskVersions.map((version) => version.id),
  );
  const appSettingIdMap = buildIdMap(
    payload.appSettings.map((setting) => setting.id),
  );
  const sidebarSettingIdMap = buildIdMap(
    payload.sidebarTemplateSettings.map((setting) => setting.id),
  );
  const taskListSettingIdMap = buildIdMap(
    payload.taskListTemplateSettings.map((setting) => setting.id),
  );
  const calendarSettingIdMap = buildIdMap(
    payload.calendarTaskTemplateSettings.map((setting) => setting.id),
  );
  const tooltipSettingIdMap = buildIdMap(
    payload.tooltipTemplateSettings.map((setting) => setting.id),
  );
  const templateStyleIdMap = buildIdMap(
    payload.templateStyles.map((style) => style.id),
  );

  const remappedFolders = listFolders.map((folder) => ({
    ...folder,
    id: mappedId(folderIdMap, folder.id),
    userId,
  }));

  const remappedLists = todoLists.map((list) => ({
    ...list,
    id: mappedId(listIdMap, list.id),
    folderId: list.folderId ? folderIdMap.get(list.folderId) ?? null : null,
    userId,
  }));

  const remappedKanbanColumns = kanbanColumns.map((column) => ({
    ...column,
    id: mappedId(kanbanColumnIdMap, column.id),
    listId: mappedId(listIdMap, column.listId),
  }));

  const remappedTags = tags.map((tag) => ({
    ...tag,
    id: mappedId(tagIdMap, tag.id),
    userId,
  }));

  const remappedTasks = tasks.map((task) => ({
    ...task,
    id: mappedId(taskIdMap, task.id),
    listId: mappedId(listIdMap, task.listId),
    parentId: task.parentId ? taskIdMap.get(task.parentId) ?? null : null,
    kanbanColumnId: task.kanbanColumnId
      ? kanbanColumnIdMap.get(task.kanbanColumnId) ?? null
      : null,
    details: rewriteTaskMediaUrls(task.details ?? "", taskIdMap),
    detailsText: rewriteTaskMediaUrls(task.detailsText ?? "", taskIdMap),
    detailsDoc: rewriteJsonTaskMediaUrls(
      task.detailsDoc as Prisma.JsonValue | null | undefined,
      taskIdMap,
    ),
    fieldUpdatedAt: (task.fieldUpdatedAt ?? undefined) as
      | Prisma.InputJsonValue
      | undefined,
    userId,
  }));

  const remappedTaskTags = taskTags.map((row) => ({
    ...row,
    taskId: mappedId(taskIdMap, row.taskId),
    tagId: mappedId(tagIdMap, row.tagId),
  }));

  const remappedTaskVersions = taskVersions.map((version) => ({
    ...version,
    id: mappedId(taskVersionIdMap, version.id),
    taskId: mappedId(taskIdMap, version.taskId),
    details: rewriteTaskMediaUrls(version.details ?? "", taskIdMap),
    detailsDoc: rewriteJsonTaskMediaUrls(
      version.detailsDoc as Prisma.JsonValue | null | undefined,
      taskIdMap,
    ),
  }));

  const remappedAppSettings = payload.appSettings.map((setting) => {
    let value = setting.value;
    if (
      setting.key === ACTIVE_TEMPLATE_STYLE_KEY &&
      value &&
      templateStyleIdMap.has(value)
    ) {
      value = mappedId(templateStyleIdMap, value);
    }
    return {
      ...setting,
      id: mappedId(appSettingIdMap, setting.id),
      value,
      userId,
    };
  });

  const remappedSidebarSettings = payload.sidebarTemplateSettings.map(
    (setting) => ({
      ...setting,
      id: mappedId(sidebarSettingIdMap, setting.id),
      userId,
    }),
  );
  const remappedTaskListSettings = payload.taskListTemplateSettings.map(
    (setting) => ({
      ...setting,
      id: mappedId(taskListSettingIdMap, setting.id),
      userId,
    }),
  );
  const remappedCalendarSettings = payload.calendarTaskTemplateSettings.map(
    (setting) => ({
      ...setting,
      id: mappedId(calendarSettingIdMap, setting.id),
      userId,
    }),
  );
  const remappedTooltipSettings = payload.tooltipTemplateSettings.map(
    (setting) => ({
      ...setting,
      id: mappedId(tooltipSettingIdMap, setting.id),
      userId,
    }),
  );
  const remappedTemplateStyles = payload.templateStyles.map((style) => ({
    ...style,
    id: mappedId(templateStyleIdMap, style.id),
    settingsJson: (style.settingsJson ?? undefined) as
      | Prisma.InputJsonValue
      | undefined,
    userId,
  }));

  return {
    taskIdMap,
    listFolders: remappedFolders,
    todoLists: remappedLists,
    kanbanColumns: remappedKanbanColumns,
    tags: remappedTags,
    tasks: remappedTasks,
    taskTags: remappedTaskTags,
    taskVersions: remappedTaskVersions,
    appSettings: remappedAppSettings,
    sidebarTemplateSettings: remappedSidebarSettings,
    taskListTemplateSettings: remappedTaskListSettings,
    calendarTaskTemplateSettings: remappedCalendarSettings,
    tooltipTemplateSettings: remappedTooltipSettings,
    templateStyles: remappedTemplateStyles,
  };
}

/**
 * Replaces `userId`'s own data with the payload's data. Only ever touches
 * rows this user owns — other users' rows are never read, deleted, or
 * written. Every restored row is force-reassigned to `userId` regardless of
 * what the backup file claims, so a crafted backup cannot plant data under
 * someone else's account.
 */
async function restoreDatabasePayloadForUser(
  payload: AppBackupDatabase,
  userId: string,
) {
  const previousTaskIds = (
    await prisma.task.findMany({
      where: { userId },
      select: { id: true },
    })
  ).map((task) => task.id);

  const prepared = prepareBackupPayloadForRestore(payload, userId);

  await prisma.$transaction(async (tx) => {
    // Delete this user's existing rows in FK-safe (children-first) order.
    await tx.taskTag.deleteMany({ where: { task: { userId } } });
    await tx.taskVersion.deleteMany({ where: { task: { userId } } });
    await tx.task.deleteMany({ where: { userId } });
    await tx.kanbanColumn.deleteMany({ where: { list: { userId } } });
    await tx.todoList.deleteMany({ where: { userId } });
    await tx.listFolder.deleteMany({ where: { userId } });
    await tx.tag.deleteMany({ where: { userId } });
    await tx.appSetting.deleteMany({ where: { userId } });
    await tx.sidebarTemplateSetting.deleteMany({ where: { userId } });
    await tx.taskListTemplateSetting.deleteMany({ where: { userId } });
    await tx.calendarTaskTemplateSetting.deleteMany({ where: { userId } });
    await tx.tooltipTemplateSetting.deleteMany({ where: { userId } });
    await tx.templateStyle.deleteMany({ where: { userId } });

    // Recreate in FK-safe (parents-first) order with fresh ids.
    if (prepared.listFolders.length > 0) {
      await tx.listFolder.createMany({ data: prepared.listFolders });
    }

    if (prepared.todoLists.length > 0) {
      await tx.todoList.createMany({ data: prepared.todoLists });
    }

    if (prepared.kanbanColumns.length > 0) {
      await tx.kanbanColumn.createMany({ data: prepared.kanbanColumns });
    }

    if (prepared.tags.length > 0) {
      await tx.tag.createMany({ data: prepared.tags });
    }

    if (prepared.tasks.length > 0) {
      await tx.task.createMany({
        data: prepared.tasks as Prisma.TaskCreateManyInput[],
      });
    }

    if (prepared.taskTags.length > 0) {
      await tx.taskTag.createMany({ data: prepared.taskTags });
    }

    if (prepared.taskVersions.length > 0) {
      await tx.taskVersion.createMany({
        data: prepared.taskVersions as Prisma.TaskVersionCreateManyInput[],
      });
    }

    if (prepared.appSettings.length > 0) {
      await tx.appSetting.createMany({ data: prepared.appSettings });
    }

    if (prepared.sidebarTemplateSettings.length > 0) {
      await tx.sidebarTemplateSetting.createMany({
        data: prepared.sidebarTemplateSettings,
      });
    }

    if (prepared.taskListTemplateSettings.length > 0) {
      await tx.taskListTemplateSetting.createMany({
        data: prepared.taskListTemplateSettings,
      });
    }

    if (prepared.calendarTaskTemplateSettings.length > 0) {
      await tx.calendarTaskTemplateSetting.createMany({
        data: prepared.calendarTaskTemplateSettings,
      });
    }

    if (prepared.tooltipTemplateSettings.length > 0) {
      await tx.tooltipTemplateSetting.createMany({
        data: prepared.tooltipTemplateSettings,
      });
    }

    if (prepared.templateStyles.length > 0) {
      await tx.templateStyle.createMany({
        data: prepared.templateStyles as Prisma.TemplateStyleCreateManyInput[],
      });
    }
  });

  return {
    taskIdMap: prepared.taskIdMap,
    previousTaskIds,
  };
}

function assertSafeBackupEntryPath(entryPath: string) {
  const normalized = entryPath.replace(/\\/g, "/");
  if (
    normalized.startsWith("/") ||
    normalized.includes("..") ||
    !normalized.startsWith(APP_BACKUP_UPLOADS_PREFIX)
  ) {
    throw new Error(`Invalid backup file path: ${entryPath}`);
  }
  return normalized;
}

function normalizeZipEntryPath(entryPath: string) {
  return entryPath.replace(/\\/g, "/").replace(/^\.\//, "");
}

function unzipBackupBuffer(buffer: Buffer) {
  const entries = unzipSync(new Uint8Array(buffer));

  let totalBytes = 0;
  for (const data of Object.values(entries)) {
    totalBytes += data.byteLength;
    if (totalBytes > MAX_BACKUP_UNCOMPRESSED_BYTES) {
      throw new Error("Backup archive is too large once decompressed");
    }
  }

  return entries;
}

function findZipEntry(
  entries: Record<string, Uint8Array>,
  targetName: string,
) {
  const normalizedTarget = normalizeZipEntryPath(targetName);
  const entryKey = Object.keys(entries).find(
    (key) => normalizeZipEntryPath(key) === normalizedTarget,
  );
  return entryKey ? entries[entryKey] : null;
}

function uploadTaskIdFromArchiveRelativePath(relativePath: string) {
  const segments = relativePath.split("/").filter(Boolean);
  if (segments.length < 3) return null;
  const [bucket, taskId] = segments;
  if (!bucket || !taskId || !UPLOAD_BUCKETS.has(bucket)) return null;
  return taskId;
}

/**
 * Replaces this user's own uploaded files only. Other users' files under
 * `uploads/tasks/<taskId>/` and `uploads/task-audio/<taskId>/` are left
 * untouched since this never deletes/writes outside the remapped task ids.
 * Zip entries still use the backup's original task ids; `taskIdMap` rewrites
 * them onto the freshly allocated restore ids.
 */
async function replaceOwnedUploadsFromZipEntries(
  entries: Record<string, Uint8Array>,
  taskIdMap: Map<string, string>,
  previousTaskIds: string[] = [],
) {
  const taskIdsToClear = new Set<string>([
    ...previousTaskIds,
    ...taskIdMap.values(),
  ]);
  for (const taskId of taskIdsToClear) {
    await rm(path.join(UPLOAD_TASKS_DIR, taskId), { recursive: true, force: true });
    await rm(path.join(UPLOAD_AUDIO_DIR, taskId), { recursive: true, force: true });
    await rm(path.join(UPLOAD_FILES_DIR, taskId), { recursive: true, force: true });
  }

  for (const [entryPath, data] of Object.entries(entries)) {
    const normalized = normalizeZipEntryPath(entryPath);
    if (!normalized || normalized.endsWith("/")) continue;
    if (!normalized.startsWith(APP_BACKUP_UPLOADS_PREFIX)) continue;

    const safePath = assertSafeBackupEntryPath(normalized);
    const relative = safePath.slice(APP_BACKUP_UPLOADS_PREFIX.length);
    const oldTaskId = uploadTaskIdFromArchiveRelativePath(relative);
    const newTaskId = oldTaskId ? taskIdMap.get(oldTaskId) : null;

    // Only restore files that belong to tasks from this backup.
    if (!oldTaskId || !newTaskId) continue;

    const segments = relative.split("/");
    segments[1] = newTaskId;
    const remappedRelative = segments.join("/");

    const targetPath = path.join(
      process.cwd(),
      APP_BACKUP_UPLOADS_PREFIX,
      remappedRelative,
    );
    const targetDir = path.dirname(targetPath);
    await mkdir(targetDir, { recursive: true });
    await writeFile(targetPath, Buffer.from(data));
  }
}

async function repairStoredTaskImagesAfterRestore(userId: string) {
  const tasks = await prisma.task.findMany({
    where: { userId },
    select: { id: true, details: true },
  });

  for (const task of tasks) {
    if (!task.details?.includes("/api/task-images/")) continue;

    const { details, changed } = await repairBrokenTaskImageReferences(
      task.id,
      task.details,
    );
    if (!changed) continue;

    await prisma.task.update({
      where: { id: task.id },
      data: { details },
    });
  }

  const versions = await prisma.taskVersion.findMany({
    where: { task: { userId } },
    select: { id: true, taskId: true, details: true },
  });

  for (const version of versions) {
    if (!version.details?.includes("/api/task-images/")) continue;

    const { details, changed } = await repairBrokenTaskImageReferences(
      version.taskId,
      version.details,
    );
    if (!changed) continue;

    await prisma.taskVersion.update({
      where: { id: version.id },
      data: { details },
    });
  }
}

export async function restoreAppBackupFromZipBuffer(
  buffer: Buffer,
  userId: string,
) {
  const entries = unzipBackupBuffer(buffer);

  const manifestBytes = findZipEntry(entries, APP_BACKUP_MANIFEST_NAME);
  const databaseBytes = findZipEntry(entries, APP_BACKUP_DATABASE_NAME);

  if (!manifestBytes || !databaseBytes) {
    throw new Error(
      "Invalid backup: expected manifest.json and database.json",
    );
  }

  const manifest = JSON.parse(strFromU8(manifestBytes)) as AppBackupManifest;

  if (manifest.formatVersion !== APP_BACKUP_FORMAT_VERSION) {
    throw new Error(
      `Unsupported backup format version: ${manifest.formatVersion}`,
    );
  }

  if (manifest.app !== "todolistWeb") {
    throw new Error("Invalid backup: unexpected app identifier");
  }

  const database = parseBackupDatabaseJson(strFromU8(databaseBytes));

  const { taskIdMap, previousTaskIds } = await restoreDatabasePayloadForUser(
    database,
    userId,
  );
  await replaceOwnedUploadsFromZipEntries(
    entries,
    taskIdMap,
    previousTaskIds,
  );
  await repairStoredTaskImagesAfterRestore(userId);
}

/** Write backup zip to disk (used by scripts/tests). */
export async function writeBackupZipToFile(outputPath: string, userId: string) {
  const archive = createZipArchive({ zlib: { level: 6 } });
  const stream = createWriteStream(outputPath);
  archive.pipe(stream);

  await populateBackupArchive(archive, userId);
  await archive.finalize();
  await finished(stream);
}

export async function readBackupZipFile(filePath: string, userId: string) {
  const buffer = await readFile(filePath);
  await restoreAppBackupFromZipBuffer(buffer, userId);
}
