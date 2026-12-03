import { jsonWithCors, optionsWithCors } from "@/lib/api-cors";
import { prisma } from "@/lib/prisma";
import { saveTaskImage } from "@/lib/task-image-storage";
import { requireUser } from "@/lib/require-user";
import {
  assertUserStorageHeadroom,
  UserStorageQuotaError,
} from "@/lib/user-storage-quota";

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { taskId } = await context.params;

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

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return jsonWithCors({ error: "No file provided" }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    await assertUserStorageHeadroom(userId, buffer.byteLength);
    const url = await saveTaskImage(
      taskId,
      buffer,
      file.type || "image/jpeg",
      file.name,
    );
    return jsonWithCors({ url });
  } catch (error) {
    if (error instanceof UserStorageQuotaError) {
      return jsonWithCors({ error: error.message }, { status: 507 });
    }
    const message =
      error instanceof Error ? error.message : "Image upload failed";
    return jsonWithCors({ error: message }, { status: 400 });
  }
}

export function OPTIONS() {
  return optionsWithCors();
}
