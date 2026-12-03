"use server";

import { revalidatePath } from "next/cache";
import { initializeKanbanBoard } from "@/app/actions/kanban";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/require-user";
import {
  normalizeDueDurationMinutes,
  normalizeDueTimeMinutes,
  normalizeDueTimeZone,
  normalizeReminderOffsetMinutes,
  type TaskDueTime,
} from "@/lib/task-due-time";
import {
  getLabelsFromTaskTags,
  getPriorityFromTaskTags,
  LABEL_CATEGORY,
  labelSlug,
  normalizePriority,
  PRIORITY_TAG_CATEGORY,
  prioritySlug,
} from "@/lib/task-tags";
import { normalizeLabelColorHex } from "@/lib/label-colors";
import { normalizeCalendarTaskColor } from "@/lib/calendar-task-colors";
import {
  deleteTaskImageDirectory,
  repairBrokenTaskImageReferences,
} from "@/lib/task-image-storage";
import {
  deleteAllTaskUploadArtifacts,
  getTaskStoredBytes,
} from "@/lib/task-storage-size";
import { persistTaskDetailsUpdate, persistTaskRename } from "@/lib/task-version-persistence";
import { stampTaskFields } from "@/lib/task-field-clock";
import {
  isTaskTitleAndDetailsEmpty,
  taskDetailsHasContent,
  taskDetailsToPlainText,
} from "@/lib/task-details-content";
import {
  advanceDueDate,
  parseRecurrenceRule,
  serializeRecurrenceRule,
  type TaskRecurrenceRule,
} from "@/lib/task-recurrence";

/** Throws if `taskId` doesn't exist or doesn't belong to `userId`. */
async function requireOwnedTask(taskId: string, userId: string) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { id: true },
  });
  if (!task) {
    throw new Error("Task not found");
  }
}

/** Throws if `listId` doesn't exist or doesn't belong to `userId`. */
async function requireOwnedList(listId: string, userId: string) {
  const list = await prisma.todoList.findFirst({
    where: { id: listId, userId },
    select: { id: true },
  });
  if (!list) {
    throw new Error("List not found");
  }
}

/** Throws if `folderId` doesn't exist or doesn't belong to `userId`. */
async function requireOwnedFolder(folderId: string, userId: string) {
  const folder = await prisma.listFolder.findFirst({
    where: { id: folderId, userId },
    select: { id: true },
  });
  if (!folder) {
    throw new Error("Folder not found");
  }
}

/** Throws if `labelId` doesn't exist, belongs to another user, or isn't a label tag. */
async function requireOwnedLabel(labelId: string, userId: string) {
  const label = await prisma.tag.findFirst({
    where: { id: labelId, userId, category: LABEL_CATEGORY },
    select: { id: true },
  });
  if (!label) {
    throw new Error("Label not found");
  }
}

export async function getTaskById(taskId: string) {
  const { id: userId } = await requireUser();

  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: {
      id: true,
      name: true,
      completed: true,
      details: true,
      dueDate: true,
      dueTimeMinutes: true,
      dueDurationMinutes: true,
      dueTimeZone: true,
      recurrenceRule: true,
      recurrenceAnchor: true,
      isNote: true,
    },
  });

  if (!task) {
    return null;
  }

  const { details, changed } = await repairBrokenTaskImageReferences(
    taskId,
    task.details,
  );

  if (!changed) {
    return task;
  }

  await prisma.task.update({
    where: { id: taskId },
    data: { details },
  });

  return {
    ...task,
    details,
  };
}

export async function updateTaskRecurrence(
  taskId: string,
  rule: TaskRecurrenceRule | null,
) {
  const { id: userId } = await requireUser();

  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { dueDate: true },
  });

  if (!task) {
    throw new Error("Task not found");
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      recurrenceRule: serializeRecurrenceRule(rule),
      recurrenceAnchor: rule
        ? task.dueDate ?? new Date(`${new Date().toISOString().slice(0, 10)}T12:00:00`)
        : null,
    },
    select: {
      id: true,
      recurrenceRule: true,
      recurrenceAnchor: true,
    },
  });

  revalidatePath("/");
  return {
    id: updated.id,
    recurrenceRule: updated.recurrenceRule,
    recurrenceAnchor: updated.recurrenceAnchor
      ? updated.recurrenceAnchor.toISOString()
      : null,
  };
}

export async function updateTaskDetails(taskId: string, details: string) {
  const { id: userId } = await requireUser();
  await persistTaskDetailsUpdate(taskId, details, userId);
}

export async function updateTaskDueDate(taskId: string, dueDate: string | null) {
  const { id: userId } = await requireUser();

  const existing = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { dueDate: true },
  });

  if (!existing) {
    throw new Error("Task not found");
  }

  const existingDateValue = existing.dueDate
    ? existing.dueDate.toISOString().slice(0, 10)
    : null;
  const dateChanged = dueDate !== existingDateValue;

  const task = await prisma.task.update({
    where: { id: taskId },
    data: {
      dueDate: dueDate ? new Date(`${dueDate}T12:00:00`) : null,
      ...(dateChanged
        ? {
            dueTimeMinutes: null,
            dueDurationMinutes: null,
            dueTimeZone: "floating",
          }
        : {}),
    },
    select: {
      id: true,
      dueDate: true,
      dueTimeMinutes: true,
      dueDurationMinutes: true,
      dueTimeZone: true,
    },
  });

  await stampTaskFields(
    taskId,
    dateChanged ? ["dueDate", "dueTimeMinutes", "dueDurationMinutes"] : ["dueDate"],
  );
  revalidatePath("/");
  return {
    id: task.id,
    dueDate: task.dueDate,
    dueTimeMinutes: task.dueTimeMinutes,
    dueDurationMinutes: task.dueDurationMinutes,
    dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
  };
}

export async function updateTaskDueDateAndTime(
  taskId: string,
  dueDate: string | null,
  dueTime: TaskDueTime,
) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const task = await prisma.task.update({
    where: { id: taskId },
    data: {
      dueDate: dueDate ? new Date(`${dueDate}T12:00:00`) : null,
      dueTimeMinutes: normalizeDueTimeMinutes(dueTime.dueTimeMinutes),
      dueDurationMinutes: normalizeDueDurationMinutes(dueTime.dueDurationMinutes),
      dueTimeZone: normalizeDueTimeZone(dueTime.dueTimeZone),
    },
    select: {
      id: true,
      dueDate: true,
      dueTimeMinutes: true,
      dueDurationMinutes: true,
      dueTimeZone: true,
    },
  });

  await stampTaskFields(taskId, ["dueDate", "dueTimeMinutes", "dueDurationMinutes"]);
  revalidatePath("/");
  return {
    id: task.id,
    dueDate: task.dueDate,
    dueTimeMinutes: task.dueTimeMinutes,
    dueDurationMinutes: task.dueDurationMinutes,
    dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
  };
}

