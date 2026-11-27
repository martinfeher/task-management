"use client";

import {
  useDeferredValue,
  useEffect,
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
  fetchLastSearchQuery,
  saveLastSearchQuery,
} from "@/lib/search-settings-api";
import { TaskCompletionCheckbox } from "./task-completion-checkbox";
import { TaskListImageThumbs } from "./task-list-image-thumbs";
import {
  highlightSearchMatch,
  SEARCH_MODAL_CONTEXT_HIGHLIGHT_CLASS,
  SEARCH_MODAL_HIGHLIGHT_CLASS,
} from "@/lib/highlight-search-match";
import {
  getLabelColor,
  getLabelPillClassName,
  getLabelPillStyle,
} from "@/lib/label-colors";
import { getListColor } from "@/lib/list-colors";
import { runSearchToDetailHandoff } from "@/lib/search-to-detail-handoff";
import type { SearchTask, TaskLabel } from "./todo-app";
import {
  SearchModalPreviewContentSkeleton,
  SearchModalResultsSkeleton,
} from "./search-modal-skeleton";

type SearchModalProps = {
  open: boolean;
  revealOrigin?: { x: number; y: number } | null;
  tasks: SearchTask[];
  completingTaskIds?: Set<string>;
  checkAnimatingTaskIds?: Set<string>;
  onClose: () => void;
  onSelectTask: (taskId: string, listId: string) => void;
  onToggleTask: (taskId: string) => void;
};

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
  "rounded-[20px] bg-[#f4f4f9] dark:bg-zinc-800";
const SEARCH_MODAL_RESULT_HIGHLIGHT_ROW_HOVER_CLASS =
  "hover:rounded-[20px] hover:bg-[#f4f4f9] dark:hover:bg-zinc-800/50";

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
  return nameMatch || contentMatch || labelMatch || listMatch;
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
            SEARCH_MODAL_HIGHLIGHT_CLASS,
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

