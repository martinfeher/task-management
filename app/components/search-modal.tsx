"use client";

import {
  Fragment,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { BsListTask } from "react-icons/bs";
import { BiSearch } from "react-icons/bi";
import {
  LuArrowDown,
  LuArrowUp,
  LuChevronRight,
  LuCommand,
  LuCornerDownLeft,
  LuList,
  LuX,
} from "react-icons/lu";
import { TASK_DETAILS_HEADER_ICON_HOVER_CLASS } from "@/lib/task-details-header-icon-hover";
import { IoMdPricetag } from "react-icons/io";
import { PiNoteLight } from "react-icons/pi";
import { fetchTaskById } from "@/lib/task-details-api";
import { buildTodoPath } from "@/lib/todo-routes";
import { openInNewTabFromClick } from "@/lib/open-in-new-tab";
import {
  taskDetailsHasContent,
  taskDetailsToPlainText,
} from "@/lib/task-details-content";
import { fetchSearchCorpus } from "@/lib/search-api";
import {
  fetchSearchSettings,
  mergeRecentSearchQuery,
  MIN_RECENT_SEARCH_QUERY_LENGTH,
  saveLastSearchQuery,
} from "@/lib/search-settings-api";
import { TaskCompletionCheckbox } from "./task-completion-checkbox";
import { TaskListImageThumbs } from "./task-list-image-thumbs";
import {
  highlightSearchMatch,
  SEARCH_MODAL_CONTEXT_HIGHLIGHT_CLASS,
  SEARCH_MODAL_HIGHLIGHT_CLASS,
  SEARCH_MODAL_LIST_CONTENT_HIGHLIGHT_CLASS,
} from "@/lib/highlight-search-match";
import {
  getLabelColor,
  getLabelDotColor,
  getLabelPillClassName,
  getLabelPillStyle,
} from "@/lib/label-colors";
import { getListColor } from "@/lib/list-colors";
import { runSearchToDetailHandoff } from "@/lib/search-to-detail-handoff";
import type { ListFolder, SearchTask, TaskLabel, TodoList } from "./todo-app";
import { SidebarFolderIcon } from "./sidebar-folder-icon";
import {
  SearchModalPreviewContentSkeleton,
  SearchModalResultsSkeleton,
} from "./search-modal-skeleton";

type SearchModalProps = {
  open: boolean;
  revealOrigin?: { x: number; y: number } | null;
  tasks: SearchTask[];
  lists?: TodoList[];
  folders?: ListFolder[];
  labels?: TaskLabel[];
  completingTaskIds?: Set<string>;
  checkAnimatingTaskIds?: Set<string>;
  onClose: () => void;
  onSelectTask: (taskId: string, listId: string) => void;
  onSelectList?: (listId: string) => void;
  onSelectFolder?: (folderId: string) => void;
  onSelectLabel?: (labelId: string) => void;
  onToggleTask: (taskId: string) => void;
};

type SearchModalResult =
  | { kind: "task"; task: IndexedSearchTask }
  | { kind: "label"; label: TaskLabel }
  | { kind: "list"; list: TodoList }
  | { kind: "folder"; folder: ListFolder };

function getSearchResultKey(result: SearchModalResult) {
  if (result.kind === "task") return `task-${result.task.id}`;
  if (result.kind === "label") return `label-${result.label.id}`;
  if (result.kind === "folder") return `folder-${result.folder.id}`;
  return `list-${result.list.id}`;
}

function getDefaultSearchRevealOrigin() {
  if (typeof window === "undefined") {
    return { x: 0, y: 0 };
  }

  return {
    x: window.innerWidth / 2,
    y: window.innerHeight * 0.12,
  };
}

const SEARCH_RESULT_LIMIT = 50;
const META_PREVIEW_RELATED_TASK_LIMIT = 40;
const SEARCH_QUERY_SAVE_MS = 400;
const CONTENT_SNIPPET_RADIUS = 28;
/** Cached HTML bodies for the preview pane only. */
const detailsCache = new Map<string, string>();
/** Cached plain-text bodies used for content matching. */
const detailsTextCache = new Map<string, string>();

/** Where the query must match: independent of task vs note. */
type MatchScope = "all" | "names" | "content" | "labels" | "lists";
/** Which entity types to show in the results list. */
type EntityFilter = "all" | "tasks" | "notes";

const MATCH_SCOPE_TABS: { id: MatchScope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "names", label: "Names" },
  { id: "content", label: "Content" },
  { id: "labels", label: "Labels" },
  { id: "lists", label: "Lists" },
];

const ENTITY_FILTER_TABS: { id: EntityFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tasks", label: "Tasks" },
  { id: "notes", label: "Notes" },
];

function formatSearchResultDueDate(value: string | null) {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

function groupSearchResultsByEntityType(results: IndexedSearchTask[]) {
  const tasks = results.filter((task) => !task.isNote);
  const notes = results.filter((task) => task.isNote);
  return { tasks, notes };
}

function splitSearchTaskSections(results: IndexedSearchTask[]) {
  const tasks = results.filter((task) => !task.isNote);
  return {
    openTasks: tasks.filter((task) => !task.completed),
    completedTasks: tasks.filter((task) => task.completed),
    notes: results.filter((task) => task.isNote),
  };
}

function shouldPartitionResultsByEntityType(entityFilter: EntityFilter) {
  return entityFilter === "all";
}

function partitionSearchResults(results: IndexedSearchTask[]) {
  const { openTasks, completedTasks, notes } = splitSearchTaskSections(results);
  return [...openTasks, ...notes, ...completedTasks];
}

const SEARCH_LABEL_PILL_MAX_WIDTH_PX = 80;
/** Softer label chips in the search results list (background only). */
const SEARCH_RESULT_LABEL_BG_FILTER = "brightness(1.2) saturate(0.8)";

const SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_CLASS =
  "rounded-[20px] bg-[#f4f6f9]/75 dark:bg-zinc-800/35";
const SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_HOVER_CLASS =
  "hover:rounded-[20px] hover:bg-[#f2f2f9] dark:hover:bg-zinc-800/25";

/** Small read-only label pills shown next to a search result. */
function SearchResultLabels({
  labels,
  maxVisible,
  className = "",
}: {
  labels: TaskLabel[];
  maxVisible?: number;
  className?: string;
}) {
  if (labels.length === 0) return null;

  const visible =
    maxVisible != null ? labels.slice(0, maxVisible) : labels;
  const hiddenLabels =
    maxVisible != null ? labels.slice(maxVisible) : [];

  return (
    <span
      className={`flex min-w-0 shrink-0 items-center gap-1 ${className}`}
      aria-label={`Labels: ${labels.map((item) => item.label).join(", ")}`}
    >
      {visible.map((item) => {
        const palette = getLabelColor(item);
        const pillStyle = getLabelPillStyle(palette);

        return (
          <span
            key={item.id}
            className={`${getLabelPillClassName(palette)} relative isolate inline-block overflow-hidden`}
            style={{
              maxWidth: SEARCH_LABEL_PILL_MAX_WIDTH_PX,
              color: pillStyle.color,
              backgroundColor: "transparent",
            }}
            title={item.label}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-[inherit]"
              style={{
                backgroundColor: pillStyle.backgroundColor,
                filter: SEARCH_RESULT_LABEL_BG_FILTER,
              }}
            />
            <span className="relative">{item.label}</span>
          </span>
        );
      })}
      {hiddenLabels.length > 0 ? (
        <span
          className="shrink-0 text-[10px] font-medium text-zinc-400 dark:text-zinc-500"
          title={hiddenLabels.map((item) => item.label).join(", ")}
        >
          +{hiddenLabels.length}
        </span>
      ) : null}
    </span>
  );
}

type IndexedSearchTask = SearchTask & {
  normalizedName: string;
  normalizedListName: string;
  normalizedDetails: string;
  plainDetails: string;
};

function detailsHtmlToPlainText(details: string): string {
  if (!details.trim()) return "";

  if (typeof document === "undefined") {
    return taskDetailsToPlainText(details);
  }

  const container = document.createElement("div");
  container.innerHTML = details;
  return (container.textContent ?? "").replace(/\s+/g, " ").trim();
}

function plainTextIncludesQuery(plainText: string, query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;
  return plainText.toLowerCase().includes(trimmed.toLowerCase());
}

function scrollSearchPreviewToQueryMatch(
  scrollContainer: HTMLElement,
  query: string,
): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;

  const needle = trimmed.toLowerCase();
  const walker = document.createTreeWalker(
    scrollContainer,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const parent = node.parentElement;
        if (parent?.closest("script, style")) {
          return NodeFilter.FILTER_REJECT;
        }
        const text = node.textContent ?? "";
        if (!text.trim()) return NodeFilter.FILTER_SKIP;
        return text.toLowerCase().includes(needle)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP;
      },
    },
  );

  const textNode = walker.nextNode() as Text | null;
  if (!textNode) return false;

  const fullText = textNode.textContent ?? "";
  const matchIndex = fullText.toLowerCase().indexOf(needle);
  if (matchIndex < 0) return false;

  const range = document.createRange();
  range.setStart(textNode, matchIndex);
  range.setEnd(
    textNode,
    Math.min(matchIndex + trimmed.length, fullText.length),
  );
  const matchRect = range.getBoundingClientRect();
  if (matchRect.height === 0 && matchRect.width === 0) return false;

  const containerRect = scrollContainer.getBoundingClientRect();
  const matchTop =
    matchRect.top - containerRect.top + scrollContainer.scrollTop;
  const matchBottom = matchTop + matchRect.height;
  const viewTop = scrollContainer.scrollTop;
  const viewBottom = viewTop + scrollContainer.clientHeight;

  if (
    matchTop >= viewTop + 8 &&
    matchBottom <= viewBottom - 8
  ) {
    return true;
  }

  const targetScroll =
    matchTop - scrollContainer.clientHeight / 2 + matchRect.height / 2;
  scrollContainer.scrollTop = Math.max(0, targetScroll);
  return true;
}

