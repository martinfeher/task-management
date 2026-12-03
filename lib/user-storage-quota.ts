import { prisma } from "@/lib/prisma";
import { getTaskStoredBytes } from "@/lib/task-storage-size";

/** Per-account storage cap (adjustable when hosting limits are known). */
export const USER_STORAGE_QUOTA_BYTES = 4 * 1024 * 1024 * 1024;

export class UserStorageQuotaError extends Error {
  constructor() {
    super(
      "Storage limit reached (4 GB per account). Delete files or tasks to free space.",
    );
    this.name = "UserStorageQuotaError";
  }
}

export async function getUserStorageUsageBytes(userId: string) {
  const tasks = await prisma.task.findMany({
    where: { userId },
    select: { id: true },
  });
  if (tasks.length === 0) return 0;
  return getTaskStoredBytes(tasks.map((task) => task.id));
}

export async function assertUserStorageHeadroom(
  userId: string,
  additionalBytes: number,
) {
  if (!Number.isFinite(additionalBytes) || additionalBytes <= 0) return;

  const used = await getUserStorageUsageBytes(userId);
  if (used + additionalBytes > USER_STORAGE_QUOTA_BYTES) {
    throw new UserStorageQuotaError();
  }
}

export async function getUserStorageQuotaStatus(userId: string) {
  const usedBytes = await getUserStorageUsageBytes(userId);
  const quotaBytes = USER_STORAGE_QUOTA_BYTES;
  return {
    usedBytes,
    quotaBytes,
    remainingBytes: Math.max(0, quotaBytes - usedBytes),
    hasHeadroom: usedBytes < quotaBytes,
  };
}

export function userHasStorageHeadroom(
  status: Awaited<ReturnType<typeof getUserStorageQuotaStatus>>,
  additionalBytes = 0,
) {
  return status.usedBytes + Math.max(0, additionalBytes) <= status.quotaBytes;
}