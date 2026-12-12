import { jsonWithCors, optionsWithCors } from "@/lib/api-cors";
import { requireUser, UnauthorizedError } from "@/lib/require-user";
import { decodePullCursor, loadSyncTaskPage, loadSyncTasks } from "@/lib/sync-apply";

const MAX_PULL_LIMIT = 1000;

/**
 * Tasks changed since `since` (ISO time), including deleted ones as
 * tombstones. Without `since`, returns every live task for the first sync.
 *
 * Paging is opt-in: pass `limit` (1–1000) to get at most that many tasks plus
 * `hasMore` and `nextCursor`; send `cursor` back with the same `since` for the
 * next page. Without `limit` everything is returned at once, as older app
 * builds expect.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const sinceParam = params.get("since");
  const since = sinceParam ? new Date(sinceParam) : null;
  if (since && Number.isNaN(since.getTime())) {
    return jsonWithCors({ error: "since must be an ISO date" }, { status: 400 });
  }

  const limitParam = params.get("limit");
  const limit = limitParam === null ? null : Number(limitParam);
  if (limit !== null && (!Number.isInteger(limit) || limit < 1 || limit > MAX_PULL_LIMIT)) {
    return jsonWithCors({ error: `limit must be an integer from 1 to ${MAX_PULL_LIMIT}` }, { status: 400 });
  }

  const cursorParam = params.get("cursor");
  const cursor = cursorParam ? decodePullCursor(cursorParam) : null;
  if (cursorParam && (!cursor || limit === null)) {
    return jsonWithCors({ error: "cursor must come from nextCursor and needs limit" }, { status: 400 });
  }

  try {
    const { id: userId } = await requireUser();
    // Captured before the query so nothing committed during it is skipped next time.
    const serverNow = new Date();
    const where = since ? { userId, updatedAt: { gt: since } } : { userId, deletedAt: null };

    if (limit === null) {
      const tasks = await loadSyncTasks(where);
      return jsonWithCors({ serverNow: serverNow.toISOString(), tasks });
    }

    const page = await loadSyncTaskPage(where, cursor, limit);
    return jsonWithCors({ serverNow: serverNow.toISOString(), ...page });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return jsonWithCors({ error: "Not signed in" }, { status: 401 });
    }
    console.error("Failed to load sync changes:", error);
    return jsonWithCors({ error: "Failed to load changes" }, { status: 500 });
  }
}

export function OPTIONS() {
  return optionsWithCors();
}