function detailsHtmlHasImages(details: string): boolean {
  const trimmed = details.trim();
  if (!trimmed) return false;

  if (/<img\b/i.test(trimmed) || /detail-image-wrapper/i.test(trimmed)) {
    return true;
  }

  if (typeof document === "undefined") return false;

  const container = document.createElement("div");
  container.innerHTML = trimmed;
  return Boolean(
    container.querySelector(
      ".detail-image-wrapper img.detail-image, img.detail-image",
    ),
  );
}

function getEffectiveDetailsText(task: SearchTask): string {
  if (taskDetailsHasContent(task.details)) {
    return detailsHtmlToPlainText(task.details);
  }

  const cachedText = detailsTextCache.get(task.id);
  if (cachedText !== undefined) return cachedText;

  const cachedHtml = detailsCache.get(task.id);
  if (cachedHtml) return detailsHtmlToPlainText(cachedHtml);

  return "";
}

function buildSearchIndex(tasks: SearchTask[]) {
  return tasks.map((task) => {
    const plainDetails = getEffectiveDetailsText(task);

    return {
      ...task,
      normalizedName: task.name.toLowerCase(),
      normalizedListName: task.listName.toLowerCase(),
      plainDetails,
      normalizedDetails: plainDetails.toLowerCase(),
    };
  });
}

function getContentMatchSnippet(plainDetails: string, query: string) {
  const trimmed = query.trim();
  if (!trimmed || !plainDetails) return null;

  const lowerDetails = plainDetails.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const matchIndex = lowerDetails.indexOf(lowerQuery);
  if (matchIndex === -1) return null;

  const start = Math.max(0, matchIndex - CONTENT_SNIPPET_RADIUS);
  const end = Math.min(
    plainDetails.length,
    matchIndex + lowerQuery.length + CONTENT_SNIPPET_RADIUS,
  );
  let snippet = plainDetails.slice(start, end).replace(/\s+/g, " ").trim();
  if (start > 0) snippet = `…${snippet}`;
  if (end < plainDetails.length) snippet = `${snippet}…`;
  return snippet;
}

function taskMatchesEntityType(
  task: IndexedSearchTask,
  entityFilter: EntityFilter,
) {
  if (entityFilter === "tasks") return !task.isNote;
  if (entityFilter === "notes") return task.isNote;
  return true;
}

function taskHasLabelNameMatch(task: IndexedSearchTask, query: string) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return false;

  return task.labels.some((item) => item.label.toLowerCase().includes(trimmed));
}

function getLabelNameMatchRelevance(task: IndexedSearchTask, query: string) {
  let best = 0;
  for (const item of task.labels) {
    best = Math.max(best, getNameMatchRelevance(item.label.toLowerCase(), query));
  }
  return best;
}

function taskHasListNameMatch(task: IndexedSearchTask, query: string) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return false;

  return task.normalizedListName.includes(trimmed);
}

function getListNameMatchRelevance(task: IndexedSearchTask, query: string) {
  return getNameMatchRelevance(task.normalizedListName, query.trim().toLowerCase());
}

function getBestMatchingLabelName(
  task: IndexedSearchTask,
  query: string,
): string | null {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return null;

  let best: { label: string; score: number } | null = null;
  for (const item of task.labels) {
    const normalized = item.label.toLowerCase();
    if (!normalized.includes(trimmed)) continue;
    const score = getNameMatchRelevance(normalized, trimmed);
    if (!best || score > best.score) {
      best = { label: item.label, score };
    }
  }

  return best?.label ?? null;
}

function taskMatchesMatchScope(
  task: IndexedSearchTask,
  query: string,
  matchScope: MatchScope,
) {
  const trimmed = query.trim().toLowerCase();
  const nameMatch = task.normalizedName.includes(trimmed);
  const contentMatch = task.normalizedDetails.includes(trimmed);
  const labelMatch = taskHasLabelNameMatch(task, query);
  const listMatch = taskHasListNameMatch(task, query);

  if (matchScope === "names") return nameMatch;
  if (matchScope === "content") return contentMatch;
  if (matchScope === "labels") return labelMatch;
  if (matchScope === "lists") return listMatch;
  return nameMatch || contentMatch;
}

function taskMatchesScope(
  task: IndexedSearchTask,
  query: string,
  matchScope: MatchScope,
  entityFilter: EntityFilter,
) {
  if (!taskMatchesEntityType(task, entityFilter)) return false;
  return taskMatchesMatchScope(task, query, matchScope);
}

function isNameMatchWordStart(normalizedName: string, query: string, index: number) {
  if (index <= 0) return true;

  const before = normalizedName[index - 1];
  return /[\s\-_(/[{(]/.test(before);
}

function getNameMatchRelevance(normalizedName: string, query: string) {
  const index = normalizedName.indexOf(query);
  if (index === -1) return 0;

  const lengthBonus =
    (query.length / Math.max(normalizedName.length, 1)) * 40;

  if (index === 0) {
    return 1_000 + lengthBonus;
  }

  if (isNameMatchWordStart(normalizedName, query, index)) {
    return 820 - index + lengthBonus;
  }

  return 650 - index + lengthBonus;
}

function getContentMatchRelevance(normalizedDetails: string, query: string) {
  const index = normalizedDetails.indexOf(query);
  if (index === -1) return 0;

  return 380 - Math.min(index, 250);
}

function getSearchRelevanceScore(
  task: IndexedSearchTask,
  query: string,
  matchScope: MatchScope,
) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return 0;

  const nameScore = getNameMatchRelevance(task.normalizedName, trimmed);
  const contentScore = getContentMatchRelevance(task.normalizedDetails, trimmed);
  const labelScore = getLabelNameMatchRelevance(task, trimmed);
  const listScore = getListNameMatchRelevance(task, trimmed);

  if (matchScope === "names") return nameScore;
  if (matchScope === "content") return contentScore;
  if (matchScope === "labels") return labelScore;
  if (matchScope === "lists") return listScore;

  if (nameScore > 0) return nameScore;
  if (labelScore > 0) return labelScore;
  if (listScore > 0) return listScore;
  return contentScore;
}

function getSearchResultSecondaryLine(
  task: IndexedSearchTask,
  highlightQuery: string,
  matchScope: MatchScope,
) {
  const trimmed = highlightQuery.trim().toLowerCase();
  if (!trimmed || task.normalizedName.includes(trimmed)) return null;

  if (matchScope === "names") return null;

  if (matchScope === "content" || matchScope === "all") {
    const contentSnippet = getContentMatchSnippet(
      task.plainDetails,
      highlightQuery,
    );
    if (contentSnippet) {
      return (
        <>
          {highlightSearchMatch(
            contentSnippet,
            highlightQuery,
            SEARCH_MODAL_LIST_CONTENT_HIGHLIGHT_CLASS,
          )}
        </>
      );
    }
  }

  if (matchScope === "labels" || matchScope === "all") {
    const labelName = getBestMatchingLabelName(task, highlightQuery);
    if (labelName) {
      return (
        <>
          <span className="text-zinc-400 dark:text-zinc-500">In label: </span>
          {highlightSearchMatch(
            labelName,
            highlightQuery,
            SEARCH_MODAL_HIGHLIGHT_CLASS,
          )}
        </>
      );
    }
  }

  if (matchScope === "lists" || matchScope === "all") {
    if (taskHasListNameMatch(task, highlightQuery)) {
      return (
        <>
          <span className="text-zinc-400 dark:text-zinc-500">In list: </span>
          {highlightSearchMatch(
            task.listName,
            highlightQuery,
            SEARCH_MODAL_HIGHLIGHT_CLASS,
          )}
        </>
      );
    }
  }

  return null;
}

function compareSearchResults(
  left: IndexedSearchTask,
  right: IndexedSearchTask,
  query: string,
  matchScope: MatchScope,
) {
  const scoreDelta =
    getSearchRelevanceScore(right, query, matchScope) -
    getSearchRelevanceScore(left, query, matchScope);

  if (scoreDelta !== 0) return scoreDelta;

  return left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
}

function filterTasks(
  index: IndexedSearchTask[],
  query: string,
  matchScope: MatchScope,
  entityFilter: EntityFilter = "all",
) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const openMatches: IndexedSearchTask[] = [];
  const completedMatches: IndexedSearchTask[] = [];

  for (const task of index) {
    if (!taskMatchesScope(task, trimmed, matchScope, entityFilter)) continue;

    if (task.completed) {
      completedMatches.push(task);
    } else {
      openMatches.push(task);
    }
  }

  openMatches.sort((left, right) =>
    compareSearchResults(left, right, trimmed, matchScope),
  );
  completedMatches.sort((left, right) =>
    compareSearchResults(left, right, trimmed, matchScope),
  );

  return [...openMatches, ...completedMatches].slice(0, SEARCH_RESULT_LIMIT);
}

function compareMetadataNameResults(
  leftName: string,
  rightName: string,
  query: string,
) {
  const trimmed = query.trim().toLowerCase();
  const scoreDelta =
    getNameMatchRelevance(rightName.toLowerCase(), trimmed) -
    getNameMatchRelevance(leftName.toLowerCase(), trimmed);
  if (scoreDelta !== 0) return scoreDelta;
  return leftName.localeCompare(rightName, undefined, { sensitivity: "base" });
}

function getLabelIdsWithTasksOrNotes(index: IndexedSearchTask[]) {
  const labelIds = new Set<string>();
  for (const task of index) {
    for (const label of task.labels) {
      labelIds.add(label.id);
    }
  }
  return labelIds;
}

function filterMatchingLabels(
  labels: TaskLabel[],
  query: string,
  index: IndexedSearchTask[],
) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const labelsWithItems = getLabelIdsWithTasksOrNotes(index);

  return labels
    .filter((item) => item.label.toLowerCase().includes(trimmed))
    .filter((item) => labelsWithItems.has(item.id))
    .sort((left, right) =>
      compareMetadataNameResults(left.label, right.label, trimmed),
    );
}

function filterMatchingLists(lists: TodoList[], query: string) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  return lists
    .filter((item) => item.name.toLowerCase().includes(trimmed))
    .sort((left, right) =>
      compareMetadataNameResults(left.name, right.name, trimmed),
    );
}