export async function updateTaskDueTime(taskId: string, dueTime: TaskDueTime) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const task = await prisma.task.update({
    where: { id: taskId },
    data: {
      dueTimeMinutes: normalizeDueTimeMinutes(dueTime.dueTimeMinutes),
      dueDurationMinutes: normalizeDueDurationMinutes(dueTime.dueDurationMinutes),
      dueTimeZone: normalizeDueTimeZone(dueTime.dueTimeZone),
    },
    select: {
      id: true,
      dueTimeMinutes: true,
      dueDurationMinutes: true,
      dueTimeZone: true,
    },
  });

  await stampTaskFields(taskId, ["dueTimeMinutes", "dueDurationMinutes"]);
  revalidatePath("/");
  return {
    id: task.id,
    dueTimeMinutes: task.dueTimeMinutes,
    dueDurationMinutes: task.dueDurationMinutes,
    dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
  };
}

export async function updateTaskReminder(
  taskId: string,
  reminderOffsetMinutes: number | null,
) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const task = await prisma.task.update({
    where: { id: taskId },
    data: { reminderOffsetMinutes: normalizeReminderOffsetMinutes(reminderOffsetMinutes) },
    select: { id: true, reminderOffsetMinutes: true },
  });

  await stampTaskFields(taskId, ["reminderOffsetMinutes"]);
  revalidatePath("/");
  return task;
}

export async function updateTaskPriority(taskId: string, priority: number | null) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const normalizedPriority = normalizePriority(priority);

  await prisma.$transaction(async (tx) => {
    await tx.taskTag.deleteMany({
      where: {
        taskId,
        tag: { category: PRIORITY_TAG_CATEGORY },
      },
    });

    if (normalizedPriority !== null) {
      const tag = await tx.tag.findFirst({
        where: { userId, slug: prioritySlug(normalizedPriority) },
        select: { id: true },
      });

      if (!tag) {
        throw new Error(`Missing priority tag: ${prioritySlug(normalizedPriority)}`);
      }

      await tx.taskTag.create({
        data: {
          taskId,
          tagId: tag.id,
        },
      });
    }
  });

  await stampTaskFields(taskId, ["priority"]);
  revalidatePath("/");
  return {
    id: taskId,
    priority: normalizedPriority,
  };
}

export async function updateTaskCalendarColor(
  taskId: string,
  calendarColor: string | null,
) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const normalizedColor = normalizeCalendarTaskColor(calendarColor);

  const task = await prisma.task.update({
    where: { id: taskId },
    data: { calendarColor: normalizedColor },
    select: { id: true, calendarColor: true },
  });

  await stampTaskFields(taskId, ["calendarColor"]);
  revalidatePath("/");
  return {
    id: task.id,
    calendarColor: task.calendarColor,
  };
}

export async function getLabels() {
  const { id: userId } = await requireUser();

  return prisma.tag.findMany({
    where: { category: LABEL_CATEGORY, userId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      label: true,
      color: true,
    },
  });
}

export async function getTaskLabels(taskId: string) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const entries = await prisma.taskTag.findMany({
    where: {
      taskId,
      tag: { category: LABEL_CATEGORY },
    },
    include: {
      tag: {
        select: {
          id: true,
          label: true,
          color: true,
        },
      },
    },
    orderBy: [{ tag: { position: "asc" } }, { tag: { createdAt: "asc" } }],
  });

  return entries.map((entry) => entry.tag);
}

export async function createLabel(label: string, color?: string | null) {
  const { id: userId } = await requireUser();

  const trimmed = label.trim();
  if (!trimmed) {
    throw new Error("Label is required");
  }

  const slug = labelSlug(trimmed);
  const normalizedColor = color
    ? normalizeLabelColorHex(color).toLowerCase()
    : null;

  const tag = await prisma.$transaction(async (tx) => {
    const lastLabel = await tx.tag.findFirst({
      where: { userId, category: LABEL_CATEGORY },
      orderBy: [{ position: "desc" }, { createdAt: "desc" }],
      select: { position: true },
    });
    const position = (lastLabel?.position ?? -1) + 1;

    const existing = await tx.tag.findFirst({
      where: { userId, slug, category: LABEL_CATEGORY },
      select: { id: true },
    });

    if (existing) {
      return tx.tag.update({
        where: { id: existing.id },
        data: {
          label: trimmed,
          ...(normalizedColor ? { color: normalizedColor } : {}),
        },
        select: { id: true, label: true, color: true },
      });
    }

    return tx.tag.create({
      data: {
        slug,
        label: trimmed,
        category: LABEL_CATEGORY,
        position,
        color: normalizedColor,
        userId,
      },
      select: { id: true, label: true, color: true },
    });
  });

  revalidatePath("/");
  return tag;
}

export async function renameLabel(labelId: string, label: string) {
  const { id: userId } = await requireUser();
  await requireOwnedLabel(labelId, userId);

  const trimmed = label.trim();
  if (!trimmed) {
    throw new Error("Label is required");
  }

  const slug = labelSlug(trimmed);
  const slugConflict = await prisma.tag.findFirst({
    where: { userId, slug, category: LABEL_CATEGORY },
    select: { id: true },
  });

  if (slugConflict && slugConflict.id !== labelId) {
    throw new Error("A label with this name already exists");
  }

  const tag = await prisma.tag.update({
    where: { id: labelId },
    data: {
      label: trimmed,
      slug,
    },
    select: {
      id: true,
      label: true,
      color: true,
    },
  });

  revalidatePath("/");
  return tag;
}

export async function deleteLabel(labelId: string) {
  const { id: userId } = await requireUser();
  await requireOwnedLabel(labelId, userId);

  await prisma.$transaction([
    prisma.taskTag.deleteMany({
      where: { tagId: labelId },
    }),
    prisma.tag.delete({
      where: { id: labelId },
    }),
  ]);

  revalidatePath("/");
}

export async function updateLabelColor(labelId: string, color: string) {
  const { id: userId } = await requireUser();
  await requireOwnedLabel(labelId, userId);

  const normalizedColor = normalizeLabelColorHex(color).toLowerCase();

  const tag = await prisma.tag.update({
    where: { id: labelId },
    data: { color: normalizedColor },
    select: {
      id: true,
      label: true,
      color: true,
    },
  });

  revalidatePath("/");
  return tag;
}

