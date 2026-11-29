import { prisma } from "@/lib/prisma";

export const LAST_SEARCH_QUERY_KEY = "search.lastQuery";
export const RECENT_SEARCH_QUERIES_KEY = "search.recentQueries";
const MAX_RECENT_SEARCH_QUERIES = 4;
/** Short phrase history — do not record single-character queries. */
export const MIN_RECENT_SEARCH_QUERY_LENGTH = 2;

export async function getLastSearchQuery(userId: string) {
  const setting = await prisma.appSetting.findUnique({
    where: { userId_key: { userId, key: LAST_SEARCH_QUERY_KEY } },
    select: { value: true },
  });

  return setting?.value ?? "";
}

export async function setLastSearchQuery(userId: string, query: string) {
  await prisma.appSetting.upsert({
    where: { userId_key: { userId, key: LAST_SEARCH_QUERY_KEY } },
    create: { userId, key: LAST_SEARCH_QUERY_KEY, value: query },
    update: { value: query },
  });
}

function parseRecentSearchQueriesValue(raw: string | undefined | null): string[] {
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, MAX_RECENT_SEARCH_QUERIES);
  } catch {
    return [];
  }
}

export async function getRecentSearchQueries(userId: string) {
  const setting = await prisma.appSetting.findUnique({
    where: { userId_key: { userId, key: RECENT_SEARCH_QUERIES_KEY } },
    select: { value: true },
  });

  return parseRecentSearchQueriesValue(setting?.value);
}

export async function pushRecentSearchQuery(userId: string, query: string) {
  const trimmed = query.trim();
  if (trimmed.length < MIN_RECENT_SEARCH_QUERY_LENGTH) return;

  const recent = await getRecentSearchQueries(userId);
  const next = [
    trimmed,
    ...recent.filter((item) => item !== trimmed),
  ].slice(0, MAX_RECENT_SEARCH_QUERIES);

  await prisma.appSetting.upsert({
    where: { userId_key: { userId, key: RECENT_SEARCH_QUERIES_KEY } },
    create: {
      userId,
      key: RECENT_SEARCH_QUERIES_KEY,
      value: JSON.stringify(next),
    },
    update: { value: JSON.stringify(next) },
  });
}
