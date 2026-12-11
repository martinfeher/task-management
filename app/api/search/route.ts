import { prisma } from "@/lib/prisma";
import { jsonWithCors, optionsWithCors } from "@/lib/api-cors";
import {
  extractTaskListPreviewImage,
  taskDetailsHasContent,
  taskDetailsToPlainText,
} from "@/lib/task-details-content";
import { requireUser, UnauthorizedError } from "@/lib/require-user";
import { LABEL_CATEGORY } from "@/lib/task-tags";

function resolveDetailsText(detailsText: string, detailsHtml: string) {
  const trimmed = detailsText.trim();
  if (trimmed) return trimmed;
  return taskDetailsToPlainText(detailsHtml);
}

export async function GET(request: Request) {
  try {
    const { id: userId } = await requireUser();
    const url = new URL(request.url);
    const query = url.searchParams.get("q")?.trim().toLowerCase() ?? "";

    const lists = await prisma.todoList.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        tasks: {
          where: { userId, deletedAt: null },
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            name: true,
            completed: true,
            details: true,
            detailsText: true,
            dueDate: true,
            pinned: true,
            important: true,
            isNote: true,
            parentId: true,
            tags: {
              where: { tag: { category: LABEL_CATEGORY, userId } },
              select: {
                tag: {
                  select: { id: true, label: true, color: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const tasks = lists.flatMap((list) =>
      list.tasks.map((task) => {
        const detailsText = resolveDetailsText(task.detailsText, task.details);
        return {
          id: task.id,
          name: task.name,
          completed: task.completed,
          details: task.details,
          detailsText,
          hasDetails: taskDetailsHasContent(task.details),
          previewImage: extractTaskListPreviewImage(task.details),
          dueDate: task.dueDate ? task.dueDate.toISOString() : null,
          pinned: task.pinned,
          important: task.important,
          isNote: task.isNote,
          parentId: task.parentId,
          listId: list.id,
          listName: list.name,
          labels: task.tags.map((entry) => ({
            id: entry.tag.id,
            label: entry.tag.label,
            color: entry.tag.color,
          })),
        };
      }),
    );

    const filtered =
      query.length === 0
        ? tasks
        : tasks.filter((task) => {
            const nameMatch = task.name.toLowerCase().includes(query);
            const contentMatch = task.detailsText.toLowerCase().includes(query);
            return nameMatch || contentMatch;
          });

    return jsonWithCors({ tasks: filtered });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return jsonWithCors({ error: "Not signed in" }, { status: 401 });
    }
    console.error("Failed to load search tasks:", error);
    return jsonWithCors({ error: "Failed to load search tasks" }, { status: 500 });
  }
}

export async function OPTIONS() {
  return optionsWithCors();
}