export async function applyTaskLabels(
  taskId: string,
  labelIds: string[],
  newLabelName?: string | null,
) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  // Only allow attaching labels the current user owns.
  const ownedLabels = await prisma.tag.findMany({
    where: { id: { in: labelIds }, userId, category: LABEL_CATEGORY },
    select: { id: true },
  });
  const uniqueLabelIds = new Set(ownedLabels.map((label) => label.id));

  if (newLabelName?.trim()) {
    const trimmed = newLabelName.trim();
    const slug = labelSlug(trimmed);
    const tag = await prisma.$transaction(async (tx) => {
      const existing = await tx.tag.findFirst({
        where: { userId, slug, category: LABEL_CATEGORY },
        select: { id: true },
      });
      if (existing) {
        return tx.tag.update({
          where: { id: existing.id },
          data: { label: trimmed },
          select: { id: true },
        });
      }
      return tx.tag.create({
        data: { slug, label: trimmed, category: LABEL_CATEGORY, userId },
        select: { id: true },
      });
    });
    uniqueLabelIds.add(tag.id);
  }

  if (uniqueLabelIds.size === 0) {
    throw new Error("Select or type at least one label");
  }

  await prisma.$transaction(
    [...uniqueLabelIds].map((tagId) =>
      prisma.taskTag.upsert({
        where: {
          taskId_tagId: {
            taskId,
            tagId,
          },
        },
        create: {
          taskId,
          tagId,
        },
        update: {},
      }),
    ),
  );

  await stampTaskFields(taskId, ["labelIds"]);
  revalidatePath("/");
  return getTaskLabels(taskId);
}

export async function setTaskLabel(
  taskId: string,
  labelId: string,
  assigned: boolean,
) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);
  await requireOwnedLabel(labelId, userId);

  if (assigned) {
    await prisma.taskTag.upsert({
      where: {
        taskId_tagId: {
          taskId,
          tagId: labelId,
        },
      },
      create: {
        taskId,
        tagId: labelId,
      },
      update: {},
    });
  } else {
    await prisma.taskTag.deleteMany({
      where: {
        taskId,
        tagId: labelId,
        tag: { category: LABEL_CATEGORY },
      },
    });
  }

  await stampTaskFields(taskId, ["labelIds"]);
  revalidatePath("/");
  return getTaskLabels(taskId);
}

export async function addTaskLabel(taskId: string, label: string) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const trimmed = label.trim();
  if (!trimmed) {
    throw new Error("Label is required");
  }

  const slug = labelSlug(trimmed);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.tag.findFirst({
      where: { userId, slug, category: LABEL_CATEGORY },
      select: { id: true },
    });

    const tag = existing
      ? await tx.tag.update({
          where: { id: existing.id },
          data: { label: trimmed },
          select: { id: true },
        })
      : await tx.tag.create({
          data: { slug, label: trimmed, category: LABEL_CATEGORY, userId },
          select: { id: true },
        });

    await tx.taskTag.upsert({
      where: {
        taskId_tagId: {
          taskId,
          tagId: tag.id,
        },
      },
      create: {
        taskId,
        tagId: tag.id,
      },
      update: {},
    });
  });

  await stampTaskFields(taskId, ["labelIds"]);
  revalidatePath("/");
  return { id: taskId, label: trimmed };
}

export async function updateTaskPinned(taskId: string, pinned: boolean) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const task = await prisma.task.update({
    where: { id: taskId },
    data: { pinned },
    select: { id: true, pinned: true },
  });

  await stampTaskFields(taskId, ["pinned"]);
  revalidatePath("/");
  return task;
}

export async function updateTaskImportant(taskId: string, important: boolean) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const task = await prisma.task.update({
    where: { id: taskId },
    data: { important },
    select: { id: true, important: true },
  });

  await stampTaskFields(taskId, ["important"]);
  revalidatePath("/");
  return task;
}

export async function convertTaskToNote(taskId: string) {
  const { id: userId } = await requireUser();

  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: {
      name: true,
      details: true,
      isNote: true,
      completed: true,
    },
  });

  if (!task) {
    throw new Error("Task not found");
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      isNote: true,
      completed: false,
    },
    select: {
      id: true,
      isNote: true,
      details: true,
      completed: true,
    },
  });

  const title = task.name.trim();
  if (
    title &&
    taskDetailsHasContent(updated.details) &&
    taskDetailsToPlainText(updated.details) === title
  ) {
    await persistTaskDetailsUpdate(taskId, "", userId);
    updated.details = "";
  }

  await stampTaskFields(taskId, ["isNote", "completed"]);
  revalidatePath("/");
  return updated;
}

export async function convertNoteToTask(taskId: string) {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      isNote: false,
    },
    select: {
      id: true,
      isNote: true,
      details: true,
      completed: true,
    },
  });

  await stampTaskFields(taskId, ["isNote"]);
  revalidatePath("/");
  return updated;
}

export async function renameTask(taskId: string, name: string) {
  const { id: userId } = await requireUser();
  const task = await persistTaskRename(taskId, name, userId);

  revalidatePath("/");
  return task;
}

export async function renameTodoList(listId: string, name: string) {
  const { id: userId } = await requireUser();
  await requireOwnedList(listId, userId);

  const list = await prisma.todoList.update({
    where: { id: listId },
    data: { name: name.trim() },
  });

  revalidatePath("/");
  return list;
}

export type ListViewMode = "stack" | "kanban";

export type UpdateTodoListInput = {
  name: string;
  folderId: string | null;
  color: string | null;
  viewMode?: ListViewMode;
  defaultCreateAsNote?: boolean;
};

async function resolveCreateTaskIsNote(
  listId: string,
  userId: string,
  explicit?: boolean,
): Promise<boolean> {
  if (explicit !== undefined) return explicit;

  const list = await prisma.todoList.findFirst({
    where: { id: listId, userId },
    select: { defaultCreateAsNote: true },
  });

  return Boolean(list?.defaultCreateAsNote);
}

export async function updateTodoList(listId: string, input: UpdateTodoListInput) {
  const { id: userId } = await requireUser();
  await requireOwnedList(listId, userId);

  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("List name is required");
  }

  if (input.folderId) {
    await requireOwnedFolder(input.folderId, userId);
  }

  await prisma.$transaction(async (tx) => {
    const existing = await tx.todoList.findFirst({
      where: { id: listId, userId },
      select: { folderId: true },
    });

    if (!existing) {
      throw new Error("List not found");
    }

    const data: {
      name: string;
      color: string | null;
      viewMode?: ListViewMode;
      defaultCreateAsNote?: boolean;
      folderId?: string | null;
      position?: number;
    } = {
      name: trimmedName,
      color: input.color,
    };

    if (input.viewMode) {
      data.viewMode = input.viewMode;
    }

    data.defaultCreateAsNote = Boolean(input.defaultCreateAsNote);

    if (input.folderId !== existing.folderId) {
      data.folderId = input.folderId;
      data.position = input.folderId
        ? await getNextFolderListPosition(tx, input.folderId, userId)
        : await getNextTopLevelSidebarPosition(tx, userId);
    }

    await tx.todoList.update({
      where: { id: listId },
      data,
    });
  });

  if (input.viewMode === "kanban") {
    await initializeKanbanBoard(listId);
  }

  revalidatePath("/");
}

