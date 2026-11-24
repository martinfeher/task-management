/**
 * Non-destructive copy of user app data (folders, lists, kanban columns, tasks,
 * tags/labels, task–tag links, task versions) from one account to another.
 *
 * Idempotent: re-runs reuse stored source→target id maps on the destination user
 * (AppSetting key `internal.userDataCopy.v1.<sourceUserId>`).
 *
 * Usage:
 *   npx tsx scripts/copy-user-data.ts \
 *     --source-email mn.feher@gmail.com \
 *     --target-email martin.feher@outlook.com \
 *     [--source-id <userId>] [--target-id <userId>] \
 *     [--clear-target] [--include-settings] [--dry-run] [--verify-only]
 *
 * --clear-target wipes destination lists/tasks/tags first (destructive on target only).
 * Source data is never modified.
 */
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@/app/generated/prisma/client";

type Db = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

type PersistedCopyMap = {
  folders: Record<string, string>;
  lists: Record<string, string>;
  columns: Record<string, string>;
  tags: Record<string, string>;
  tasks: Record<string, string>;
};

type IdMap = Map<string, string>;

type CopyStats = {
  foldersCreated: number;
  listsCreated: number;
  columnsCreated: number;
  tagsCreated: number;
  tasksCreated: number;
  taskTagsCreated: number;
  versionsCreated: number;
  settingsCopied: number;
};

function parseArgs(argv: string[]) {
  const get = (flag: string) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  return {
    sourceEmail: get("--source-email"),
    sourceId: get("--source-id"),
    targetEmail: get("--target-email"),
    targetId: get("--target-id"),
    clearTarget: argv.includes("--clear-target"),
    includeSettings: argv.includes("--include-settings"),
    dryRun: argv.includes("--dry-run"),
    verifyOnly: argv.includes("--verify-only"),
  };
}

function copyMapStorageKey(sourceUserId: string) {
  return `internal.userDataCopy.v1.${sourceUserId}`;
}

function recordToMap(record: Record<string, string> | undefined): IdMap {
  return new Map(Object.entries(record ?? {}));
}

function mapToRecord(map: IdMap): Record<string, string> {
  return Object.fromEntries(map.entries());
}

async function loadPersistedCopyMaps(
  db: Db,
  targetUserId: string,
  sourceUserId: string,
) {
  const key = copyMapStorageKey(sourceUserId);
  const row = await db.appSetting.findUnique({
    where: { userId_key: { userId: targetUserId, key } },
    select: { value: true },
  });

  if (!row?.value) {
    return {
      folderIdMap: new Map<string, string>(),
      listIdMap: new Map<string, string>(),
      columnIdMap: new Map<string, string>(),
      tagIdMap: new Map<string, string>(),
      taskIdMap: new Map<string, string>(),
    };
  }

  let parsed: PersistedCopyMap;
  try {
    parsed = JSON.parse(row.value) as PersistedCopyMap;
  } catch {
    throw new Error(`Invalid copy map JSON for key ${key}`);
  }

  return {
    folderIdMap: recordToMap(parsed.folders),
    listIdMap: recordToMap(parsed.lists),
    columnIdMap: recordToMap(parsed.columns),
    tagIdMap: recordToMap(parsed.tags),
    taskIdMap: recordToMap(parsed.tasks),
  };
}

async function savePersistedCopyMaps(
  db: Db,
  targetUserId: string,
  sourceUserId: string,
  maps: {
    folderIdMap: IdMap;
    listIdMap: IdMap;
    columnIdMap: IdMap;
    tagIdMap: IdMap;
    taskIdMap: IdMap;
  },
) {
  const payload: PersistedCopyMap = {
    folders: mapToRecord(maps.folderIdMap),
    lists: mapToRecord(maps.listIdMap),
    columns: mapToRecord(maps.columnIdMap),
    tags: mapToRecord(maps.tagIdMap),
    tasks: mapToRecord(maps.taskIdMap),
  };

  const key = copyMapStorageKey(sourceUserId);
  await db.appSetting.upsert({
    where: { userId_key: { userId: targetUserId, key } },
    create: {
      key,
      value: JSON.stringify(payload),
      userId: targetUserId,
    },
    update: {
      value: JSON.stringify(payload),
    },
  });
}

async function resolveUser(
  email: string,
  expectedId: string | undefined,
  label: string,
) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true },
  });
  if (!user) {
    throw new Error(`${label} user not found for email: ${email}`);
  }
  if (expectedId && user.id !== expectedId) {
    throw new Error(
      `${label} user id mismatch for ${email}: expected ${expectedId}, found ${user.id}`,
    );
  }
  return user;
}

