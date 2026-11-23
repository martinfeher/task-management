/**
 * Copy app data (folders, lists, kanban columns, tasks, tags, task versions)
 * from one user account to another.
 *
 * Usage:
 *   npx tsx scripts/copy-user-data.ts \
 *     --source-email mn.feher@gmail.com \
 *     --source-id <userId> \
 *     --target-email martin.feher@outlook.com \
 *     --target-id <userId> \
 *     [--clear-target] [--dry-run]
 *
 * With --clear-target, deletes the target user's lists/tasks/tags/folders first
 * (not the User row or auth tables).
 */
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@/app/generated/prisma/client";

type Db = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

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
    dryRun: argv.includes("--dry-run"),
  };
}

async function verifyUser(email: string, expectedId: string, label: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true },
  });
  if (!user) {
    throw new Error(`${label} user not found for email: ${email}`);
  }
  if (user.id !== expectedId) {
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

type IdMap = Map<string, string>;

async function copyUserData(db: Db, sourceUserId: string, targetUserId: string) {
  const folderIdMap: IdMap = new Map();
  const listIdMap: IdMap = new Map();
  const columnIdMap: IdMap = new Map();
  const tagIdMap: IdMap = new Map();
  const taskIdMap: IdMap = new Map();

  const folders = await db.listFolder.findMany({
    where: { userId: sourceUserId },
    orderBy: { position: "asc" },
  });

  for (const folder of folders) {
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
  }

  const lists = await db.todoList.findMany({
    where: { userId: sourceUserId },
    orderBy: { position: "asc" },
  });

  for (const list of lists) {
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
  }

  const columns = await db.kanbanColumn.findMany({
    where: { list: { userId: sourceUserId } },
    orderBy: [{ listId: "asc" }, { position: "asc" }],
  });

  for (const column of columns) {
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
  }

  const tags = await db.tag.findMany({
    where: { userId: sourceUserId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });

  for (const tag of tags) {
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
      pending.delete(taskId);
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

  for (const link of taskTags) {
    const taskId = taskIdMap.get(link.taskId);
    const tagId = tagIdMap.get(link.tagId);
    if (!taskId || !tagId) continue;
    await db.taskTag.create({
      data: {
        taskId,
        tagId,
        createdAt: link.createdAt,
      },
    });
  }

  const versions = await db.taskVersion.findMany({
    where: { task: { userId: sourceUserId } },
    orderBy: { createdAt: "asc" },
  });

  for (const version of versions) {
    const taskId = taskIdMap.get(version.taskId);
    if (!taskId) continue;
    await db.taskVersion.create({
      data: {
        taskId,
        name: version.name,
        details: version.details,
        detailsDoc: version.detailsDoc as Prisma.InputJsonValue | undefined,
        contentHash: version.contentHash,
        source: version.source,
        createdAt: version.createdAt,
      },
    });
  }

  const settings = await db.appSetting.findMany({
    where: { userId: sourceUserId },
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
  }

  return {
    folders: folders.length,
    lists: lists.length,
    columns: columns.length,
    tags: tags.length,
    tasks: tasks.length,
    taskTags: taskTags.length,
    versions: versions.length,
    settings: settings.length,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (
    !args.sourceEmail ||
    !args.sourceId ||
    !args.targetEmail ||
    !args.targetId
  ) {
    console.error(
      "Missing required flags: --source-email --source-id --target-email --target-id",
    );
    process.exit(1);
  }

  if (args.sourceId === args.targetId) {
    throw new Error("Source and target user ids must differ");
  }

  const [sourceUser, targetUser] = await Promise.all([
    verifyUser(args.sourceEmail, args.sourceId, "Source"),
    verifyUser(args.targetEmail, args.targetId, "Target"),
  ]);

  const [sourceCounts, targetCountsBefore] = await Promise.all([
    Promise.all([
      prisma.listFolder.count({ where: { userId: sourceUser.id } }),
      prisma.todoList.count({ where: { userId: sourceUser.id } }),
      prisma.task.count({ where: { userId: sourceUser.id } }),
      prisma.tag.count({ where: { userId: sourceUser.id } }),
    ]),
    Promise.all([
      prisma.listFolder.count({ where: { userId: targetUser.id } }),
      prisma.todoList.count({ where: { userId: targetUser.id } }),
      prisma.task.count({ where: { userId: targetUser.id } }),
      prisma.tag.count({ where: { userId: targetUser.id } }),
    ]),
  ]);

  console.log("Source:", sourceUser.email, sourceUser.id);
  console.log(
    `  folders/lists/tasks/tags: ${sourceCounts[0]}/${sourceCounts[1]}/${sourceCounts[2]}/${sourceCounts[3]}`,
  );
  console.log("Target:", targetUser.email, targetUser.id);
  console.log(
    `  folders/lists/tasks/tags (before): ${targetCountsBefore[0]}/${targetCountsBefore[1]}/${targetCountsBefore[2]}/${targetCountsBefore[3]}`,
  );

  if (args.dryRun) {
    console.log("Dry run: no changes written.");
    return;
  }

  const summary = await prisma.$transaction(async (tx) => {
    if (args.clearTarget) {
      await clearTargetUserData(tx, targetUser.id);
    }

    return copyUserData(tx, sourceUser.id, targetUser.id);
  });

  const targetCountsAfter = await Promise.all([
    prisma.listFolder.count({ where: { userId: targetUser.id } }),
    prisma.todoList.count({ where: { userId: targetUser.id } }),
    prisma.task.count({ where: { userId: targetUser.id } }),
    prisma.tag.count({ where: { userId: targetUser.id } }),
  ]);

  console.log("Copy complete:");
  console.log(summary);
  console.log(
    `Target after: folders/lists/tasks/tags = ${targetCountsAfter[0]}/${targetCountsAfter[1]}/${targetCountsAfter[2]}/${targetCountsAfter[3]}`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());