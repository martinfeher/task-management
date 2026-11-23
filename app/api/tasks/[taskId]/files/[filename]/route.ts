import { jsonWithCors, optionsWithCors } from "@/lib/api-cors";
import { prisma } from "@/lib/prisma";
import {
  deleteTaskFile,
  extractReferencedPdfFilenames,
} from "@/lib/task-file-storage";
import { getAllTaskVersionDetailsHtml } from "@/lib/task-versions";
import { requireUser } from "@/lib/require-user";

type RouteContext = {
  params: Promise<{ taskId: string; filename: string }>;
};

async function isTaskFileReferenced(taskId: string, filename: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { details: true },
  });

  if (!task) {
    return false;
  }

  const referenced = extractReferencedPdfFilenames(taskId, task.details);
  if (referenced.has(filename)) {
    return true;
  }

  const versionDetails = await getAllTaskVersionDetailsHtml(taskId);
  for (const details of versionDetails) {
    const versionReferenced = extractReferencedPdfFilenames(taskId, details);
    if (versionReferenced.has(filename)) {
      return true;
    }
  }

  return false;
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { taskId, filename } = await context.params;

  let userId: string;
  try {
    ({ id: userId } = await requireUser());
  } catch {
    return jsonWithCors({ error: "Not signed in" }, { status: 401 });
  }

  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    select: { id: true },
  });

  if (!task) {
    return jsonWithCors({ error: "Task not found" }, { status: 404 });
  }

  try {
    if (await isTaskFileReferenced(taskId, filename)) {
      return jsonWithCors(
        { error: "File is still referenced in task content" },
        { status: 409 },
      );
    }

    await deleteTaskFile(taskId, filename);
    return jsonWithCors({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete file";
    return jsonWithCors({ error: message }, { status: 400 });
  }
}

export function OPTIONS() {
  return optionsWithCors();
}