function filterMatchingFolders(folders: ListFolder[], query: string) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  return folders
    .filter((item) => item.name.toLowerCase().includes(trimmed))
    .sort((left, right) =>
      compareMetadataNameResults(left.name, right.name, trimmed),
    );
}

function filterMatchingListScopeResults(
  lists: TodoList[],
  folders: ListFolder[],
  query: string,
): SearchModalResult[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const folderResults: SearchModalResult[] = filterMatchingFolders(
    folders,
    trimmed,
  ).map((folder) => ({ kind: "folder", folder }));
  const listResults: SearchModalResult[] = filterMatchingLists(
    lists,
    trimmed,
  ).map((list) => ({ kind: "list", list }));

  const metadataResults = [...folderResults, ...listResults].filter(
    (item): item is Extract<
      SearchModalResult,
      { kind: "folder" } | { kind: "list" }
    > => item.kind === "folder" || item.kind === "list",
  );

  return metadataResults
    .sort((left, right) => {
      const leftName =
        left.kind === "folder" ? left.folder.name : left.list.name;
      const rightName =
        right.kind === "folder" ? right.folder.name : right.list.name;
      return compareMetadataNameResults(leftName, rightName, trimmed);
    })
    .slice(0, SEARCH_RESULT_LIMIT);
}

function filterSearchResults(
  index: IndexedSearchTask[],
  labels: TaskLabel[],
  lists: TodoList[],
  folders: ListFolder[],
  query: string,
  matchScope: MatchScope,
  entityFilter: EntityFilter = "all",
): SearchModalResult[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  if (matchScope === "labels") {
    return filterMatchingLabels(labels, trimmed, index)
      .slice(0, SEARCH_RESULT_LIMIT)
      .map((label) => ({ kind: "label", label }));
  }

  if (matchScope === "lists") {
    return filterMatchingListScopeResults(lists, folders, trimmed);
  }

  const taskResults: SearchModalResult[] = filterTasks(
    index,
    query,
    matchScope,
    entityFilter,
  ).map((task) => ({ kind: "task", task }));

  if (matchScope !== "all" || entityFilter !== "all") {
    return taskResults;
  }

  const labelResults: SearchModalResult[] = filterMatchingLabels(
    labels,
    trimmed,
    index,
  ).map((label) => ({ kind: "label", label }));
  const listScopeResults = filterMatchingListScopeResults(
    lists,
    folders,
    trimmed,
  );

  return [...labelResults, ...listScopeResults, ...taskResults].slice(
    0,
    SEARCH_RESULT_LIMIT,
  );
}

function getIndexedTasksForFolder(
  index: IndexedSearchTask[],
  folderId: string,
  lists: TodoList[],
) {
  const listIds = new Set(
    lists
      .filter((list) => list.folderId === folderId)
      .map((list) => list.id),
  );
  if (listIds.size === 0) {
    return [];
  }

  return partitionSearchResults(
    index.filter((task) => listIds.has(task.listId)),
  );
}

function getIndexedTasksForLabel(
  index: IndexedSearchTask[],
  labelId: string,
) {
  return partitionSearchResults(
    index.filter((task) => task.labels.some((label) => label.id === labelId)),
  );
}

function getIndexedTasksForList(index: IndexedSearchTask[], listId: string) {
  return partitionSearchResults(
    index.filter((task) => task.listId === listId),
  );
}

function partitionTaskSearchResults(results: SearchModalResult[]) {
  const tasks = results.filter(
    (item): item is { kind: "task"; task: IndexedSearchTask } =>
      item.kind === "task",
  );
  const partitioned = partitionSearchResults(tasks.map((item) => item.task));
  const taskOrder = new Map(
    partitioned.map((task, index) => [task.id, index] as const),
  );
  return results
    .filter((item) => item.kind === "task")
    .sort(
      (left, right) =>
        (taskOrder.get(left.task.id) ?? 0) -
        (taskOrder.get(right.task.id) ?? 0),
    );
}

function SearchModalEscapeCloseButton({ onClose }: { onClose: () => void }) {
  const closeButtonTransition =
    "duration-400 ease-[cubic-bezier(0,0,0.2,1)]";

  return (
    <button
      type="button"
      aria-label="Close search"
      onClick={onClose}
      className={`group relative inline-flex h-[25px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[#d8d8df] bg-white text-[10px] leading-none tracking-normal text-[#6b6b75] shadow-[0_1px_0_#e8e8ed] transition-[border-radius,background-color,border-color,box-shadow,color,height] ${closeButtonTransition} hover:h-[30px] hover:rounded-full hover:border-transparent hover:bg-zinc-200/30 hover:text-zinc-600 hover:shadow-none dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-400 dark:shadow-[0_1px_0_#3f3f46] dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-0 flex items-center justify-center opacity-100 transition-opacity ${closeButtonTransition} group-hover:opacity-0`}
      >
        esc
      </span>
      <LuX
        aria-hidden="true"
        className={`absolute size-[15px] opacity-0 transition-opacity ${closeButtonTransition} group-hover:opacity-100`}
      />
    </button>
  );
}

function SearchModalShortcutKey({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-zinc-200 bg-white px-[5px] text-[10px] leading-[14px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
      {children}
    </kbd>
  );
}

function SearchModalFooterAction({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{label}</span>
      <span className="inline-flex items-center">{children}</span>
    </span>
  );
}

function SearchModalFooter({ resultCount }: { resultCount: number }) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-[18px] rounded-b-[28px] border-t z-[10000]! border-[rgba(20,20,20,0.08)] bg-[#f5f7fa] px-4 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
      <SearchModalFooterAction label="Navigate">
        <SearchModalShortcutKey>
          <LuArrowUp className="size-3" aria-hidden="true" />
        </SearchModalShortcutKey>
        <SearchModalShortcutKey>
          <LuArrowDown className="size-3" aria-hidden="true" />
        </SearchModalShortcutKey>
      </SearchModalFooterAction>
      <SearchModalFooterAction label="Open">
        <SearchModalShortcutKey>
          <LuCornerDownLeft className="size-3" aria-hidden="true" />
        </SearchModalShortcutKey>
      </SearchModalFooterAction>
      <SearchModalFooterAction label="Open in new window">
        <SearchModalShortcutKey>
          <LuCommand className="size-[10px]" aria-hidden="true" />
        </SearchModalShortcutKey>
        <SearchModalShortcutKey>
          <LuCornerDownLeft className="size-3" aria-hidden="true" />
        </SearchModalShortcutKey>
      </SearchModalFooterAction>
      <span className="ml-auto text-[11.5px] text-zinc-400 dark:text-zinc-500">
        {resultCount} {resultCount === 1 ? "result" : "results"}
      </span>
    </div>
  );
}

type SearchModalResultRowProps = {
  task: IndexedSearchTask;
  index: number;
  activeIndex: number;
  highlightQuery: string;
  matchScope: MatchScope;
  isCompleting: boolean;
  isCheckAnimating: boolean;
  onMouseEnter: () => void;
  onSelect: (event: React.MouseEvent<HTMLLIElement>) => void;
  onToggleTask: (taskId: string) => void;
  resultRef: (element: HTMLLIElement | null) => void;
};

const SEARCH_MODAL_LIST_LOCATION_PREFIX_CLASS =
  "text-zinc-300 text-[11px] mr-[2px]";

function SearchModalTaskListLocationMeta({
  task,
  variant = "preview",
}: {
  task: Pick<IndexedSearchTask, "isNote" | "listName" | "dueDate">;
  variant?: "row" | "preview";
}) {
  const dueDateLabel = task.isNote
    ? null
    : formatSearchResultDueDate(task.dueDate);

  const listLocation = (
    <>
      {task.listName}
      {dueDateLabel ? (
        <>
          <span className="mx-1">·</span>
          {dueDateLabel}
        </>
      ) : null}
    </>
  );

  if (variant === "row") {
    return (
      <span className="inline-flex min-w-0 max-w-full items-center gap-1">
        <LuList
          className="size-[12px] shrink-0 text-zinc-400 dark:text-zinc-500"
          aria-hidden="true"
        />
        <span className="min-w-0 truncate mt-[0.5px]">{listLocation}</span>
      </span>
    );
  }

  return (
    <>
      <span className={SEARCH_MODAL_LIST_LOCATION_PREFIX_CLASS}>
        {task.isNote ? "Note in " : "Task in "}
      </span>
      {listLocation}
    </>
  );
}

function SearchModalResultRow({
  task,
  index,
  activeIndex,
  highlightQuery,
  matchScope,
  isCompleting,
  isCheckAnimating,
  onMouseEnter,
  onSelect,
  onToggleTask,
  resultRef,
}: SearchModalResultRowProps) {
  const secondaryLine = getSearchResultSecondaryLine(
    task,
    highlightQuery,
    matchScope,
  );

  return (
    <li
      id={`search-result-${task.id}`}
      data-search-result-index={index}
      ref={resultRef}
      role="option"
      aria-selected={index === activeIndex}
      onMouseEnter={onMouseEnter}
      onClick={onSelect}
      className={`group mx-2 flex min-h-8 cursor-pointer items-center gap-3 rounded-[5px] px-2 transition-[filter,background-color,border-radius] duration-150 ${
        task.completed && index !== activeIndex ? "blur-[1px]" : ""
      } ${
        index === activeIndex
          ? SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_CLASS
          : SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_HOVER_CLASS
      }`}
    >
      {task.isNote ? (
        <span
          className="flex size-6 shrink-0 items-center justify-center text-zinc-400 dark:text-zinc-500"
          aria-hidden="true"
        >
          <PiNoteLight
            className="size-[18px]"
            style={{ transform: "scaleX(0.785)" }}
            strokeWidth={0.2}
          />
        </span>
      ) : (
        <TaskCompletionCheckbox
          variant="box"
          checkKey={task.id}
          animateCheck={isCheckAnimating}
          persistCheckmark={
            task.completed && !isCheckAnimating && !isCompleting
          }
          checked={task.completed || isCheckAnimating || isCompleting}
          onChange={isCompleting ? () => {} : () => onToggleTask(task.id)}
          onClick={(event) => event.stopPropagation()}
          className="shrink-0 self-center"
          aria-label={
            isCompleting
              ? `${task.name} completed`
              : task.completed
                ? `Reopen ${task.name}`
                : `Mark ${task.name} complete`
          }
        />
      )}
      <div className="min-w-0 flex-1 cursor-pointer py-2 text-left">
        <span
          className={`block truncate text-[14px] font-medium ${
            task.completed
              ? "text-zinc-400 dark:text-zinc-500"
              : "text-zinc-900 dark:text-zinc-50"
          }`}
        >
          {highlightSearchMatch(
            task.name,
            highlightQuery,
            SEARCH_MODAL_HIGHLIGHT_CLASS,
          )}
        </span>
        {secondaryLine ? (
          <span className="mt-0.5 block truncate text-xs text-zinc-500 dark:text-zinc-400">
            {secondaryLine}
          </span>
        ) : null}
        {task.imageSrcs && task.imageSrcs.length > 0 ? (
          <TaskListImageThumbs
            srcs={task.imageSrcs}
            active={index === activeIndex}
            searchModalPreview
            className="mt-1.5"
          />
        ) : null}
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-xs text-zinc-400 dark:text-zinc-500">
            <SearchModalTaskListLocationMeta task={task} variant="row" />
          </span>
          <SearchResultLabels labels={task.labels} maxVisible={2} />
        </span>
      </div>
      {index === activeIndex ? (
        <LuChevronRight
          className="size-4 shrink-0 -translate-x-[15px] text-[#dedef3]"
          aria-hidden="true"
        />
      ) : (
        <span className="size-4 shrink-0" aria-hidden="true" />
      )}
    </li>
  );
}

