const MAX_RECENT_SEARCH_QUERIES = 4;
export const MIN_RECENT_SEARCH_QUERY_LENGTH = 2;

function parseRecentQueries(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, MAX_RECENT_SEARCH_QUERIES);
}

export type SearchSettingsSnapshot = {
  query: string;
  recentQueries: string[];
};

export async function fetchSearchSettings(): Promise<SearchSettingsSnapshot> {
  const response = await fetch("/api/search-settings");

  if (!response.ok) {
    throw new Error("Failed to load search settings");
  }

  const data = (await response.json()) as {
    query?: string;
    recentQueries?: unknown;
  };

  return {
    query: typeof data.query === "string" ? data.query : "",
    recentQueries: parseRecentQueries(data.recentQueries),
  };
}

export async function fetchLastSearchQuery(): Promise<string> {
  const { query } = await fetchSearchSettings();
  return query;
}

export async function saveLastSearchQuery(query: string): Promise<void> {
  const response = await fetch("/api/search-settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });

  if (!response.ok) {
    throw new Error("Failed to save last search query");
  }
}

export function mergeRecentSearchQuery(
  recentQueries: string[],
  query: string,
): string[] {
  const trimmed = query.trim();
  if (trimmed.length < MIN_RECENT_SEARCH_QUERY_LENGTH) return recentQueries;

  return [trimmed, ...recentQueries.filter((item) => item !== trimmed)].slice(
    0,
    MAX_RECENT_SEARCH_QUERIES,
  );
}