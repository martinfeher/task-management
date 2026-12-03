"use server";

import { requireUser } from "@/lib/require-user";
import {
  getUserStorageQuotaStatus,
  userHasStorageHeadroom,
} from "@/lib/user-storage-quota";

export async function fetchUserStorageQuotaStatus() {
  const { id: userId } = await requireUser();
  return getUserStorageQuotaStatus(userId);
}

/** Whether the account can store another `additionalBytes` (e.g. a new crop upload). */
export async function fetchUserCanStoreAdditionalBytes(additionalBytes: number) {
  const { id: userId } = await requireUser();
  const status = await getUserStorageQuotaStatus(userId);
  return userHasStorageHeadroom(status, additionalBytes);
}