type SearchModalMetadataRowProps = {
  resultKey: string;
  index: number;
  activeIndex: number;
  highlightQuery: string;
  onMouseEnter: () => void;
  onSelect: (event: React.MouseEvent<HTMLLIElement>) => void;
  resultRef: (element: HTMLLIElement | null) => void;
};

function SearchModalLabelResultRow({
  label,
  resultKey,
  index,
  activeIndex,
  highlightQuery,
  onMouseEnter,
  onSelect,
  resultRef,
}: SearchModalMetadataRowProps & { label: TaskLabel }) {
  return (
    <li
      id={`search-result-${resultKey}`}
      data-search-result-index={index}
      ref={resultRef}
      role="option"
      aria-selected={index === activeIndex}
      onMouseEnter={onMouseEnter}
      onClick={onSelect}
      className={`group mx-2 flex min-h-8 cursor-pointer items-center gap-3 rounded-[5px] px-2 transition-[filter,background-color,border-radius] duration-150 ${
        index === activeIndex
          ? SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_CLASS
          : SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_HOVER_CLASS
      }`}
    >
      <span
        className="flex size-6 shrink-0 items-center justify-center text-zinc-400 dark:text-zinc-500"
        aria-hidden="true"
      >
        <IoMdPricetag className="size-[15px] text-[#d4d4ea]" />
      </span>
      <main className="min-w-0 flex-1 py-2 text-left">
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="size-[7px] shrink-0 rounded-full"
            style={{ backgroundColor: getLabelDotColor(label) }}
            aria-hidden="true"
          />
          <span className="min-w-0 truncate text-[14px] font-medium text-zinc-900 dark:text-zinc-50">
            {highlightSearchMatch(
              label.label,
              highlightQuery,
              SEARCH_MODAL_HIGHLIGHT_CLASS,
            )}
          </span>
        </span>
      </main>
      {index === activeIndex ? (
        <LuChevronRight
          className="size-4 shrink-0 -translate-x-[15px] text-[#dedef3]"
          aria-hidden="true"
        />
      ) : (
        <span className="size-4 shrink-0" aria-hidden="true" />
      )}
    </li>
  );
}

function SearchModalFolderResultRow({
  folder,
  resultKey,
  index,
  activeIndex,
  highlightQuery,
  onMouseEnter,
  onSelect,
  resultRef,
}: SearchModalMetadataRowProps & { folder: ListFolder }) {
  return (
    <li
      id={`search-result-${resultKey}`}
      data-search-result-index={index}
      ref={resultRef}
      role="option"
      aria-selected={index === activeIndex}
      onMouseEnter={onMouseEnter}
      onClick={onSelect}
      className={`group mx-2 flex min-h-8 cursor-pointer items-center gap-3 rounded-[5px] px-2 transition-[filter,background-color,border-radius] duration-150 ${
        index === activeIndex
          ? SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_CLASS
          : SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_HOVER_CLASS
      }`}
    >
      <span
        className="flex size-6 shrink-0 items-center justify-center"
        aria-hidden="true"
      >
        <SidebarFolderIcon className="h-[14px] w-[16px]" />
      </span>
      <span className="min-w-0 flex-1 truncate py-2 text-left text-[14px] font-medium text-zinc-900 dark:text-zinc-50">
        {highlightSearchMatch(
          folder.name,
          highlightQuery,
          SEARCH_MODAL_HIGHLIGHT_CLASS,
        )}
      </span>
      {index === activeIndex ? (
        <LuChevronRight
          className="size-4 shrink-0 -translate-x-[15px] text-[#dedef3]"
          aria-hidden="true"
        />
      ) : (
        <span className="size-4 shrink-0" aria-hidden="true" />
      )}
    </li>
  );
}

function SearchModalListResultRow({
  list,
  resultKey,
  index,
  activeIndex,
  highlightQuery,
  onMouseEnter,
  onSelect,
  resultRef,
}: SearchModalMetadataRowProps & { list: TodoList }) {
  const listColor = getListColor({ color: list.color ?? null });

  return (
    <li
      id={`search-result-${resultKey}`}
      data-search-result-index={index}
      ref={resultRef}
      role="option"
      aria-selected={index === activeIndex}
      onMouseEnter={onMouseEnter}
      onClick={onSelect}
      className={`group mx-2 flex min-h-8 cursor-pointer items-center gap-3 rounded-[5px] px-2 transition-[filter,background-color,border-radius] duration-150 ${
        index === activeIndex
          ? SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_CLASS
          : SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_HOVER_CLASS
      }`}
    >
      <span
        className="flex size-6 shrink-0 items-center justify-center"
        aria-hidden="true"
      >
        <LuList className="size-[15px]" style={{ color: listColor }} />
      </span>
      <span className="min-w-0 flex-1 truncate py-2 text-left text-[14px] font-medium text-zinc-900 dark:text-zinc-50">
        {highlightSearchMatch(
          list.name,
          highlightQuery,
          SEARCH_MODAL_HIGHLIGHT_CLASS,
        )}
      </span>
      {index === activeIndex ? (
        <LuChevronRight
          className="size-4 shrink-0 -translate-x-[15px] text-[#dedef3]"
          aria-hidden="true"
        />
      ) : (
        <span className="size-4 shrink-0" aria-hidden="true" />
      )}
    </li>
  );
}

type SearchModalMetaPreviewRelatedTaskRowProps = {
  task: IndexedSearchTask;
  highlightQuery: string;
  showListLocation: boolean;
  onOpenTask?: (task: SearchTask) => void;
};

function SearchModalMetaPreviewRelatedTaskRow({
  task,
  highlightQuery,
  showListLocation,
  onOpenTask,
}: SearchModalMetaPreviewRelatedTaskRowProps) {
  const dueDateLabel = task.isNote
    ? null
    : formatSearchResultDueDate(task.dueDate);

  return (
    <button
      type="button"
      className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-zinc-100/90 dark:hover:bg-zinc-800/50 ${
        task.completed ? "opacity-80" : ""
      }`}
      onClick={() => onOpenTask?.(task)}
    >
      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
        {task.isNote ? (
          <PiNoteLight
            className="size-4 text-zinc-400 dark:text-zinc-500"
            style={{ transform: "scaleX(0.785)" }}
            strokeWidth={0.2}
            aria-hidden="true"
          />
        ) : (
          <span
            className={`size-3.5 rounded border ${
              task.completed
                ? "border-zinc-300 bg-zinc-200 dark:border-zinc-600 dark:bg-zinc-700"
                : "border-zinc-300 dark:border-zinc-600"
            }`}
            aria-hidden="true"
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-[13px] font-medium ${
            task.completed
              ? "text-zinc-400 line-through dark:text-zinc-500"
              : "text-zinc-900 dark:text-zinc-50"
          }`}
        >
          {highlightSearchMatch(
            task.name,
            highlightQuery,
            SEARCH_MODAL_CONTEXT_HIGHLIGHT_CLASS,
          )}
        </span>
        {showListLocation || dueDateLabel ? (
          <span className="mt-0.5 block truncate text-[11px] text-zinc-400 dark:text-zinc-500">
            {showListLocation ? (
              <>
                {task.isNote ? "Note in " : "Task in "}
                {task.listName}
              </>
            ) : null}
            {showListLocation && dueDateLabel ? (
              <span className="mx-1">·</span>
            ) : null}
            {dueDateLabel}
          </span>
        ) : null}
      </span>
    </button>
  );
}

type SearchModalMetaPreviewPanelProps = {
  result: SearchModalResult | null;
  highlightQuery: string;
  relatedTasks: IndexedSearchTask[];
  relatedTasksTotal: number;
  onOpen?: () => void;
  onOpenTask?: (task: SearchTask) => void;
};