export async function deleteTodoList(listId: string) {
  const { id: userId } = await requireUser();
  await requireOwnedList(listId, userId);

  const tasks = await prisma.task.findMany({
    where: { listId, userId },
    select: { id: true },
  });

  await prisma.todoList.delete({
    where: { id: listId },
  });

  await Promise.all(tasks.map((task) => deleteTaskImageDirectory(task.id)));

  revalidatePath("/");
}

async function getNextTopLevelSidebarPosition(
  tx: Pick<typeof prisma, "todoList" | "listFolder">,
  userId: string,
) {
  const [listAggregate, folderAggregate] = await Promise.all([
    tx.todoList.aggregate({
      where: { folderId: null, userId },
      _max: { position: true },
    }),
    tx.listFolder.aggregate({
      where: { userId },
      _max: { position: true },
    }),
  ]);

  return (
    Math.max(
      listAggregate._max.position ?? -1,
      folderAggregate._max.position ?? -1,
    ) + 1
  );
}

async function getNextFolderListPosition(
  tx: Pick<typeof prisma, "todoList">,
  folderId: string,
  userId: string,
) {
  const aggregate = await tx.todoList.aggregate({
    where: { folderId, userId },
    _max: { position: true },
  });

  return (aggregate._max.position ?? -1) + 1;
}

export async function createTodoList(name: string) {
  const { id: userId } = await requireUser();

  const list = await prisma.$transaction(async (tx) => {
    const position = await getNextTopLevelSidebarPosition(tx, userId);

    return tx.todoList.create({
      data: {
        name,
        position,
        userId,
      },
    });
  });

  revalidatePath("/");
  return list;
}

export async function createListFolder(name: string) {
  const { id: userId } = await requireUser();

  const folder = await prisma.$transaction(async (tx) => {
    const position = await getNextTopLevelSidebarPosition(tx, userId);

    return tx.listFolder.create({
      data: {
        name,
        position,
        userId,
      },
    });
  });

  revalidatePath("/");
  return folder;
}

export async function renameListFolder(folderId: string, name: string) {
  const { id: userId } = await requireUser();
  await requireOwnedFolder(folderId, userId);

  const folder = await prisma.listFolder.update({
    where: { id: folderId },
    data: { name },
  });

  revalidatePath("/");
  return folder;
}