function SearchModalEscapeCloseButton({ onClose }: { onClose: () => void }) {
  const closeButtonTransition =
    "duration-400 ease-[cubic-bezier(0,0,0.2,1)]";

  return (
    <button
      type="button"
      aria-label="Close search"
      onClick={onClose}
      className={`group relative inline-flex size-[30px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[#d8d8df] bg-white text-[10px] leading-none tracking-normal text-[#6b6b75] shadow-[0_1px_0_#e8e8ed] transition-[border-radius,background-color,border-color,box-shadow,color] ${closeButtonTransition} hover:rounded-full hover:border-transparent hover:bg-zinc-200/30 hover:text-zinc-600 hover:shadow-none dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-400 dark:shadow-[0_1px_0_#3f3f46] dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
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
  unblurCompleted: boolean;
  isCompleting: boolean;
  isCheckAnimating: boolean;
  onMouseEnter: () => void;
  onSelect: (event: React.MouseEvent<HTMLLIElement>) => void;
  onToggleTask: (taskId: string) => void;
  resultRef: (element: HTMLLIElement | null) => void;
};

function SearchModalResultRow({
  task,
  index,
  activeIndex,
  highlightQuery,
  matchScope,
  unblurCompleted,
  isCompleting,
  isCheckAnimating,
  onMouseEnter,
  onSelect,
  onToggleTask,
  resultRef,
}: SearchModalResultRowProps) {
  const dueDateLabel = formatSearchResultDueDate(task.dueDate);
  const metaLabel = task.isNote
    ? `Note in ${task.listName}`
    : dueDateLabel
      ? `${task.listName} · ${dueDateLabel}`
      : task.listName;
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
        task.completed && !unblurCompleted ? "blur-[1px]" : ""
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
            className="mt-1.5"
          />
        ) : null}
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-xs text-zinc-400 dark:text-zinc-500">
            {metaLabel}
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
        className="border-b border-zinc-100 bg-[#fefeff] px-3 py-2.5 text-left transition-colors hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-950/40 dark:hover:bg-zinc-800/50 cursor-pointer"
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

        <div className="flex items-center gap-2">
            <LuList
              className="size-[14px] shrink-0 mt-[3.5px]"
              style={{ color: getListColor({ color: task.listColor ?? null }) }}
              aria-hidden="true"
            />
            <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
            {task.isNote ? (
              <>
                <span className="text-zinc-300">Note in </span>
                {task.listName}
              </>
            ) : (
              task.listName
            )}
          </p>
        </div>
      </button>
      <button
        type="button"
        data-search-preview-handoff-content
        onClick={(event) => handleOpenTask(event)}
        className="min-h-0 flex-1 overflow-y-auto bg-[#fefeff] px-3.5 py-1.5 text-left transition-colors hover:bg-zinc-100/60 dark:bg-zinc-950/40 dark:hover:bg-zinc-800/30 cursor-pointer"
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

export function SearchModal({
  open,
  revealOrigin = null,
  tasks,
  completingTaskIds,
  checkAnimatingTaskIds,
  onClose,
  onSelectTask,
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
  const activeTaskIdRef = useRef<string | null>(null);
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

  const searchIndex = useMemo(
    () => (isMounted ? buildSearchIndex(tasks) : []),
    [isMounted, tasks, detailsVersion],
  );

  const results = useMemo(() => {
    const filtered = filterTasks(
      searchIndex,
      deferredResultsQuery,
      matchScope,
      entityFilter,
    );
    if (!shouldPartitionResultsByEntityType(entityFilter)) {
      return filtered;
    }
    return partitionSearchResults(filtered);
  }, [deferredResultsQuery, searchIndex, matchScope, entityFilter]);

  const matchScopeCounts = useMemo(() => {
    const trimmed = deferredResultsQuery.trim();
    if (!trimmed) return null;

    const counts = {} as Record<MatchScope, number>;
    for (const scope of MATCH_SCOPE_TABS) {
      counts[scope.id] = filterTasks(
        searchIndex,
        deferredResultsQuery,
        scope.id,
        entityFilter,
      ).length;
    }
    return counts;
  }, [deferredResultsQuery, searchIndex, entityFilter]);

  const entityFilterCounts = useMemo(() => {
    const trimmed = deferredResultsQuery.trim();
    if (!trimmed) return null;

    const counts = {} as Record<EntityFilter, number>;
    for (const tab of ENTITY_FILTER_TABS) {
      counts[tab.id] = filterTasks(
        searchIndex,
        deferredResultsQuery,
        matchScope,
        tab.id,
      ).length;
    }
    return counts;
  }, [deferredResultsQuery, searchIndex, matchScope]);

  useEffect(() => {
    resultRefs.current = [];

    if (results.length === 0) {
      setActiveIndex(-1);
      activeTaskIdRef.current = null;
      return;
    }

    const preservedId = activeTaskIdRef.current;
    if (preservedId) {
      const preservedIndex = results.findIndex((task) => task.id === preservedId);
      setActiveIndex(preservedIndex >= 0 ? preservedIndex : 0);
      return;
    }

    setActiveIndex(0);
  }, [results]);

  useEffect(() => {
    if (activeIndex < 0 || activeIndex >= results.length) {
      activeTaskIdRef.current = null;
      return;
    }

    activeTaskIdRef.current = results[activeIndex]?.id ?? null;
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

    void fetchLastSearchQuery()
      .then((savedQuery) => {
        if (cancelled) return;
        setQuery(savedQuery);
        setResultsQuery(savedQuery);
        requestAnimationFrame(() => {
          focusSearchInputSelectAll();
        });
      })
      .catch(() => {
        if (cancelled) return;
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
      void saveLastSearchQuery(resultsQueryRef.current).catch(() => {});
    }, SEARCH_QUERY_SAVE_MS);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [open, resultsQuery]);

  useEffect(() => {
    if (prevOpenRef.current && !open) {
      void saveLastSearchQuery(resultsQueryRef.current).catch(() => {});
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
        openActiveTask(event.metaKey || event.ctrlKey);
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

  function openActiveTask(inNewWindow: boolean) {
    const task = activeIndex >= 0 ? results[activeIndex] : null;
    if (!task) return;

    if (inNewWindow) {
      openTaskInNewWindow(task);
      return;
    }

    selectTask(task);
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
    requestAnimationFrame(() => {
      inputRef.current?.focus();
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

  if (!isMounted) return null;

  const trimmedResultsQuery = deferredResultsQuery.trim();
  const highlightQuery = trimmedResultsQuery;
  const previewTask = activeIndex >= 0 ? (results[activeIndex] ?? null) : null;
  const unblurCompleted = Boolean(previewTask?.completed);
  const showSplitLayout = trimmedResultsQuery.length > 0 && results.length > 0;
  const emptyStateMessage =
    matchScope === "names"
      ? "Start typing to search task and note names"
      : matchScope === "content"
        ? "Start typing to search content"
        : matchScope === "labels"
          ? "Start typing to search label names"
          : matchScope === "lists"
            ? "Start typing to search list names"
            : "Start typing to search names, content, labels, and lists";
  const noResultsMessage =
    entityFilter === "notes"
      ? "No notes found"
      : entityFilter === "tasks"
        ? "No tasks found"
        : "No results found";
  const isSearchingContent = matchScope === "content" || matchScope === "all";
  const showResultsSkeleton =
    isHydratingQuery ||
    (isLoadingDetails && Boolean(trimmedResultsQuery) && isSearchingContent);
  const { tasks: taskSectionResults, notes: noteSectionResults } =
    groupSearchResultsByEntityType(results);
  const showEntitySections =
    shouldPartitionResultsByEntityType(entityFilter) &&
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
    Boolean(trimmedResultsQuery) && Boolean(entityFilterCounts);
  const origin = revealOrigin ?? getDefaultSearchRevealOrigin();

  function renderSearchResultSections() {
    const items: ReactNode[] = [];

    const appendResultGroup = (
      group: IndexedSearchTask[],
      sectionLabel: string | null,
    ) => {
      if (group.length === 0) return;

      if (sectionLabel) {
        items.push(
          <li
            key={`section-${sectionLabel}`}
            role="presentation"
            className="px-4 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-[0.04em] text-zinc-500 dark:text-zinc-500"
          >
            <span className="inline-flex items-center gap-1.5">
              {sectionLabel === "Tasks" ? (
                <BsListTask
                  className="size-3 shrink-0"
                  aria-hidden="true"
                />
              ) : sectionLabel === "Notes" ? (
                <PiNoteLight
                  className="size-3 shrink-0"
                  style={{ transform: "scaleX(0.785)" }}
                  strokeWidth={0.2}
                  aria-hidden="true"
                />
              ) : null}
              <span>
                {sectionLabel} · {group.length}
              </span>
            </span>
          </li>,
        );
      }

      group.forEach((task) => {
        const index = results.indexOf(task);
        if (index < 0) return;

        const isFirstCompleted =
          task.completed &&
          (index === 0 || !results[index - 1]?.completed);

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
            unblurCompleted={unblurCompleted}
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

    if (showEntitySections) {
      const { openTasks, completedTasks } = splitSearchTaskSections(results);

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
      const { openTasks, completedTasks } = splitSearchTaskSections(results);
      if (openTasks.length > 0) {
        appendResultGroup(openTasks, "Tasks");
      }
      if (completedTasks.length > 0) {
        appendResultGroup(completedTasks, null);
      }
      return items;
    }

    if (showNotesSectionHeader) {
      appendResultGroup(results, "Notes");
      return items;
    }

    appendResultGroup(results, null);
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
            className={`${showEntityFilterBar ? "mt-2.5" : "mt-2"} flex flex-wrap items-center gap-1`}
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
                      activeIndex >= 0
                        ? `search-result-${results[activeIndex]?.id}`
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
                  <SearchTaskPreviewPanel
                    key={previewTask?.id ?? "search-preview-empty"}
                    task={previewTask}
                    highlightQuery={highlightQuery}
                    handoffRef={previewHandoffRef}
                    onOpenTask={(task) => selectTask(task)}
                    onClose={onClose}
                  />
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