function SearchModalMetaPreviewPanel({
  result,
  highlightQuery,
  relatedTasks,
  relatedTasksTotal,
  onOpen,
  onOpenTask,
}: SearchModalMetaPreviewPanelProps) {
  if (!result || result.kind === "task") {
    return (
      <div className="flex min-h-full items-center justify-center px-4 text-sm text-zinc-300 dark:text-zinc-500">
        Select a result
      </div>
    );
  }

  const isLabel = result.kind === "label";
  const isFolder = result.kind === "folder";
  const title = isLabel
    ? result.label.label
    : isFolder
      ? result.folder.name
      : result.list.name;
  const openLabel = isLabel
    ? "Open label"
    : isFolder
      ? "Show in sidebar"
      : "Open list";
  const countLabel =
    relatedTasksTotal === 1
      ? "1 item"
      : `${relatedTasksTotal} items`;
  const showListLocation = isLabel;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#fcfcfe] dark:bg-zinc-950/40">
      <div className="shrink-0 border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            {isLabel ? (
              <IoMdPricetag
                className="size-5 shrink-0 text-[#d4d4ea]"
                aria-hidden="true"
              />
            ) : isFolder ? (
              <SidebarFolderIcon className="h-[17px] w-[19px] shrink-0" />
            ) : (
              <LuList
                className="size-5 shrink-0 text-[#d4d4ea]"
                aria-hidden="true"
              />
            )}
            <h3 className="truncate text-[19px] font-medium text-zinc-900 dark:text-zinc-50">
              {highlightSearchMatch(
                title,
                highlightQuery,
                SEARCH_MODAL_CONTEXT_HIGHLIGHT_CLASS,
              )}
            </h3>
          </div>
          {onOpen ? (
            <button
              type="button"
              className="shrink-0 cursor-pointer rounded-lg bg-zinc-100 px-2.5 py-[7px] text-[12px] font-medium text-zinc-700 transition-colors hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              onClick={onOpen}
            >
              {openLabel}
            </button>
          ) : null}
        </div>
        <p className="mt-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
          {countLabel}
          {relatedTasksTotal > META_PREVIEW_RELATED_TASK_LIMIT
            ? ` · showing ${META_PREVIEW_RELATED_TASK_LIMIT}`
            : null}
        </p>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {relatedTasks.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-zinc-400 dark:text-zinc-500">
            {isLabel
              ? "No tasks use this label yet"
              : isFolder
                ? "No tasks in lists inside this folder yet"
                : "No tasks in this list yet"}
          </p>
        ) : (
          <ul className="space-y-0.5" role="list">
            {relatedTasks.map((task) => (
              <li key={task.id}>
                <SearchModalMetaPreviewRelatedTaskRow
                  task={task}
                  highlightQuery={highlightQuery}
                  showListLocation={showListLocation}
                  onOpenTask={onOpenTask}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

type SearchTaskPreviewPanelProps = {
  task: IndexedSearchTask | null;
  highlightQuery: string;
  handoffRef?: RefObject<HTMLDivElement | null>;
  onOpenTask?: (task: SearchTask) => void;
  onClose?: () => void;
};

function SearchTaskPreviewPanel({
  task,
  highlightQuery,
  handoffRef,
  onOpenTask,
  onClose,
}: SearchTaskPreviewPanelProps) {
  const previewContentScrollRef = useRef<HTMLButtonElement>(null);
  const taskId = task?.id ?? null;
  const details = task?.details ?? "";
  const hasDetails = task?.hasDetails ?? false;
  const indexedPlainDetails = task?.plainDetails?.trim() ?? "";
  const shouldLoadDetails =
    hasDetails || Boolean(indexedPlainDetails);

  const hasLoadedDetails = taskDetailsHasContent(details);
  const [fetchedDetails, setFetchedDetails] = useState<string | null>(() => {
    if (!taskId || hasLoadedDetails) return null;
    return detailsCache.get(taskId) ?? null;
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!taskId) {
      setFetchedDetails(null);
      setIsLoading(false);
      return;
    }

    if (hasLoadedDetails) {
      setFetchedDetails(null);
      setIsLoading(false);
      return;
    }

    const cached = detailsCache.get(taskId);
    if (cached !== undefined) {
      setFetchedDetails(cached);
      setIsLoading(false);
      return;
    }

    if (!shouldLoadDetails) {
      setFetchedDetails("");
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    fetchTaskById(taskId)
      .then((loadedTask) => {
        if (cancelled) return;
        const loaded = loadedTask?.details ?? "";
        detailsCache.set(taskId, loaded);
        detailsTextCache.set(taskId, detailsHtmlToPlainText(loaded));
        setFetchedDetails(loaded);
      })
      .catch(() => {
        if (cancelled) return;
        detailsCache.set(taskId, "");
        detailsTextCache.set(taskId, "");
        setFetchedDetails("");
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [taskId, details, hasLoadedDetails, shouldLoadDetails]);

  if (!task) {
    return (
      <div className="flex h-full items-center justify-center bg-[#fcfcfe] px-6 text-sm text-zinc-400 dark:bg-zinc-950/40 dark:text-zinc-500">
        Hover a task to preview its content
      </div>
    );
  }

  const previewDetails = hasLoadedDetails
    ? details
    : (fetchedDetails ?? detailsCache.get(task.id) ?? "");
  const previewHighlightQuery = highlightQuery.trim();
  const previewPlainText = taskDetailsHasContent(previewDetails)
    ? taskDetailsToPlainText(previewDetails)
    : indexedPlainDetails;
  const hasContent = Boolean(previewPlainText.trim());
  const previewTextLines = previewPlainText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const previewHasImages = detailsHtmlHasImages(previewDetails);
  const usePlainTextContentPreview =
    previewTextLines.length > 0 &&
    (!previewHasImages || !taskDetailsHasContent(previewDetails));

  useLayoutEffect(() => {
    if (isLoading || !hasContent) return;
    if (!plainTextIncludesQuery(previewPlainText, previewHighlightQuery)) return;

    const scrollToMatch = () => {
      const container = previewContentScrollRef.current;
      if (!container) return;
      scrollSearchPreviewToQueryMatch(container, previewHighlightQuery);
    };

    scrollToMatch();
    const frame = window.requestAnimationFrame(scrollToMatch);
    return () => window.cancelAnimationFrame(frame);
  }, [
    taskId,
    previewHighlightQuery,
    previewDetails,
    fetchedDetails,
    isLoading,
    hasContent,
    usePlainTextContentPreview,
    previewPlainText,
  ]);

  function handleOpenTask(event?: React.MouseEvent) {
    if (!task) return;

    if (
      event &&
      openInNewTabFromClick(
        event,
        buildTodoPath({ kind: "task", taskId: task.id }),
      )
    ) {
      onClose?.();
      return;
    }

    if (onOpenTask) {
      onOpenTask(task);
    }
  }

  return (
    <div
      ref={handoffRef}
      data-search-preview-handoff
      className="flex h-full flex-col overflow-hidden"
    >
      <button
        type="button"
        onClick={(event) => handleOpenTask(event)}
        className="border-b border-zinc-100 bg-[#fcfefe] px-3 py-2.5 text-left transition-colors hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-950/40 dark:hover:bg-zinc-800/50 cursor-pointer"
      >
        <div className="flex min-w-0 items-start gap-2">
         
          <h3
            className={`min-w-0 flex-1 text-[19.5px] font-medium leading-snug ${
              task.completed
                ? "text-zinc-400 dark:text-zinc-500"
                : "text-zinc-900 dark:text-zinc-50"
            }`}
          >
            {highlightSearchMatch(
              task.name,
              previewHighlightQuery,
              SEARCH_MODAL_CONTEXT_HIGHLIGHT_CLASS,
            )}
          </h3>
        </div>

        <div className="flex items-center gap-1">
            {task.isNote ? (
              <PiNoteLight
                className="size-[12px] shrink-0 mt-[4px]! ml-px text-[#dfdff0]!"
                style={{ transform: "scaleX(0.785)" }}
                strokeWidth={0.2}
                aria-hidden="true"
              />
            ) : (
              <LuList
                className="size-[12px] shrink-0 mt-[4px]! ml-px text-[#dfdff0]!"
                aria-hidden="true"
              />
            )}
            <p className="mt-[2px] text-[13px] text-zinc-400 dark:text-zinc-500">
              <SearchModalTaskListLocationMeta task={task} />
            </p>
        </div>
      </button>
      <button
        type="button"
        ref={previewContentScrollRef}
        data-search-preview-handoff-content
        onClick={(event) => handleOpenTask(event)}
        className="min-h-0 flex-1 overflow-y-auto bg-[#ffffff] px-3.5 py-1.5 text-left transition-colors hover:bg-zinc-100/60 dark:bg-zinc-950/40 dark:hover:bg-zinc-800/30 cursor-pointer"
        // className="min-h-0 flex-1 overflow-y-auto bg-[#fafafc] px-3.5 py-1.5 text-left transition-colors hover:bg-zinc-100/60 dark:bg-zinc-950/40 dark:hover:bg-zinc-800/30 cursor-pointer"
      >
        {isLoading && !hasContent ? (
          <SearchModalPreviewContentSkeleton />
        ) : (
          <div
            className={`min-h-full w-full ${
              hasContent
                ? "flex flex-col items-start justify-start"
                : "flex items-center justify-center"
            }`}
          >
            {hasContent ? (
              usePlainTextContentPreview ? (
                <div className="search-result-content-preview pointer-events-none w-full space-y-1 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {previewTextLines.map((line, index) => (
                    <p key={`${index}-${line}`} className="whitespace-pre-wrap">
                      {highlightSearchMatch(
                        line,
                        previewHighlightQuery,
                        SEARCH_MODAL_CONTEXT_HIGHLIGHT_CLASS,
                      )}
                    </p>
                  ))}
                </div>
              ) : (
                <div
                  className="search-result-content-preview task-details-editor pointer-events-none w-full text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"
                  dangerouslySetInnerHTML={{ __html: previewDetails }}
                />
              )
            ) : (
              <p className="text-sm text-zinc-300 dark:text-zinc-500">
                No content
              </p>
            )}
          </div>
        )}
      </button>
    </div>
  );
}

function SearchModalRecentPhrases({
  phrases,
  onSelect,
}: {
  phrases: string[];
  onSelect: (phrase: string) => void;
}) {
  if (phrases.length === 0) return null;

  return (
    <div
      className="search-modal-recent-phrases mt-1.5 flex min-w-0 flex-wrap items-center gap-x-0 gap-y-0.5 pl-7"
      role="group"
      aria-label="Recent searches"
    >
      {phrases.map((phrase, index) => (
        <Fragment key={phrase}>
          {index > 0 ? (
            <span
              className="search-modal-recent-phrases-sep select-none px-1 text-[10px] text-zinc-300 dark:text-zinc-700"
              aria-hidden="true"
            >
              ·
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => onSelect(phrase)}
            title={phrase}
            className="max-w-[9.5rem] truncate text-[11px] font-normal leading-snug text-zinc-400/85 transition-colors hover:text-zinc-600 dark:text-zinc-500/85 dark:hover:text-zinc-300"
          >
            {phrase}
          </button>
        </Fragment>
      ))}
    </div>
  );
}

export function SearchModal({
  open,
  revealOrigin = null,
  tasks,
  lists = [],
  folders = [],
  labels = [],
  completingTaskIds,
  checkAnimatingTaskIds,
  onClose,
  onSelectTask,
  onSelectList,
  onSelectFolder,
  onSelectLabel,
  onToggleTask,
}: SearchModalProps) {
  const [query, setQuery] = useState("");
  /** Drives result filtering; updated on input only, not when Clear is pressed. */
  const [resultsQuery, setResultsQuery] = useState("");
  const [matchScope, setMatchScope] = useState<MatchScope>("all");
  const [entityFilter, setEntityFilter] = useState<EntityFilter>("all");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [detailsVersion, setDetailsVersion] = useState(0);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isHydratingQuery, setIsHydratingQuery] = useState(false);
  const [recentSearchPhrases, setRecentSearchPhrases] = useState<string[]>([]);
  /** Hide ghost row after last-query restore until the user clears the input. */
  const [hideRecentPhrasesUntilClear, setHideRecentPhrasesUntilClear] =
    useState(false);
  const [isMounted, setIsMounted] = useState(open);
  const [isEntered, setIsEntered] = useState(false);
  const deferredResultsQuery = useDeferredValue(resultsQuery);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRefs = useRef<(HTMLLIElement | null)[]>([]);
  const corpusLoadedRef = useRef(false);
  const corpusRequestIdRef = useRef(0);
  const queryRef = useRef(query);
  const resultsQueryRef = useRef(resultsQuery);
  const previewHandoffRef = useRef<HTMLDivElement>(null);
  const prevOpenRef = useRef(false);
  const activeResultKeyRef = useRef<string | null>(null);
  const isFiltering = resultsQuery !== deferredResultsQuery;

  queryRef.current = query;
  resultsQueryRef.current = resultsQuery;

  useEffect(() => {
    if (!open) return;

    setIsMounted(true);
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setIsEntered(true);
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (open) return;

    setIsEntered(false);
    const timeout = window.setTimeout(() => setIsMounted(false), 220);
    return () => window.clearTimeout(timeout);
  }, [open]);

  function focusSearchInputSelectAll() {
    const input = inputRef.current;
    if (!input) return;

    input.focus();
    const length = input.value.length;
    if (length > 0) {
      input.setSelectionRange(0, length);
    }
  }

  function recordRecentSearchPhrase(query: string) {
    const trimmed = query.trim();
    if (trimmed.length < MIN_RECENT_SEARCH_QUERY_LENGTH) return;
    setRecentSearchPhrases((current) => mergeRecentSearchQuery(current, query));
  }

  function persistSearchQuery(query: string) {
    void saveLastSearchQuery(query).catch(() => {});
    recordRecentSearchPhrase(query);
  }

  const searchIndex = useMemo(
    () => (isMounted ? buildSearchIndex(tasks) : []),
    [isMounted, tasks, detailsVersion],
  );

  const results = useMemo(() => {
    const filtered = filterSearchResults(
      searchIndex,
      labels,
      lists,
      folders,
      deferredResultsQuery,
      matchScope,
      entityFilter,
    );
    if (
      !shouldPartitionResultsByEntityType(entityFilter) ||
      matchScope === "labels" ||
      matchScope === "lists"
    ) {
      return filtered;
    }

    const metadata = filtered.filter((item) => item.kind !== "task");
    const tasksOnly = partitionTaskSearchResults(filtered);
    return [...metadata, ...tasksOnly];
  }, [deferredResultsQuery, searchIndex, labels, lists, folders, matchScope, entityFilter]);

  const matchScopeCounts = useMemo(() => {
    const trimmed = deferredResultsQuery.trim();
    if (!trimmed) return null;

    const counts = {} as Record<MatchScope, number>;
    for (const scope of MATCH_SCOPE_TABS) {
      counts[scope.id] = filterSearchResults(
        searchIndex,
        labels,
        lists,
        folders,
        deferredResultsQuery,
        scope.id,
        entityFilter,
      ).length;
    }
    return counts;
  }, [deferredResultsQuery, searchIndex, labels, lists, folders, entityFilter]);

  const entityFilterCounts = useMemo(() => {
    const trimmed = deferredResultsQuery.trim();
    if (!trimmed) return null;
    if (matchScope === "labels" || matchScope === "lists") {
      return null;
    }

    const counts = {} as Record<EntityFilter, number>;
    for (const tab of ENTITY_FILTER_TABS) {
      counts[tab.id] = filterSearchResults(
        searchIndex,
        labels,
        lists,
        folders,
        deferredResultsQuery,
        matchScope,
        tab.id,
      ).length;
    }
    return counts;
  }, [deferredResultsQuery, searchIndex, labels, lists, folders, matchScope]);

  useEffect(() => {
    resultRefs.current = [];

    if (results.length === 0) {
      setActiveIndex(-1);
      activeResultKeyRef.current = null;
      return;
    }

    const preservedKey = activeResultKeyRef.current;
    if (preservedKey) {
      const preservedIndex = results.findIndex(
        (item) => getSearchResultKey(item) === preservedKey,
      );
      setActiveIndex(preservedIndex >= 0 ? preservedIndex : 0);
      return;
    }

    setActiveIndex(0);
  }, [results]);

  useEffect(() => {
    if (activeIndex < 0 || activeIndex >= results.length) {
      activeResultKeyRef.current = null;
      return;
    }

    activeResultKeyRef.current = getSearchResultKey(results[activeIndex]!);
  }, [activeIndex, results]);

  useEffect(() => {
    if (activeIndex < 0) return;

    resultRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, results]);

  function handleResultListPointerMove(event: React.MouseEvent<HTMLUListElement>) {
    if (!(event.target instanceof Element)) return;

    const row = event.target.closest<HTMLElement>("[data-search-result-index]");
    if (!row) return;

    const index = Number(row.dataset.searchResultIndex);
    if (!Number.isInteger(index) || index < 0 || index >= results.length) return;

    setActiveIndex((current) => (current === index ? current : index));
  }

  useEffect(() => {
    if (!isMounted) {
      setMatchScope("all");
      setEntityFilter("all");
      setActiveIndex(-1);
      setDetailsVersion(0);
      setIsLoadingDetails(false);
      setIsHydratingQuery(false);
      setHideRecentPhrasesUntilClear(false);
    }
  }, [isMounted]);

  useEffect(() => {
    if (!open || !isMounted) return;

    const frame = window.requestAnimationFrame(() => {
      focusSearchInputSelectAll();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [open, isMounted]);

  useEffect(() => {
    if (!open) {
      setIsHydratingQuery(false);
      return;
    }

    let cancelled = false;
    setIsHydratingQuery(true);

    void fetchSearchSettings()
      .then(({ query: savedQuery, recentQueries }) => {
        if (cancelled) return;
        const restored = savedQuery.trim();
        setQuery(savedQuery);
        setResultsQuery(savedQuery);
        setRecentSearchPhrases(recentQueries);
        setHideRecentPhrasesUntilClear(restored.length > 0);
        requestAnimationFrame(() => {
          focusSearchInputSelectAll();
        });
      })
      .catch(() => {
        if (cancelled) return;
        setHideRecentPhrasesUntilClear(false);
        requestAnimationFrame(() => {
          focusSearchInputSelectAll();
        });
      })
      .finally(() => {
        if (!cancelled) {
          setIsHydratingQuery(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const timeout = window.setTimeout(() => {
      persistSearchQuery(resultsQueryRef.current);
    }, SEARCH_QUERY_SAVE_MS);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [open, resultsQuery]);

  useEffect(() => {
    if (prevOpenRef.current && !open) {
      persistSearchQuery(resultsQueryRef.current);
    }

    prevOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (
      !open ||
      matchScope === "names" ||
      matchScope === "labels" ||
      matchScope === "lists"
    ) {
      setIsLoadingDetails(false);
      return;
    }

    const tasksNeedingDetailsText = tasks.filter(
      (task) =>
        task.hasDetails &&
        !taskDetailsHasContent(task.details) &&
        !detailsTextCache.has(task.id),
    );

    if (tasksNeedingDetailsText.length === 0) {
      setIsLoadingDetails(false);
      return;
    }

    if (corpusLoadedRef.current) {
      // Corpus already fetched this session; mark missing ids empty so we
      // don't keep re-requesting when hasDetails is stale.
      for (const task of tasksNeedingDetailsText) {
        if (!detailsTextCache.has(task.id)) {
          detailsTextCache.set(task.id, "");
        }
      }
      setIsLoadingDetails(false);
      setDetailsVersion((current) => current + 1);
      return;
    }

    let cancelled = false;
    const requestId = corpusRequestIdRef.current + 1;
    corpusRequestIdRef.current = requestId;
    setIsLoadingDetails(true);

    void fetchSearchCorpus()
      .then((corpusTasks) => {
        if (cancelled || corpusRequestIdRef.current !== requestId) return;

        for (const corpusTask of corpusTasks) {
          detailsTextCache.set(corpusTask.id, corpusTask.detailsText);
        }

        for (const task of tasksNeedingDetailsText) {
          if (!detailsTextCache.has(task.id)) {
            detailsTextCache.set(task.id, "");
          }
        }

        corpusLoadedRef.current = true;
        setDetailsVersion((current) => current + 1);
      })
      .catch(() => {
        if (cancelled || corpusRequestIdRef.current !== requestId) return;
        for (const task of tasksNeedingDetailsText) {
          if (!detailsTextCache.has(task.id)) {
            detailsTextCache.set(task.id, "");
          }
        }
      })
      .finally(() => {
        if (!cancelled && corpusRequestIdRef.current === requestId) {
          setIsLoadingDetails(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, matchScope, tasks]);

  useEffect(() => {
    if (open) return;
    corpusLoadedRef.current = false;
    detailsTextCache.clear();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }

      if (event.key === "ArrowDown") {
        if (results.length === 0) return;
        event.preventDefault();
        moveActiveIndex(1);
        return;
      }

      if (event.key === "ArrowUp") {
        if (results.length === 0) return;
        event.preventDefault();
        moveActiveIndex(-1);
        return;
      }

      if (event.key === "Enter" && activeIndex >= 0) {
        event.preventDefault();
        openActiveResult(event.metaKey || event.ctrlKey);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeIndex, onClose, open, results]);

  function beginSearchOpenHandoff(task: SearchTask) {
    if (!showSplitLayout || previewTask?.id !== task.id) {
      return false;
    }

    const handoffRoot = previewHandoffRef.current;
    if (!handoffRoot) return false;

    const contentSource =
      handoffRoot.querySelector<HTMLElement>(
        "[data-search-preview-handoff-content]",
      ) ?? handoffRoot;

    return runSearchToDetailHandoff({
      sourceEl: contentSource,
      taskId: task.id,
    });
  }

  function selectTask(task: SearchTask, event?: React.MouseEvent) {
    if (
      event &&
      openInNewTabFromClick(
        event,
        buildTodoPath({ kind: "task", taskId: task.id }),
      )
    ) {
      onClose();
      return;
    }

    beginSearchOpenHandoff(task);
    onSelectTask(task.id, task.listId);
    onClose();
  }

  function openTaskInNewWindow(task: SearchTask) {
    const path = buildTodoPath({ kind: "task", taskId: task.id });
    window.open(path, "_blank", "noopener,noreferrer");
    onClose();
  }

  function moveActiveIndex(direction: 1 | -1) {
    if (results.length === 0) return;

    setActiveIndex((current) => {
      if (current < 0) {
        return direction > 0 ? 0 : results.length - 1;
      }

      return direction > 0
        ? Math.min(current + 1, results.length - 1)
        : Math.max(current - 1, 0);
    });
  }

  function selectLabel(labelId: string) {
    onSelectLabel?.(labelId);
    onClose();
  }

  function selectList(listId: string) {
    onSelectList?.(listId);
    onClose();
  }

  function selectFolder(folderId: string) {
    onSelectFolder?.(folderId);
    onClose();
  }

  function openActiveResult(inNewWindow: boolean) {
    const active = activeIndex >= 0 ? results[activeIndex] : null;
    if (!active) return;

    if (active.kind === "label") {
      selectLabel(active.label.id);
      return;
    }

    if (active.kind === "folder") {
      selectFolder(active.folder.id);
      return;
    }

    if (active.kind === "list") {
      selectList(active.list.id);
      return;
    }

    if (inNewWindow) {
      openTaskInNewWindow(active.task);
      return;
    }

    selectTask(active.task);
  }

  function handleMatchScopeChange(scope: MatchScope) {
    setMatchScope(scope);
    requestAnimationFrame(() => {
      focusSearchInputSelectAll();
    });
  }

  function handleEntityFilterChange(filter: EntityFilter) {
    setEntityFilter(filter);
  }

  function handleClearSearch() {
    setQuery("");
    setHideRecentPhrasesUntilClear(false);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }

  function handleRecentPhraseSelect(phrase: string) {
    setQuery(phrase);
    setResultsQuery(phrase);
    requestAnimationFrame(() => {
      focusSearchInputSelectAll();
    });
  }

  function getMatchScopeTabClassName(isActive: boolean) {
    return `inline-flex items-center gap-1.5 rounded-full px-[13px] py-[5px] text-xs font-medium transition-colors cursor-pointer outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 ${
      isActive
        ? "bg-[#4B4B5A] text-white hover:bg-[#4F4F5E] hover:text-white"
        : "bg-zinc-100 text-zinc-600 hover:bg-slate-900 hover:text-white dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-white"
    }`;
  }

  function getEntityFilterTabClassName(isActive: boolean) {
    return `inline-flex items-center gap-1 rounded-[5px] bg-[#f9f9fd] px-[7px] py-[2.5px] text-[10.5px] font-medium transition-colors cursor-pointer outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 ${
      isActive
        ? "bg-slate-150 text-zinc-650 dark:bg-zinc-700 dark:text-zinc-100"
        : "text-zinc-400 hover:bg-slate-150 hover:text-zinc-600 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
    }`;
  }

  const metaPreviewRelatedTasks = useMemo(() => {
    const active = activeIndex >= 0 ? results[activeIndex] : null;
    if (!active) {
      return { tasks: [] as IndexedSearchTask[], total: 0 };
    }
    if (active.kind === "label") {
      const all = getIndexedTasksForLabel(searchIndex, active.label.id);
      return {
        tasks: all.slice(0, META_PREVIEW_RELATED_TASK_LIMIT),
        total: all.length,
      };
    }
    if (active.kind === "list") {
      const all = getIndexedTasksForList(searchIndex, active.list.id);
      return {
        tasks: all.slice(0, META_PREVIEW_RELATED_TASK_LIMIT),
        total: all.length,
      };
    }
    if (active.kind === "folder") {
      const all = getIndexedTasksForFolder(
        searchIndex,
        active.folder.id,
        lists,
      );
      return {
        tasks: all.slice(0, META_PREVIEW_RELATED_TASK_LIMIT),
        total: all.length,
      };
    }
    return { tasks: [] as IndexedSearchTask[], total: 0 };
  }, [activeIndex, lists, results, searchIndex]);

  if (!isMounted) return null;

  const trimmedResultsQuery = deferredResultsQuery.trim();
  const highlightQuery = trimmedResultsQuery;
  const activeResult = activeIndex >= 0 ? results[activeIndex] : null;
  const previewTask =
    activeResult?.kind === "task" ? activeResult.task : null;
  const showSplitLayout = trimmedResultsQuery.length > 0 && results.length > 0;
  const emptyStateMessage =
    matchScope === "names"
      ? "Start typing to search task and note names"
      : matchScope === "content"
        ? "Start typing to search content"
        : matchScope === "labels"
          ? "Start typing to search label names"
          : matchScope === "lists"
            ? "Start typing to search list and folder names"
            : "Start typing to search names, content, labels, lists, and folders";
  const noResultsMessage =
    matchScope === "labels"
      ? "No labels found"
      : matchScope === "lists"
        ? "No lists or folders found"
        : entityFilter === "notes"
          ? "No notes found"
          : entityFilter === "tasks"
            ? "No tasks found"
            : "No results found";
  const showRecentPhraseRow =
    !query.trim() &&
    !isHydratingQuery &&
    !hideRecentPhrasesUntilClear &&
    recentSearchPhrases.length > 0;

  const isSearchingContent = matchScope === "content" || matchScope === "all";
  const showResultsSkeleton =
    isHydratingQuery ||
    (isLoadingDetails && Boolean(trimmedResultsQuery) && isSearchingContent);
  const taskOnlyResults = results
    .filter((item): item is { kind: "task"; task: IndexedSearchTask } =>
      item.kind === "task",
    )
    .map((item) => item.task);
  const labelOnlyResults = results.filter((item) => item.kind === "label");
  const folderOnlyResults = results.filter((item) => item.kind === "folder");
  const listOnlyResults = results.filter((item) => item.kind === "list");
  const { tasks: taskSectionResults, notes: noteSectionResults } =
    groupSearchResultsByEntityType(taskOnlyResults);
  const showEntitySections =
    shouldPartitionResultsByEntityType(entityFilter) &&
    matchScope !== "labels" &&
    matchScope !== "lists" &&
    taskSectionResults.length > 0 &&
    noteSectionResults.length > 0;
  const notesOnlyResults =
    noteSectionResults.length > 0 && taskSectionResults.length === 0;
  const tasksOnlyResults =
    taskSectionResults.length > 0 && noteSectionResults.length === 0;
  const showNotesSectionHeader =
    (entityFilter === "notes" || notesOnlyResults) &&
    noteSectionResults.length > 0;
  const showTasksSectionHeader =
    (entityFilter === "tasks" || tasksOnlyResults) &&
    taskSectionResults.length > 0;
  const showEntityFilterBar =
    Boolean(trimmedResultsQuery) &&
    Boolean(entityFilterCounts) &&
    matchScope !== "labels" &&
    matchScope !== "lists";
  const origin = revealOrigin ?? getDefaultSearchRevealOrigin();

  function renderSearchResultSections() {
    const items: ReactNode[] = [];

    const appendSectionHeader = (
      sectionLabel: string,
      count: number,
      icon: ReactNode,
    ) => {
      items.push(
        <li
          key={`section-${sectionLabel}`}
          role="presentation"
          className="px-4 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-[0.04em] text-zinc-500 dark:text-zinc-500"
        >
          <span className="inline-flex items-center gap-1.5">
            {icon}
            <span>
              {sectionLabel} · {count}
            </span>
          </span>
        </li>,
      );
    };

    const findTaskResultIndex = (task: IndexedSearchTask) =>
      results.findIndex(
        (item) => item.kind === "task" && item.task.id === task.id,
      );

    const appendResultGroup = (
      group: IndexedSearchTask[],
      sectionLabel: string | null,
    ) => {
      if (group.length === 0) return;

      if (sectionLabel) {
        appendSectionHeader(
          sectionLabel,
          group.length,
          sectionLabel === "Tasks" ? (
            <BsListTask className="size-3 shrink-0" aria-hidden="true" />
          ) : (
            <PiNoteLight
              className="size-3 shrink-0"
              style={{ transform: "scaleX(0.785)" }}
              strokeWidth={0.2}
              aria-hidden="true"
            />
          ),
        );
      }

      group.forEach((task) => {
        const index = findTaskResultIndex(task);
        if (index < 0) return;

        const prevResult = index > 0 ? results[index - 1] : null;
        const isFirstCompleted =
          task.completed &&
          (index === 0 ||
            prevResult?.kind !== "task" ||
            !prevResult.task.completed);

        if (isFirstCompleted) {
          items.push(
            <li
              key={`completed-before-${task.id}`}
              role="presentation"
              className="px-4 pb-1 pt-[10px] text-[10px] font-medium text-[#999999]"
            >
              Completed
            </li>,
          );
        }

        const isCompleting = completingTaskIds?.has(task.id) ?? false;
        const isCheckAnimating = checkAnimatingTaskIds?.has(task.id) ?? false;

        items.push(
          <SearchModalResultRow
            key={task.id}
            task={task}
            index={index}
            activeIndex={activeIndex}
            highlightQuery={highlightQuery}
            matchScope={matchScope}
            isCompleting={isCompleting}
            isCheckAnimating={isCheckAnimating}
            onMouseEnter={() => setActiveIndex(index)}
            onSelect={(event) => selectTask(task, event)}
            onToggleTask={onToggleTask}
            resultRef={(element) => {
              resultRefs.current[index] = element;
            }}
          />,
        );
      });
    };

    if (labelOnlyResults.length > 0) {
      appendSectionHeader(
        "Labels",
        labelOnlyResults.length,
        <IoMdPricetag className="size-3 shrink-0 text-[#d4d4ea]" aria-hidden />,
      );
      labelOnlyResults.forEach((item) => {
        const index = results.indexOf(item);
        const resultKey = getSearchResultKey(item);
        items.push(
          <SearchModalLabelResultRow
            key={resultKey}
            label={item.label}
            resultKey={resultKey}
            index={index}
            activeIndex={activeIndex}
            highlightQuery={highlightQuery}
            onMouseEnter={() => setActiveIndex(index)}
            onSelect={() => selectLabel(item.label.id)}
            resultRef={(element) => {
              resultRefs.current[index] = element;
            }}
          />,
        );
      });
    }

    if (folderOnlyResults.length > 0) {
      appendSectionHeader(
        "Folders",
        folderOnlyResults.length,
        <SidebarFolderIcon className="h-3 w-[13px] shrink-0" />,
      );
      folderOnlyResults.forEach((item) => {
        const index = results.indexOf(item);
        const resultKey = getSearchResultKey(item);
        items.push(
          <SearchModalFolderResultRow
            key={resultKey}
            folder={item.folder}
            resultKey={resultKey}
            index={index}
            activeIndex={activeIndex}
            highlightQuery={highlightQuery}
            onMouseEnter={() => setActiveIndex(index)}
            onSelect={() => selectFolder(item.folder.id)}
            resultRef={(element) => {
              resultRefs.current[index] = element;
            }}
          />,
        );
      });
    }

    if (listOnlyResults.length > 0) {
      appendSectionHeader(
        "Lists",
        listOnlyResults.length,
        <LuList className="size-3 shrink-0" aria-hidden />,
      );
      listOnlyResults.forEach((item) => {
        const index = results.indexOf(item);
        const resultKey = getSearchResultKey(item);
        items.push(
          <SearchModalListResultRow
            key={resultKey}
            list={item.list}
            resultKey={resultKey}
            index={index}
            activeIndex={activeIndex}
            highlightQuery={highlightQuery}
            onMouseEnter={() => setActiveIndex(index)}
            onSelect={() => selectList(item.list.id)}
            resultRef={(element) => {
              resultRefs.current[index] = element;
            }}
          />,
        );
      });
    }

    if (showEntitySections) {
      const { openTasks, completedTasks } =
        splitSearchTaskSections(taskOnlyResults);

      if (openTasks.length > 0) {
        appendResultGroup(openTasks, "Tasks");
      }
      appendResultGroup(noteSectionResults, "Notes");
      if (completedTasks.length > 0) {
        appendResultGroup(completedTasks, null);
      }
      return items;
    }

    if (showTasksSectionHeader) {
      const { openTasks, completedTasks } =
        splitSearchTaskSections(taskOnlyResults);
      if (openTasks.length > 0) {
        appendResultGroup(openTasks, "Tasks");
      }
      if (completedTasks.length > 0) {
        appendResultGroup(completedTasks, null);
      }
      return items;
    }

    if (showNotesSectionHeader) {
      appendResultGroup(noteSectionResults, "Notes");
      return items;
    }

    if (taskOnlyResults.length > 0) {
      appendResultGroup(taskOnlyResults, null);
    }

    return items;
  }
  const revealStyle = {
    "--search-reveal-x": `${origin.x}px`,
    "--search-reveal-y": `${origin.y}px`,
  } as CSSProperties;

  return (
    <div
      className={`search-modal-overlay fixed inset-0 z-10000 flex items-start justify-center p-4 pt-[8vh] ${
        isMounted ? "is-visible" : ""
      }`}
      style={revealStyle}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-modal-title"
        className={`search-modal-panel search-modal-window relative flex max-h-[min(75vh,600px)] w-full max-w-4xl flex-col overflow-hidden bg-white dark:bg-zinc-900 ${
          isEntered ? "is-entered" : ""
        }`}
        style={revealStyle}
      >
        <div className="shrink-0 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <h2 id="search-modal-title" className="sr-only">
            Search tasks
          </h2>
          <div className="flex items-center gap-2">
            <BiSearch className="size-5 shrink-0 text-zinc-400" />
            <input
              ref={inputRef}
              type="search"
              autoFocus
              value={query}
              onChange={(event) => {
                const next = event.target.value;
                setQuery(next);
                setResultsQuery(next);
              }}
              placeholder="Search tasks and notes"
              className="search-modal-query-input h-[35px] min-w-0 flex-1 appearance-none bg-transparent text-[16px] text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-50 [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
            />
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleClearSearch}
                className="cursor-pointer text-[12px] mt-[1px] font-medium text-zinc-500 transition-colors hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300"
              >
                Clear
              </button>
              <SearchModalEscapeCloseButton onClose={onClose} />
            </div>
          </div>
          {showRecentPhraseRow ? (
            <SearchModalRecentPhrases
              phrases={recentSearchPhrases}
              onSelect={handleRecentPhraseSelect}
            />
          ) : null}
          {showEntityFilterBar ? (
            <div
              className="mt-2 flex flex-wrap items-center gap-2"
              role="tablist"
              aria-label="Show tasks or notes"
            >
              {ENTITY_FILTER_TABS.map((tab) => {
                const count = entityFilterCounts?.[tab.id] ?? 0;
                const isActive = entityFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleEntityFilterChange(tab.id)}
                    className={getMatchScopeTabClassName(isActive)}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={
                        isActive
                          ? "text-white/85"
                          : "text-zinc-400 dark:text-zinc-500"
                      }
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
          <div
            className={`${
              showEntityFilterBar ? "mt-2.5" : showRecentPhraseRow ? "mt-1.5" : "mt-2"
            } flex flex-wrap items-center gap-1`}
            role="tablist"
            aria-label="Match in"
          >
            {MATCH_SCOPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={matchScope === tab.id}
                onClick={() => handleMatchScopeChange(tab.id)}
                className={getEntityFilterTabClassName(matchScope === tab.id)}
              >
                <span>{tab.label}</span>
                {matchScopeCounts ? (
                  <span
                    className={
                      matchScope === tab.id
                        ? "text-zinc-500 dark:text-zinc-300"
                        : "text-zinc-400 dark:text-zinc-500"
                    }
                  >
                    {matchScopeCounts[tab.id]}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>

        <div className="search-modal-body min-h-0 flex-1">
          <div className="search-modal-body-inner flex min-h-0 flex-col">
            <div
              className={`min-h-0 w-full transition-opacity ${
                isFiltering ? "opacity-70" : "opacity-100"
              } ${
                showSplitLayout || showResultsSkeleton
                  ? "flex min-h-0 flex-1 flex-col overflow-hidden"
                  : "flex justify-center overflow-y-auto"
              }`}
            >
          {showResultsSkeleton ? (
            <SearchModalResultsSkeleton
              splitLayout={Boolean(trimmedResultsQuery) || isHydratingQuery}
            />
          ) : !trimmedResultsQuery ? (
            <p className="px-4 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              {emptyStateMessage}
            </p>
          ) : results.length === 0 ? (
            <p className="px-4 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              {noResultsMessage}
            </p>
          ) : (
            <>
              <div className="flex h-full min-h-0 min-w-0 flex-1">
                <div className="search-modal-results-scroll scrollbar-thin flex min-h-0 w-[calc(42%-20px)] shrink-0 flex-col overflow-y-auto border-r border-zinc-200 dark:border-zinc-800">
                  <ul
                    role="listbox"
                    aria-activedescendant={
                      activeIndex >= 0 && results[activeIndex]
                        ? `search-result-${getSearchResultKey(results[activeIndex]!)}`
                        : undefined
                    }
                    onMouseMove={handleResultListPointerMove}
                  >
                    {renderSearchResultSections()}
                  </ul>
                  {results.length >= SEARCH_RESULT_LIMIT && (
                    <p className="px-4 py-3 text-xs text-zinc-400 dark:text-zinc-500">
                      Showing first {SEARCH_RESULT_LIMIT} matches
                    </p>
                  )}
                </div>

                <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[#fefeff] dark:bg-zinc-950/40">
                  {previewTask ? (
                    <SearchTaskPreviewPanel
                      key={previewTask.id}
                      task={previewTask}
                      highlightQuery={highlightQuery}
                      handoffRef={previewHandoffRef}
                      onOpenTask={(task) => selectTask(task)}
                      onClose={onClose}
                    />
                  ) : (
                    <SearchModalMetaPreviewPanel
                      key={
                        activeResult
                          ? getSearchResultKey(activeResult)
                          : "search-preview-empty"
                      }
                      result={activeResult}
                      highlightQuery={highlightQuery}
                      relatedTasks={metaPreviewRelatedTasks.tasks}
                      relatedTasksTotal={metaPreviewRelatedTasks.total}
                      onOpen={
                        activeResult?.kind === "label"
                          ? () => selectLabel(activeResult.label.id)
                          : activeResult?.kind === "folder"
                            ? () => selectFolder(activeResult.folder.id)
                            : activeResult?.kind === "list"
                              ? () => selectList(activeResult.list.id)
                              : undefined
                      }
                      onOpenTask={(task) => selectTask(task)}
                    />
                  )}
                </div>
              </div>
            </>
          )}
            </div>
          </div>
        </div>
        <SearchModalFooter resultCount={results.length} />
      </div>
    </div>
  );
}
