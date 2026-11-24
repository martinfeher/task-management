export type SearchCorpusTask = {
  id: string;
  name: string;
  completed: boolean;
  detailsText: string;
  hasDetails: boolean;
  dueDate: string | null;
  pinned: boolean;
  important: boolean;
  isNote: boolean;
  parentId: string | null;
  listId: string;
  listName: string;
};

export async function fetchSearchCorpus(): Promise<SearchCorpusTask[]> {
  const response = await fetch("/api/search");
  if (!response.ok) {
    throw new Error("Failed to load search corpus");
  }

  const data = (await response.json()) as { tasks?: SearchCorpusTask[] };
  return Array.isArray(data.tasks) ? data.tasks : [];
}