export async function deleteListFolder(folderId: string) {
  const { id: userId } = await requireUser();
  await requireOwnedFolder(folderId, userId);

  await prisma.$transaction(async (tx) => {
    const lists = await tx.todoList.findMany({
      where: { folderId, userId },
      select: { id: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });

    let nextPosition = await getNextTopLevelSidebarPosition(tx, userId);

    for (const list of lists) {
      await tx.todoList.update({
        where: { id: list.id },
        data: {
          folderId: null,
          position: nextPosition,
        },
      });
      nextPosition += 1;
    }

    await tx.listFolder.delete({
      where: { id: folderId },
    });
  });

  revalidatePath("/");
}

export async function moveListToFolder(listId: string, folderId: string | null) {
  const { id: userId } = await requireUser();
  await requireOwnedList(listId, userId);
  if (folderId) {
    await requireOwnedFolder(folderId, userId);
  }

  await prisma.$transaction(async (tx) => {
    const position = folderId
      ? await getNextFolderListPosition(tx, folderId, userId)
      : await getNextTopLevelSidebarPosition(tx, userId);

    await tx.todoList.update({
      where: { id: listId },
      data: {
        folderId,
        position,
      },
    });
  });

  revalidatePath("/");
}

export async function reorderLabels(labelIds: string[]) {
  const { id: userId } = await requireUser();

  const labels = await prisma.tag.findMany({
    where: { category: LABEL_CATEGORY, userId },
    select: { id: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });

  const validIds = new Set(labels.map((label) => label.id));
  const seen = new Set<string>();
  const orderedIds: string[] = [];

  for (const id of labelIds) {
    if (!validIds.has(id) || seen.has(id)) continue;
    orderedIds.push(id);
    seen.add(id);
  }

  for (const label of labels) {
    if (!seen.has(label.id)) {
      orderedIds.push(label.id);
      seen.add(label.id);
    }
  }

  if (orderedIds.length !== labels.length) {
    throw new Error("Invalid label order payload");
  }

  await prisma.$transaction(
    orderedIds.map((id, position) =>
      prisma.tag.update({
        where: { id },
        data: { position },
      }),
    ),
  );

  revalidatePath("/");
}

export async function reorderTodoLists(listIds: string[]) {
  const { id: userId } = await requireUser();

  const lists = await prisma.todoList.findMany({
    where: { folderId: null, userId },
    select: { id: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });

  const validIds = new Set(lists.map((list) => list.id));
  const seen = new Set<string>();
  const orderedIds: string[] = [];

  for (const id of listIds) {
    if (!validIds.has(id) || seen.has(id)) continue;
    orderedIds.push(id);
    seen.add(id);
  }

  for (const list of lists) {
    if (!seen.has(list.id)) {
      orderedIds.push(list.id);
      seen.add(list.id);
    }
  }

  if (orderedIds.length !== lists.length) {
    throw new Error("Invalid list order payload");
  }

  await prisma.$transaction(
    orderedIds.map((id, position) =>
      prisma.todoList.update({
        where: { id },
        data: { position },
      }),
    ),
  );

  revalidatePath("/");
}

export async function reorderSidebarTopLevel(
  listPositions: Array<{ id: string; position: number }>,
  folderPositions: Array<{ id: string; position: number }>,
) {
  const { id: userId } = await requireUser();

  const [lists, folders] = await Promise.all([
    prisma.todoList.findMany({
      where: { id: { in: listPositions.map((item) => item.id) }, userId },
      select: { id: true },
    }),
    prisma.listFolder.findMany({
      where: { id: { in: folderPositions.map((item) => item.id) }, userId },
      select: { id: true },
    }),
  ]);

  const validListIds = new Set(lists.map((list) => list.id));
  const validFolderIds = new Set(folders.map((folder) => folder.id));

  if (
    listPositions.some((item) => !validListIds.has(item.id)) ||
    folderPositions.some((item) => !validFolderIds.has(item.id))
  ) {
    throw new Error("Invalid sidebar order payload");
  }

  await prisma.$transaction([
    ...listPositions.map(({ id, position }) =>
      prisma.todoList.update({
        where: { id },
        data: { position },
      }),
    ),
    ...folderPositions.map(({ id, position }) =>
      prisma.listFolder.update({
        where: { id },
        data: { position },
      }),
    ),
  ]);

  revalidatePath("/");
}

export async function createTask(
  listId: string,
  name: string,
  dueDate?: string | null,
  options?: { isNote?: boolean; allowEmptyName?: boolean },
) {
  const { id: userId } = await requireUser();
  await requireOwnedList(listId, userId);

  const trimmedName = name.trim();
  if (!trimmedName && !options?.allowEmptyName) {
    throw new Error("Task name is required");
  }

  const isNote = await resolveCreateTaskIsNote(listId, userId, options?.isNote);

  const task = await prisma.$transaction(async (tx) => {
    await tx.task.updateMany({
      where: { listId, userId },
      data: { position: { increment: 1 } },
    });

    return tx.task.create({
      data: {
        listId,
        name: trimmedName,
        position: 0,
        important: false,
        isNote,
        dueDate: dueDate ? new Date(`${dueDate}T12:00:00`) : null,
        userId,
      },
    });
  });

  revalidatePath("/");
  return task;
}

export async function moveTaskToList(taskId: string, targetListId: string) {
  const { id: userId } = await requireUser();
  await requireOwnedList(targetListId, userId);

  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { listId: true, parentId: true },
  });

  if (!task || task.listId === targetListId) {
    return;
  }

  const sourceListId = task.listId;
  const childIds = task.parentId
    ? []
    : (
        await prisma.task.findMany({
          where: { parentId: taskId, deletedAt: null, userId },
          select: { id: true },
        })
      ).map((child) => child.id);
  const movingIds = [taskId, ...childIds];

  await prisma.$transaction(async (tx) => {
    await tx.task.updateMany({
      where: { listId: targetListId, userId },
      data: { position: { increment: movingIds.length } },
    });

    await Promise.all(
      movingIds.map((id, position) =>
        tx.task.update({
          where: { id },
          data: {
            listId: targetListId,
            position,
            ...(id === taskId && task.parentId ? { parentId: null } : {}),
          },
        }),
      ),
    );

    const sourceTasks = await tx.task.findMany({
      where: { listId: sourceListId, userId },
      select: { id: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });

    await Promise.all(
      sourceTasks.map((sourceTask, position) =>
        tx.task.update({
          where: { id: sourceTask.id },
          data: { position },
        }),
      ),
    );
  });

  await stampTaskFields(movingIds, ["listId", "position"]);
  if (task.parentId) await stampTaskFields(taskId, ["parentId"]);
}

export type TaskParentUpdate = {
  taskId: string;
  parentId: string | null;
};

export async function reorderTasks(
  listId: string,
  taskIds: string[],
  parentUpdates: TaskParentUpdate[] = [],
) {
  const { id: userId } = await requireUser();
  await requireOwnedList(listId, userId);

  const tasks = await prisma.task.findMany({
    where: { listId, deletedAt: null, userId },
    select: { id: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });

  const validIds = new Set(tasks.map((task) => task.id));
  const seen = new Set<string>();
  const orderedIds: string[] = [];

  for (const id of taskIds) {
    if (!validIds.has(id) || seen.has(id)) continue;
    orderedIds.push(id);
    seen.add(id);
  }

  for (const task of tasks) {
    if (!seen.has(task.id)) {
      orderedIds.push(task.id);
      seen.add(task.id);
    }
  }

  if (orderedIds.length !== tasks.length) {
    throw new Error("Invalid task order payload");
  }

  const validParentUpdates = parentUpdates.filter((update) =>
    validIds.has(update.taskId),
  );

  for (const update of validParentUpdates) {
    if (!update.parentId) continue;

    if (!validIds.has(update.parentId)) {
      throw new Error("Invalid parent task");
    }

    if (update.parentId === update.taskId) {
      throw new Error("Task cannot be its own parent");
    }

    const parentTask = await prisma.task.findFirst({
      where: { id: update.parentId, userId },
      select: { parentId: true },
    });

    if (parentTask?.parentId) {
      throw new Error("Nested subtasks are not supported");
    }
  }

  await prisma.$transaction([
    ...orderedIds.map((id, position) =>
      prisma.task.update({
        where: { id },
        data: { position },
      }),
    ),
    ...validParentUpdates.map(({ taskId, parentId }) =>
      prisma.task.update({
        where: { id: taskId },
        data: { parentId },
      }),
    ),
  ]);

  revalidatePath("/");
}

export async function toggleTask(taskId: string, completed: boolean) {
  const { id: userId } = await requireUser();

  if (!completed) {
    const existing = await prisma.task.findFirst({
      where: { id: taskId, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Task not found");
    }

    await prisma.task.update({
      where: { id: taskId },
      data: { completed: false },
    });
    await stampTaskFields(taskId, ["completed"]);
    revalidatePath("/");
    return { id: taskId, completed: false as const };
  }

  const existing = await prisma.task.findFirst({
    where: { id: taskId, userId },
    include: {
      tags: {
        select: { tagId: true },
      },
    },
  });

  if (!existing) {
    throw new Error("Task not found");
  }

  if (isTaskTitleAndDetailsEmpty(existing.name, existing.details)) {
    const permanentDeleteIds = await collectPermanentDeleteIds(userId, taskId, {
      archivedChildrenOnly: false,
    });
    await permanentlyDeleteTaskIds(userId, permanentDeleteIds);
    revalidatePath("/");
    return { id: taskId, deleted: true as const };
  }

  const recurrence = parseRecurrenceRule(existing.recurrenceRule);
  const spawnedTask = await prisma.$transaction(async (tx) => {
    await tx.task.update({
      where: { id: taskId },
      data: { completed: true },
    });

    if (!recurrence || !existing.dueDate || existing.parentId) {
      return null;
    }

    const nextDueDate = advanceDueDate(existing.dueDate, recurrence);

    await tx.task.updateMany({
      where: { listId: existing.listId, userId },
      data: { position: { increment: 1 } },
    });

    const created = await tx.task.create({
      data: {
        listId: existing.listId,
        name: existing.name,
        details: existing.details,
        position: 0,
        dueDate: nextDueDate,
        dueTimeMinutes: existing.dueTimeMinutes,
        dueDurationMinutes: existing.dueDurationMinutes,
        dueTimeZone: existing.dueTimeZone,
        calendarColor: existing.calendarColor,
        important: existing.important,
        recurrenceRule: existing.recurrenceRule,
        recurrenceAnchor: existing.recurrenceAnchor ?? existing.dueDate,
        userId,
      },
      select: {
        id: true,
        listId: true,
        name: true,
        dueDate: true,
        dueTimeMinutes: true,
        dueDurationMinutes: true,
        dueTimeZone: true,
        calendarColor: true,
        important: true,
        pinned: true,
        parentId: true,
        recurrenceRule: true,
        recurrenceAnchor: true,
      },
    });

    if (existing.tags.length > 0) {
      await tx.taskTag.createMany({
        data: existing.tags.map((entry) => ({
          taskId: created.id,
          tagId: entry.tagId,
        })),
        skipDuplicates: true,
      });
    }

    return created;
  });

  await stampTaskFields(taskId, ["completed"]);
  revalidatePath("/");

  return {
    id: taskId,
    completed: true as const,
    spawnedTask: spawnedTask
      ? {
          id: spawnedTask.id,
          listId: spawnedTask.listId,
          name: spawnedTask.name,
          dueDate: spawnedTask.dueDate ? spawnedTask.dueDate.toISOString() : null,
          dueTimeMinutes: spawnedTask.dueTimeMinutes,
          dueDurationMinutes: spawnedTask.dueDurationMinutes,
          dueTimeZone: normalizeDueTimeZone(spawnedTask.dueTimeZone),
          calendarColor: spawnedTask.calendarColor,
          important: spawnedTask.important,
          pinned: spawnedTask.pinned,
          parentId: spawnedTask.parentId,
          recurrenceRule: spawnedTask.recurrenceRule,
          recurrenceAnchor: spawnedTask.recurrenceAnchor
            ? spawnedTask.recurrenceAnchor.toISOString()
            : null,
        }
      : undefined,
  };
}

export type ArchivedTaskBase = {
  id: string;
  name: string;
  isNote: boolean;
  listId: string;
  listName: string;
  deletedAt: string;
};

export type ArchivedTaskItem = ArchivedTaskBase & {
  /** Bytes reclaimed on permanent delete (DB rows, versions, and uploads). */
  storageBytes: number;
};

const archivedTaskSelect = {
  id: true,
  name: true,
  isNote: true,
  deletedAt: true,
  parentId: true,
  list: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

async function resolvePermanentDeleteTaskIds(
  userId: string,
  task: { id: string; parentId: string | null },
) {
  if (task.parentId) return [task.id];

  const childIds = (
    await prisma.task.findMany({
      where: { parentId: task.id, deletedAt: { not: null }, userId },
      select: { id: true },
    })
  ).map((child) => child.id);

  return [task.id, ...childIds];
}

export type StorageManagedTaskLifecycle = "active" | "completed" | "archived";

export type StorageManagedTask = {
  id: string;
  name: string;
  isNote: boolean;
  listId: string;
  listName: string;
  parentId: null;
  completed: boolean;
  deletedAt: string | null;
  /** ISO timestamp for recent sort. */
  sortTimestamp: string;
};

const storageManagedTaskSelect = {
  id: true,
  name: true,
  isNote: true,
  parentId: true,
  completed: true,
  deletedAt: true,
  updatedAt: true,
  list: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

function mapStorageManagedTask(
  task: {
    id: string;
    name: string;
    isNote: boolean;
    parentId: string | null;
    completed: boolean;
    deletedAt: Date | null;
    updatedAt: Date;
    list: { id: string; name: string };
  },
): StorageManagedTask | null {
  if (task.parentId !== null) return null;

  const sortTimestamp = task.deletedAt
    ? task.deletedAt.toISOString()
    : task.updatedAt.toISOString();

  return {
    id: task.id,
    name: task.name,
    isNote: task.isNote,
    listId: task.list.id,
    listName: task.list.name,
    parentId: null,
    completed: task.completed,
    deletedAt: task.deletedAt ? task.deletedAt.toISOString() : null,
    sortTimestamp,
  };
}

export async function listStorageManagedTasks(
  lifecycle: StorageManagedTaskLifecycle,
): Promise<StorageManagedTask[]> {
  const { id: userId } = await requireUser();

  const lifecycleWhere =
    lifecycle === "active"
      ? { deletedAt: null, completed: false }
      : lifecycle === "completed"
        ? { deletedAt: null, completed: true }
        : { deletedAt: { not: null } };

  const tasks = await prisma.task.findMany({
    where: {
      userId,
      parentId: null,
      ...lifecycleWhere,
    },
    orderBy:
      lifecycle === "archived"
        ? [{ deletedAt: "desc" }, { name: "asc" }]
        : [{ updatedAt: "desc" }, { name: "asc" }],
    select: storageManagedTaskSelect,
  });

  return tasks
    .map((task) => mapStorageManagedTask(task))
    .filter((item): item is StorageManagedTask => item !== null);
}

type StorageRootTaskRef = { id: string; parentId: string | null };

async function storageTaskIdsForRoot(
  userId: string,
  task: StorageRootTaskRef,
  includeArchivedChildren: boolean,
) {
  if (task.parentId) return [task.id];

  const childIds = (
    await prisma.task.findMany({
      where: {
        parentId: task.id,
        userId,
        ...(includeArchivedChildren
          ? { deletedAt: { not: null } }
          : { deletedAt: null }),
      },
      select: { id: true },
    })
  ).map((child) => child.id);

  return [task.id, ...childIds];
}

export async function getTasksStorageBytes(
  tasks: StorageRootTaskRef[],
  options?: { includeArchivedChildren?: boolean },
): Promise<Record<string, number>> {
  if (tasks.length === 0) return {};

  const { id: userId } = await requireUser();
  const includeArchivedChildren = options?.includeArchivedChildren ?? false;
  const unique = new Map(tasks.map((task) => [task.id, task] as const));

  const entries = await Promise.all(
    [...unique.values()].map(async (task) => {
      await requireOwnedTask(task.id, userId);
      const storageTaskIds = await storageTaskIdsForRoot(
        userId,
        task,
        includeArchivedChildren,
      );
      const storageBytes = await getTaskStoredBytes(storageTaskIds);
      return [task.id, storageBytes] as const;
    }),
  );

  return Object.fromEntries(entries);
}

export async function getCompletedTasksStorageBytes(
  tasks: StorageRootTaskRef[],
): Promise<Record<string, number>> {
  return getTasksStorageBytes(tasks, { includeArchivedChildren: false });
}

async function attachArchivedTaskStorageBytes(
  userId: string,
  items: ArchivedTaskBase[],
  records: { id: string; parentId: string | null }[],
): Promise<ArchivedTaskItem[]> {
  const parentIdByTaskId = new Map(
    records.map((record) => [record.id, record.parentId] as const),
  );

  return Promise.all(
    items.map(async (item) => {
      const parentId = parentIdByTaskId.get(item.id) ?? null;
      const deleteIds = await resolvePermanentDeleteTaskIds(userId, {
        id: item.id,
        parentId,
      });
      const storageBytes = await getTaskStoredBytes(deleteIds);
      return { ...item, storageBytes };
    }),
  );
}

function mapArchivedTaskRecord(
  task: {
    id: string;
    name: string;
    isNote: boolean;
    deletedAt: Date | null;
    parentId: string | null;
    list: {
      id: string;
      name: string;
    };
  },
  deletedBatchIds?: Set<string>,
): ArchivedTaskBase | null {
  if (!task.deletedAt) return null;
  if (
    task.parentId &&
    deletedBatchIds?.has(task.parentId) === true
  ) {
    return null;
  }

  return {
    id: task.id,
    name: task.name,
    isNote: task.isNote,
    listId: task.list.id,
    listName: task.list.name,
    deletedAt: task.deletedAt.toISOString(),
  };
}

export async function deleteTask(
  taskId: string,
): Promise<ArchivedTaskItem[]> {
  const { id: userId } = await requireUser();
  await requireOwnedTask(taskId, userId);

  const existing = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { id: true, name: true, details: true },
  });

  if (
    existing &&
    isTaskTitleAndDetailsEmpty(existing.name, existing.details)
  ) {
    const permanentDeleteIds = await collectPermanentDeleteIds(userId, taskId, {
      archivedChildrenOnly: false,
    });
    await permanentlyDeleteTaskIds(userId, permanentDeleteIds);
    revalidatePath("/");
    return [];
  }

  const childIds = (
    await prisma.task.findMany({
      where: { parentId: taskId, deletedAt: null, userId },
      select: { id: true },
    })
  ).map((child) => child.id);
  const idsToDelete = [taskId, ...childIds];
  const deletedAt = new Date();
  const deletedBatchIds = new Set(idsToDelete);

  await prisma.task.updateMany({
    where: { id: { in: idsToDelete }, deletedAt: null, userId },
    data: { deletedAt },
  });

  await stampTaskFields(idsToDelete, ["deletedAt"], deletedAt.getTime());

  const archivedTasks = await prisma.task.findMany({
    where: { id: { in: idsToDelete }, userId },
    select: archivedTaskSelect,
  });

  revalidatePath("/");

  const mapped = archivedTasks
    .map((task) => mapArchivedTaskRecord(task, deletedBatchIds))
    .filter((item): item is ArchivedTaskBase => item !== null)
    .sort((left, right) => right.deletedAt.localeCompare(left.deletedAt));

  return attachArchivedTaskStorageBytes(userId, mapped, archivedTasks);
}

export type RestoredTaskItem = {
  id: string;
  name: string;
  completed: boolean;
  details: string;
  hasDetails: boolean;
  dueDate: string | null;
  dueTimeMinutes: number | null;
  dueDurationMinutes: number | null;
  dueTimeZone: string;
  calendarColor: string | null;
  recurrenceRule: string | null;
  priority: number | null;
  pinned: boolean;
  important: boolean;
  isNote: boolean;
  parentId: string | null;
  labels: { id: string; label: string; color?: string | null }[];
  listId: string;
};

async function mapRestoredTaskRecord(task: {
  id: string;
  name: string;
  completed: boolean;
  details: string;
  dueDate: Date | null;
  dueTimeMinutes: number | null;
  dueDurationMinutes: number | null;
  dueTimeZone: string;
  calendarColor: string | null;
  recurrenceRule: string | null;
  pinned: boolean;
  important: boolean;
  isNote: boolean;
  parentId: string | null;
  listId: string;
  tags: Array<{
    tag: {
      id: string;
      label: string;
      color: string | null;
      category: string;
      level: number | null;
    };
  }>;
}): Promise<RestoredTaskItem> {
  const hasDetails = taskDetailsHasContent(task.details);

  return {
    id: task.id,
    name: task.name,
    completed: task.completed,
    details: "",
    hasDetails,
    dueDate: task.dueDate ? task.dueDate.toISOString() : null,
    dueTimeMinutes: task.dueTimeMinutes,
    dueDurationMinutes: task.dueDurationMinutes,
    dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
    calendarColor: task.calendarColor ?? null,
    recurrenceRule: task.recurrenceRule ?? null,
    priority: getPriorityFromTaskTags(task.tags),
    pinned: Boolean(task.pinned),
    important: Boolean(task.important),
    isNote: Boolean(task.isNote),
    parentId: task.parentId ?? null,
    labels: getLabelsFromTaskTags(task.tags),
    listId: task.listId,
  };
}

const restoredTaskSelect = {
  id: true,
  name: true,
  completed: true,
  details: true,
  dueDate: true,
  dueTimeMinutes: true,
  dueDurationMinutes: true,
  dueTimeZone: true,
  calendarColor: true,
  recurrenceRule: true,
  pinned: true,
  important: true,
  isNote: true,
  parentId: true,
  listId: true,
  kanbanColumnId: true,
  tags: {
    include: {
      tag: {
        select: {
          id: true,
          label: true,
          color: true,
          category: true,
          level: true,
        },
      },
    },
  },
} as const;

export type DuplicateTaskResult = {
  id: string;
  name: string;
  completed: boolean;
  details: string;
  dueDate: string | null;
  dueTimeMinutes: number | null;
  dueDurationMinutes: number | null;
  dueTimeZone: string;
  calendarColor: string | null;
  recurrenceRule: string | null;
  priority: number | null;
  pinned: boolean;
  important: boolean;
  isNote: boolean;
  parentId: string | null;
  listId: string;
  kanbanColumnId: string | null;
  labels: { id: string; label: string; color?: string | null }[];
};

export async function duplicateTask(
  taskId: string,
): Promise<DuplicateTaskResult> {
  const { id: userId } = await requireUser();

  const existing = await prisma.task.findFirst({
    where: { id: taskId, deletedAt: null, userId },
    select: {
      name: true,
      details: true,
      detailsDoc: true,
      detailsText: true,
      schemaVersion: true,
      dueDate: true,
      dueTimeMinutes: true,
      dueDurationMinutes: true,
      dueTimeZone: true,
      calendarColor: true,
      recurrenceRule: true,
      recurrenceAnchor: true,
      pinned: true,
      important: true,
      isNote: true,
      parentId: true,
      listId: true,
      kanbanColumnId: true,
      tags: { select: { tagId: true } },
    },
  });

  if (!existing) {
    throw new Error("Task not found");
  }

  const duplicatedId = await prisma.$transaction(async (tx) => {
    await tx.task.updateMany({
      where: { listId: existing.listId, deletedAt: null, userId },
      data: { position: { increment: 1 } },
    });

    const created = await tx.task.create({
      data: {
        listId: existing.listId,
        name: existing.name,
        details: existing.details,
        detailsDoc: existing.detailsDoc ?? undefined,
        detailsText: existing.detailsText,
        schemaVersion: existing.schemaVersion,
        dueDate: existing.dueDate,
        dueTimeMinutes: existing.dueTimeMinutes,
        dueDurationMinutes: existing.dueDurationMinutes,
        dueTimeZone: existing.dueTimeZone,
        calendarColor: existing.calendarColor,
        recurrenceRule: existing.recurrenceRule,
        recurrenceAnchor: existing.recurrenceAnchor,
        pinned: existing.pinned,
        important: existing.important,
        isNote: existing.isNote,
        parentId: existing.parentId,
        kanbanColumnId: existing.kanbanColumnId,
        position: 0,
        completed: false,
        userId,
      },
      select: restoredTaskSelect,
    });

    if (existing.tags.length > 0) {
      await tx.taskTag.createMany({
        data: existing.tags.map((entry) => ({
          taskId: created.id,
          tagId: entry.tagId,
        })),
        skipDuplicates: true,
      });
    }

    return created.id;
  });

  const duplicated = await prisma.task.findUniqueOrThrow({
    where: { id: duplicatedId },
    select: restoredTaskSelect,
  });

  revalidatePath("/");

  return {
    id: duplicated.id,
    name: duplicated.name,
    completed: duplicated.completed,
    details: duplicated.details,
    dueDate: duplicated.dueDate ? duplicated.dueDate.toISOString() : null,
    dueTimeMinutes: duplicated.dueTimeMinutes,
    dueDurationMinutes: duplicated.dueDurationMinutes,
    dueTimeZone: normalizeDueTimeZone(duplicated.dueTimeZone),
    calendarColor: duplicated.calendarColor ?? null,
    recurrenceRule: duplicated.recurrenceRule ?? null,
    priority: getPriorityFromTaskTags(duplicated.tags),
    pinned: Boolean(duplicated.pinned),
    important: Boolean(duplicated.important),
    isNote: Boolean(duplicated.isNote),
    parentId: duplicated.parentId ?? null,
    listId: duplicated.listId,
    kanbanColumnId: duplicated.kanbanColumnId ?? null,
    labels: getLabelsFromTaskTags(duplicated.tags),
  };
}

export async function getArchivedTasks(): Promise<ArchivedTaskItem[]> {
  const { id: userId } = await requireUser();

  const tasks = await prisma.task.findMany({
    where: {
      deletedAt: { not: null },
      userId,
      OR: [{ parentId: null }, { parent: { deletedAt: null } }],
    },
    orderBy: [{ deletedAt: "desc" }, { name: "asc" }],
    select: archivedTaskSelect,
  });

  const mapped = tasks
    .map((task) => mapArchivedTaskRecord(task))
    .filter((item): item is ArchivedTaskBase => item !== null);

  return attachArchivedTaskStorageBytes(userId, mapped, tasks);
}

export async function restoreArchivedTask(
  taskId: string,
): Promise<RestoredTaskItem[]> {
  const { id: userId } = await requireUser();

  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { id: true, parentId: true, deletedAt: true },
  });

  if (!task?.deletedAt) {
    throw new Error("Archived task not found");
  }

  const childIds = task.parentId
    ? []
    : (
        await prisma.task.findMany({
          where: { parentId: taskId, deletedAt: { not: null }, userId },
          select: { id: true },
        })
      ).map((child) => child.id);
  const idsToRestore = [taskId, ...childIds];

  await prisma.task.updateMany({
    where: { id: { in: idsToRestore }, userId },
    data: { deletedAt: null },
  });

  const restoredTasks = await prisma.task.findMany({
    where: { id: { in: idsToRestore }, userId },
    select: restoredTaskSelect,
  });

  revalidatePath("/");

  return Promise.all(restoredTasks.map((item) => mapRestoredTaskRecord(item)));
}

async function collectPermanentDeleteIds(
  userId: string,
  taskId: string,
  options: { archivedChildrenOnly: boolean },
): Promise<string[]> {
  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { id: true, parentId: true },
  });

  if (!task) return [];

  const childIds = task.parentId
    ? []
    : (
        await prisma.task.findMany({
          where: {
            parentId: taskId,
            userId,
            ...(options.archivedChildrenOnly
              ? { deletedAt: { not: null } }
              : {}),
          },
          select: { id: true },
        })
      ).map((child) => child.id);

  return [taskId, ...childIds];
}

async function permanentlyDeleteTaskIds(userId: string, taskIds: string[]) {
  const uniqueIds = [...new Set(taskIds)];
  if (uniqueIds.length === 0) return;

  await prisma.task.deleteMany({
    where: { id: { in: uniqueIds }, userId },
  });

  await Promise.all(uniqueIds.map((id) => deleteAllTaskUploadArtifacts(id)));
}

/** Removes completed and archived items that have no title and no description. */
export async function purgeEmptyCompletedAndArchivedTasks(): Promise<string[]> {
  const { id: userId } = await requireUser();

  const candidates = await prisma.task.findMany({
    where: {
      userId,
      OR: [{ completed: true }, { deletedAt: { not: null } }],
    },
    select: { id: true, name: true, details: true },
  });

  const emptyRoots = candidates
    .filter((task) => isTaskTitleAndDetailsEmpty(task.name, task.details))
    .map((task) => task.id);

  if (emptyRoots.length === 0) {
    return [];
  }

  const idsToDelete = new Set<string>();
  for (const taskId of emptyRoots) {
    for (const id of await collectPermanentDeleteIds(userId, taskId, {
      archivedChildrenOnly: false,
    })) {
      idsToDelete.add(id);
    }
  }

  await permanentlyDeleteTaskIds(userId, [...idsToDelete]);
  revalidatePath("/");

  return [...idsToDelete];
}

export async function permanentlyDeleteArchivedTask(taskId: string) {
  const { id: userId } = await requireUser();

  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { id: true, parentId: true, deletedAt: true },
  });

  if (!task?.deletedAt) {
    throw new Error("Archived task not found");
  }

  const idsToDelete = await collectPermanentDeleteIds(userId, taskId, {
    archivedChildrenOnly: true,
  });

  await permanentlyDeleteTaskIds(userId, idsToDelete);

  revalidatePath("/");
}