async function clearTargetUserData(db: Db, userId: string) {
  await db.taskTag.deleteMany({
    where: { task: { userId } },
  });
  await db.taskVersion.deleteMany({
    where: { task: { userId } },
  });
  await db.task.deleteMany({ where: { userId } });
  await db.kanbanColumn.deleteMany({
    where: { list: { userId } },
  });
  await db.todoList.deleteMany({ where: { userId } });
  await db.listFolder.deleteMany({ where: { userId } });
  await db.tag.deleteMany({ where: { userId } });
  await db.syncMutation.deleteMany({ where: { userId } });
}

async function copyUserData(
  db: Db,
  sourceUserId: string,
  targetUserId: string,
  options: { includeSettings: boolean },
): Promise<CopyStats> {
  const maps = await loadPersistedCopyMaps(db, targetUserId, sourceUserId);
  const folderIdMap = maps.folderIdMap;
  const listIdMap = maps.listIdMap;
  const columnIdMap = maps.columnIdMap;
  const tagIdMap = maps.tagIdMap;
  const taskIdMap = maps.taskIdMap;

  const stats: CopyStats = {
    foldersCreated: 0,
    listsCreated: 0,
    columnsCreated: 0,
    tagsCreated: 0,
    tasksCreated: 0,
    taskTagsCreated: 0,
    versionsCreated: 0,
    settingsCopied: 0,
  };

  const [
    existingFolderIds,
    existingListIds,
    existingColumnIds,
    existingTagIds,
    existingTaskIds,
  ] = await Promise.all([
    db.listFolder
      .findMany({
        where: { userId: targetUserId, id: { in: [...folderIdMap.values()] } },
        select: { id: true },
      })
      .then((rows) => new Set(rows.map((row) => row.id))),
    db.todoList
      .findMany({
        where: { userId: targetUserId, id: { in: [...listIdMap.values()] } },
        select: { id: true },
      })
      .then((rows) => new Set(rows.map((row) => row.id))),
    db.kanbanColumn
      .findMany({
        where: { id: { in: [...columnIdMap.values()] }, list: { userId: targetUserId } },
        select: { id: true },
      })
      .then((rows) => new Set(rows.map((row) => row.id))),
    db.tag
      .findMany({
        where: { userId: targetUserId, id: { in: [...tagIdMap.values()] } },
        select: { id: true },
      })
      .then((rows) => new Set(rows.map((row) => row.id))),
    db.task
      .findMany({
        where: { userId: targetUserId, id: { in: [...taskIdMap.values()] } },
        select: { id: true },
      })
      .then((rows) => new Set(rows.map((row) => row.id))),
  ]);

  const folders = await db.listFolder.findMany({
    where: { userId: sourceUserId },
    orderBy: { position: "asc" },
  });

  for (const folder of folders) {
    const mappedId = folderIdMap.get(folder.id);
    if (mappedId && existingFolderIds.has(mappedId)) continue;

    const created = await db.listFolder.create({
      data: {
        name: folder.name,
        position: folder.position,
        userId: targetUserId,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt,
      },
    });
    folderIdMap.set(folder.id, created.id);
    existingFolderIds.add(created.id);
    stats.foldersCreated += 1;
  }

  const lists = await db.todoList.findMany({
    where: { userId: sourceUserId },
    orderBy: { position: "asc" },
  });

  for (const list of lists) {
    const mappedId = listIdMap.get(list.id);
    if (mappedId && existingListIds.has(mappedId)) continue;

    const created = await db.todoList.create({
      data: {
        name: list.name,
        color: list.color,
        position: list.position,
        folderId: list.folderId ? folderIdMap.get(list.folderId) ?? null : null,
        viewMode: list.viewMode,
        defaultCreateAsNote: list.defaultCreateAsNote,
        userId: targetUserId,
        createdAt: list.createdAt,
        updatedAt: list.updatedAt,
      },
    });
    listIdMap.set(list.id, created.id);
    existingListIds.add(created.id);
    stats.listsCreated += 1;
  }

  const columns = await db.kanbanColumn.findMany({
    where: { list: { userId: sourceUserId } },
    orderBy: [{ listId: "asc" }, { position: "asc" }],
  });

  for (const column of columns) {
    const mappedId = columnIdMap.get(column.id);
    if (mappedId && existingColumnIds.has(mappedId)) continue;

    const listId = listIdMap.get(column.listId);
    if (!listId) continue;
    const created = await db.kanbanColumn.create({
      data: {
        listId,
        name: column.name,
        position: column.position,
        createdAt: column.createdAt,
        updatedAt: column.updatedAt,
      },
    });
    columnIdMap.set(column.id, created.id);
    existingColumnIds.add(created.id);
    stats.columnsCreated += 1;
  }

  const tags = await db.tag.findMany({
    where: { userId: sourceUserId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });

  for (const tag of tags) {
    const mappedId = tagIdMap.get(tag.id);
    if (mappedId && existingTagIds.has(mappedId)) continue;

    const created = await db.tag.create({
      data: {
        slug: tag.slug,
        label: tag.label,
        color: tag.color,
        position: tag.position,
        category: tag.category,
        level: tag.level,
        userId: targetUserId,
        createdAt: tag.createdAt,
      },
    });
    tagIdMap.set(tag.id, created.id);
    existingTagIds.add(created.id);
    stats.tagsCreated += 1;
  }

  const tasks = await db.task.findMany({
    where: { userId: sourceUserId },
    orderBy: [{ listId: "asc" }, { position: "asc" }, { createdAt: "asc" }],
  });

  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const pending = new Set(tasks.map((task) => task.id));

  while (pending.size > 0) {
    let progressed = false;
    for (const taskId of [...pending]) {
      const task = taskById.get(taskId)!;
      if (task.parentId && !taskIdMap.has(task.parentId)) {
        continue;
      }

      const mappedId = taskIdMap.get(task.id);
      if (mappedId && existingTaskIds.has(mappedId)) {
        pending.delete(taskId);
        progressed = true;
        continue;
      }

      const listId = listIdMap.get(task.listId);
      if (!listId) {
        pending.delete(taskId);
        continue;
      }

      const created = await db.task.create({
        data: {
          name: task.name,
          completed: task.completed,
          details: task.details,
          detailsDoc: task.detailsDoc as Prisma.InputJsonValue | undefined,
          detailsText: task.detailsText,
          schemaVersion: task.schemaVersion,
          dueDate: task.dueDate,
          dueTimeMinutes: task.dueTimeMinutes,
          dueDurationMinutes: task.dueDurationMinutes,
          dueTimeZone: task.dueTimeZone,
          reminderOffsetMinutes: task.reminderOffsetMinutes,
          calendarColor: task.calendarColor,
          recurrenceRule: task.recurrenceRule,
          recurrenceAnchor: task.recurrenceAnchor,
          position: task.position,
          pinned: task.pinned,
          important: task.important,
          isNote: task.isNote,
          parentId: task.parentId ? taskIdMap.get(task.parentId) ?? null : null,
          listId,
          kanbanColumnId: task.kanbanColumnId
            ? columnIdMap.get(task.kanbanColumnId) ?? null
            : null,
          deletedAt: task.deletedAt,
          fieldUpdatedAt: task.fieldUpdatedAt as Prisma.InputJsonValue | undefined,
          userId: targetUserId,
          createdAt: task.createdAt,
          updatedAt: task.updatedAt,
        },
      });
      taskIdMap.set(task.id, created.id);
      existingTaskIds.add(created.id);
      pending.delete(taskId);
      stats.tasksCreated += 1;
      progressed = true;
    }

    if (!progressed) {
      throw new Error(
        "Could not resolve task parent chain while copying (circular or missing parent)",
      );
    }
  }

  const taskTags = await db.taskTag.findMany({
    where: { task: { userId: sourceUserId } },
  });

  const taskTagRows: Prisma.TaskTagCreateManyInput[] = [];
  for (const link of taskTags) {
    const taskId = taskIdMap.get(link.taskId);
    const tagId = tagIdMap.get(link.tagId);
    if (!taskId || !tagId) continue;
    taskTagRows.push({
      taskId,
      tagId,
      createdAt: link.createdAt,
    });
  }

  if (taskTagRows.length > 0) {
    const TASK_TAG_BATCH = 200;
    for (let offset = 0; offset < taskTagRows.length; offset += TASK_TAG_BATCH) {
      const batch = taskTagRows.slice(offset, offset + TASK_TAG_BATCH);
      const created = await db.taskTag.createMany({
        data: batch,
        skipDuplicates: true,
      });
      stats.taskTagsCreated += created.count;
    }
  }

  const versions = await db.taskVersion.findMany({
    where: { task: { userId: sourceUserId } },
    orderBy: { createdAt: "asc" },
  });

  const copiedTaskIds = [...new Set([...taskIdMap.values()])];
  const existingVersionKeys = new Set(
    copiedTaskIds.length === 0
      ? []
      : (
          await db.taskVersion.findMany({
            where: { taskId: { in: copiedTaskIds } },
            select: { taskId: true, contentHash: true, createdAt: true },
          })
        ).map(
          (row) =>
            `${row.taskId}:${row.contentHash}:${row.createdAt.toISOString()}`,
        ),
  );

  const versionRows: Prisma.TaskVersionCreateManyInput[] = [];

  for (const version of versions) {
    const taskId = taskIdMap.get(version.taskId);
    if (!taskId) continue;

    const versionKey = `${taskId}:${version.contentHash}:${version.createdAt.toISOString()}`;
    if (existingVersionKeys.has(versionKey)) continue;

    versionRows.push({
      taskId,
      name: version.name,
      details: version.details,
      detailsDoc: version.detailsDoc as Prisma.InputJsonValue | undefined,
      contentHash: version.contentHash,
      source: version.source,
      createdAt: version.createdAt,
    });
    existingVersionKeys.add(versionKey);
  }

  if (versionRows.length > 0) {
    const VERSION_BATCH = 200;
    for (let offset = 0; offset < versionRows.length; offset += VERSION_BATCH) {
      const batch = versionRows.slice(offset, offset + VERSION_BATCH);
      const created = await db.taskVersion.createMany({ data: batch });
      stats.versionsCreated += created.count;
    }
  }

  if (options.includeSettings) {
    const settings = await db.appSetting.findMany({
      where: {
        userId: sourceUserId,
        key: { not: { startsWith: "internal.userDataCopy.v1." } },
      },
    });

    for (const row of settings) {
      await db.appSetting.upsert({
        where: { userId_key: { userId: targetUserId, key: row.key } },
        create: {
          key: row.key,
          value: row.value,
          userId: targetUserId,
          updatedAt: row.updatedAt,
        },
        update: {
          value: row.value,
          updatedAt: row.updatedAt,
        },
      });
      stats.settingsCopied += 1;
    }
  }

  await savePersistedCopyMaps(db, targetUserId, sourceUserId, {
    folderIdMap,
    listIdMap,
    columnIdMap,
    tagIdMap,
    taskIdMap,
  });

  return stats;
}

async function verifyMigrationIntegrity(
  sourceUserId: string,
  targetUserId: string,
) {
  const key = copyMapStorageKey(sourceUserId);
  const mapRow = await prisma.appSetting.findUnique({
    where: { userId_key: { userId: targetUserId, key } },
    select: { value: true },
  });

  if (!mapRow?.value) {
    throw new Error("Missing copy map on target; migration may not have run.");
  }

  const map = JSON.parse(mapRow.value) as PersistedCopyMap;

  const [
    sourceTags,
    sourceTasks,
    sourceTaskTags,
    mappedTaskIds,
    targetMappedTasks,
    targetMappedTaskTags,
  ] = await Promise.all([
    prisma.tag.count({ where: { userId: sourceUserId } }),
    prisma.task.count({ where: { userId: sourceUserId } }),
    prisma.taskTag.count({ where: { task: { userId: sourceUserId } } }),
    Promise.resolve(Object.keys(map.tasks ?? {}).length),
    prisma.task.count({
      where: {
        userId: targetUserId,
        id: { in: Object.values(map.tasks ?? {}) },
      },
    }),
    prisma.taskTag.count({
      where: {
        task: {
          userId: targetUserId,
          id: { in: Object.values(map.tasks ?? {}) },
        },
      },
    }),
  ]);

  const issues: string[] = [];

  if (mappedTaskIds !== sourceTasks) {
    issues.push(
      `Task map size ${mappedTaskIds} does not match source task count ${sourceTasks}`,
    );
  }
  if (targetMappedTasks !== sourceTasks) {
    issues.push(
      `Target mapped tasks ${targetMappedTasks} does not match source tasks ${sourceTasks}`,
    );
  }
  if (Object.keys(map.tags ?? {}).length !== sourceTags) {
    issues.push(
      `Tag map size ${Object.keys(map.tags ?? {}).length} does not match source tags ${sourceTags}`,
    );
  }
  if (targetMappedTaskTags < sourceTaskTags) {
    issues.push(
      `Target task–tag links on copied tasks (${targetMappedTaskTags}) < source (${sourceTaskTags})`,
    );
  }

  const sourceCountsAfter = await Promise.all([
    prisma.listFolder.count({ where: { userId: sourceUserId } }),
    prisma.todoList.count({ where: { userId: sourceUserId } }),
    prisma.task.count({ where: { userId: sourceUserId } }),
    prisma.tag.count({ where: { userId: sourceUserId } }),
  ]);

  return {
    ok: issues.length === 0,
    issues,
    sourceTags,
    sourceTasks,
    sourceTaskTags,
    targetMappedTasks,
    targetMappedTaskTags,
    sourceCountsAfter,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.sourceEmail || !args.targetEmail) {
    console.error("Missing required flags: --source-email --target-email");
    process.exit(1);
  }

  const [sourceUser, targetUser] = await Promise.all([
    resolveUser(args.sourceEmail, args.sourceId, "Source"),
    resolveUser(args.targetEmail, args.targetId, "Target"),
  ]);

  if (sourceUser.id === targetUser.id) {
    throw new Error("Source and target user ids must differ");
  }

  const [sourceCountsBefore, targetCountsBefore] = await Promise.all([
    Promise.all([
      prisma.listFolder.count({ where: { userId: sourceUser.id } }),
      prisma.todoList.count({ where: { userId: sourceUser.id } }),
      prisma.task.count({ where: { userId: sourceUser.id } }),
      prisma.tag.count({ where: { userId: sourceUser.id } }),
      prisma.taskTag.count({ where: { task: { userId: sourceUser.id } } }),
    ]),
    Promise.all([
      prisma.listFolder.count({ where: { userId: targetUser.id } }),
      prisma.todoList.count({ where: { userId: targetUser.id } }),
      prisma.task.count({ where: { userId: targetUser.id } }),
      prisma.tag.count({ where: { userId: targetUser.id } }),
      prisma.taskTag.count({ where: { task: { userId: targetUser.id } } }),
    ]),
  ]);

  console.log("Source:", sourceUser.email, sourceUser.id);
  console.log(
    `  folders/lists/tasks/tags/taskTags: ${sourceCountsBefore.join("/")}`,
  );
  console.log("Target:", targetUser.email, targetUser.id);
  console.log(
    `  folders/lists/tasks/tags/taskTags (before): ${targetCountsBefore.join("/")}`,
  );

  if (args.verifyOnly) {
    const verification = await verifyMigrationIntegrity(
      sourceUser.id,
      targetUser.id,
    );
    console.log("Verification:", verification.ok ? "OK" : "FAILED");
    if (verification.issues.length > 0) {
      console.error(verification.issues.join("\n"));
      process.exit(1);
    }
    console.log(verification);
    return;
  }

  if (args.dryRun) {
    console.log("Dry run: no changes written.");
    return;
  }

  const summary = await prisma.$transaction(
    async (tx) => {
      if (args.clearTarget) {
        await clearTargetUserData(tx, targetUser.id);
      }

      return copyUserData(tx, sourceUser.id, targetUser.id, {
        includeSettings: args.includeSettings,
      });
    },
    { maxWait: 15_000, timeout: 180_000 },
  );

  const [sourceCountsAfter, targetCountsAfter, verification] = await Promise.all([
    Promise.all([
      prisma.listFolder.count({ where: { userId: sourceUser.id } }),
      prisma.todoList.count({ where: { userId: sourceUser.id } }),
      prisma.task.count({ where: { userId: sourceUser.id } }),
      prisma.tag.count({ where: { userId: sourceUser.id } }),
      prisma.taskTag.count({ where: { task: { userId: sourceUser.id } } }),
    ]),
    Promise.all([
      prisma.listFolder.count({ where: { userId: targetUser.id } }),
      prisma.todoList.count({ where: { userId: targetUser.id } }),
      prisma.task.count({ where: { userId: targetUser.id } }),
      prisma.tag.count({ where: { userId: targetUser.id } }),
      prisma.taskTag.count({ where: { task: { userId: targetUser.id } } }),
    ]),
    verifyMigrationIntegrity(sourceUser.id, targetUser.id),
  ]);

  console.log("Copy stats (new rows this run):");
  console.log(summary);
  console.log(
    `Source after (unchanged expected): ${sourceCountsAfter.join("/")}`,
  );
  console.log(`Target after: ${targetCountsAfter.join("/")}`);
  console.log("Verification:", verification.ok ? "OK" : "FAILED");
  if (!verification.ok) {
    console.error(verification.issues.join("\n"));
    process.exit(1);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());