/** Permanent delete for any owned task (active, completed, or archived). */
export async function permanentlyDeleteOwnedTask(taskId: string): Promise<string[]> {
  const { id: userId } = await requireUser();

  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { id: true, parentId: true, deletedAt: true },
  });

  if (!task) {
    throw new Error("Task not found");
  }

  const idsToDelete = await collectPermanentDeleteIds(userId, taskId, {
    archivedChildrenOnly: Boolean(task.deletedAt),
  });

  await permanentlyDeleteTaskIds(userId, idsToDelete);
  revalidatePath("/");

  return idsToDelete;
}

export async function createSubtask(
  parentId: string,
  name: string,
): Promise<{ id: string; name: string; listId: string; parentId: string }> {
  const { id: userId } = await requireUser();

  const trimmed = name.trim();

  const parent = await prisma.task.findFirst({
    where: { id: parentId, userId },
    select: { id: true, listId: true, parentId: true },
  });

  if (!parent) {
    throw new Error("Parent task not found");
  }

  if (parent.parentId) {
    throw new Error("Subtasks cannot have nested subtasks");
  }

  const task = await prisma.$transaction(async (tx) => {
    const siblingCount = await tx.task.count({
      where: { parentId },
    });

    return tx.task.create({
      data: {
        listId: parent.listId,
        parentId,
        name: trimmed,
        position: siblingCount,
        important: false,
        userId,
      },
      select: {
        id: true,
        name: true,
        listId: true,
        parentId: true,
      },
    });
  });

  revalidatePath("/");
  return {
    id: task.id,
    name: task.name,
    listId: task.listId,
    parentId: task.parentId!,
  };
}
