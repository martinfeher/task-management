"use client";

import {
  Fragment,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { BiSearch } from "react-icons/bi";
import {
  LuArrowDown,
  LuArrowUp,
  LuCommand,
  LuCornerDownLeft,
  LuX,
} from "react-icons/lu";
import { TASK_DETAILS_HEADER_ICON_HOVER_CLASS } from "@/lib/task-details-header-icon-hover";
import { fetchTaskById } from "@/lib/task-details-api";
import { buildTodoPath } from "@/lib/todo-routes";
import { openInNewTabFromClick } from "@/lib/open-in-new-tab";
import { taskDetailsHasContent } from "@/lib/task-details-content";
import {
  fetchLastSearchQuery,
  saveLastSearchQuery,
} from "@/lib/search-settings-api";
import { TaskCompletionCheckbox } from "./task-completion-checkbox";
import { highlightSearchMatch } from "@/lib/highlight-search-match";
import {
  getLabelColor,
  getLabelPillClassName,
  getLabelPillStyle,
} from "@/lib/label-colors";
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
const detailsCache = new Map<string, string>();

type SearchScope = "all" | "names" | "content" | "tasks" | "notes";

const SEARCH_SCOPE_TABS: { id: SearchScope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "names", label: "Names" },
  { id: "content", label: "Content" },
  { id: "tasks", label: "Task" },
  { id: "notes", label: "Notes" },
];

const SEARCH_LABEL_PILL_MAX_WIDTH_PX = 80;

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

        return (
          <span
            key={item.id}
            className={`${getLabelPillClassName(palette)} inline-block`}
            style={{
              ...getLabelPillStyle(palette),
              maxWidth: SEARCH_LABEL_PILL_MAX_WIDTH_PX,
            }}
            title={item.label}
          >
            {item.label}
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
  normalizedDetails: string;
  plainDetails: string;
};

function detailsToPlainText(details: string): string {
  if (!details.trim()) return "";

  const container = document.createElement("div");
  container.innerHTML = details;
  return (container.textContent ?? "").replace(/\s+/g, " ").trim();
}

function getEffectiveDetails(task: SearchTask): string {
  if (taskDetailsHasContent(task.details)) {
    return task.details;
  }

  return detailsCache.get(task.id) ?? "";
}

function buildSearchIndex(tasks: SearchTask[]) {
  return tasks.map((task) => {
    const plainDetails = detailsToPlainText(getEffectiveDetails(task));

    return {
      ...task,
      normalizedName: task.name.toLowerCase(),
      plainDetails,
      normalizedDetails: plainDetails.toLowerCase(),
    };
  });
}

function taskMatchesEntityType(
  task: IndexedSearchTask,
  scope: SearchScope,
) {
  if (scope === "tasks") return !task.isNote;
  if (scope === "notes") return task.isNote;
  return true;
}

function taskMatchesScope(
  task: IndexedSearchTask,
  query: string,
  scope: SearchScope,
) {
  if (!taskMatchesEntityType(task, scope)) return false;

  const trimmed = query.trim().toLowerCase();
  const nameMatch = task.normalizedName.includes(trimmed);
  const contentMatch = task.normalizedDetails.includes(trimmed);

  if (scope === "names") return nameMatch;
  if (scope === "content") return contentMatch;
  return nameMatch || contentMatch;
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
  scope: SearchScope,
) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return 0;

  const nameScore = getNameMatchRelevance(task.normalizedName, trimmed);
  const contentScore = getContentMatchRelevance(task.normalizedDetails, trimmed);

  if (scope === "names") return nameScore;
  if (scope === "content") return contentScore;

  if (nameScore > 0) return nameScore;
  return contentScore;
}

function compareSearchResults(
  left: IndexedSearchTask,
  right: IndexedSearchTask,
  query: string,
  scope: SearchScope,
) {
  const scoreDelta =
    getSearchRelevanceScore(right, query, scope) -
    getSearchRelevanceScore(left, query, scope);

  if (scoreDelta !== 0) return scoreDelta;

  return left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
}

function filterTasks(
  index: IndexedSearchTask[],
  query: string,
  scope: SearchScope,
) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const openMatches: IndexedSearchTask[] = [];
  const completedMatches: IndexedSearchTask[] = [];

  for (const task of index) {
    if (!taskMatchesScope(task, trimmed, scope)) continue;

    if (task.completed) {
      completedMatches.push(task);
    } else {
      openMatches.push(task);
    }
  }

  openMatches.sort((left, right) => compareSearchResults(left, right, trimmed, scope));
  completedMatches.sort((left, right) =>
    compareSearchResults(left, right, trimmed, scope),
  );

  return [...openMatches, ...completedMatches].slice(0, SEARCH_RESULT_LIMIT);
}

function SearchModalShortcutKey({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-[1.0625rem] min-w-[1.0625rem] items-center justify-center rounded-[4.25px] border border-zinc-150 bg-white px-[0.2125rem] text-zinc-400 shadow-[0_1px_0_#e4e4e7] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:shadow-[0_1px_0_#3f3f46]">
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
    <div className="flex items-center gap-1.5 text-[11.5px] text-[#a4a4ba]! ">
      <span>{label}</span>
      <span className="flex items-center">{children}</span>
    </div>
  );
}

function SearchModalFooter() {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-8 gap-y-2 rounded-b-[24px] border-t border-zinc-200 bg-zinc-100/40 px-6 py-[12px] text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-400">
      <SearchModalFooterAction label="Select">
        <SearchModalShortcutKey>
          <LuArrowUp className="size-[0.74375rem]" aria-hidden="true" />
        </SearchModalShortcutKey>
        <SearchModalShortcutKey>
          <LuArrowDown className="size-[0.74375rem]" aria-hidden="true" />
        </SearchModalShortcutKey>
      </SearchModalFooterAction>
      <SearchModalFooterAction label="Open">
        <SearchModalShortcutKey>
          <LuCornerDownLeft className="size-[0.74375rem]" aria-hidden="true" />
        </SearchModalShortcutKey>
      </SearchModalFooterAction>
      <SearchModalFooterAction label="Open in New Window">
        <SearchModalShortcutKey>
          <LuCommand className="size-[0.6375rem]" aria-hidden="true" />
        </SearchModalShortcutKey>
        <SearchModalShortcutKey>
          <LuCornerDownLeft className="size-[0.74375rem]" aria-hidden="true" />
        </SearchModalShortcutKey>
      </SearchModalFooterAction>
    </div>
  );
}

type SearchTaskPreviewPanelProps = {
  task: SearchTask | null;
  handoffRef?: RefObject<HTMLDivElement | null>;
  onOpenTask?: (task: SearchTask) => void;
  onClose?: () => void;
};

function SearchTaskPreviewPanel({
  task,
  handoffRef,
  onOpenTask,
  onClose,
}: SearchTaskPreviewPanelProps) {
  const taskId = task?.id ?? null;
  const details = task?.details ?? "";
  const hasDetails = task?.hasDetails ?? false;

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

    if (!hasDetails) {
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
        setFetchedDetails(loaded);
      })
      .catch(() => {
        if (cancelled) return;
        detailsCache.set(taskId, "");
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
  }, [taskId, details, hasDetails, hasLoadedDetails]);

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
  const hasContent = taskDetailsHasContent(previewDetails);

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
        className="border-b border-zinc-100 bg-[#fcfcfe] px-3 py-2.5 text-left transition-colors hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-950/40 dark:hover:bg-zinc-800/50 cursor-pointer"
      >
        <h3
          className={`text-lg font-semibold leading-snug ${
            task.completed
              ? "text-zinc-400 dark:text-zinc-500"
              : "text-zinc-900 dark:text-zinc-50"
          }`}
        >
          {task.name}
        </h3>
        <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
          {task.listName}
        </p>
      </button>
      <button
        type="button"
        data-search-preview-handoff-content
        onClick={(event) => handleOpenTask(event)}
        className="min-h-0 flex-1 overflow-y-auto bg-[#fafafc] px-3.5 py-1.5 text-left transition-colors hover:bg-zinc-100/60 dark:bg-zinc-950/40 dark:hover:bg-zinc-800/30 cursor-pointer"
      >
        {isLoading ? (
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
              <div
                className="search-result-content-preview task-details-editor pointer-events-none w-full text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"
                dangerouslySetInnerHTML={{ __html: previewDetails }}
              />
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
  const [searchScope, setSearchScope] = useState<SearchScope>("all");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [detailsVersion, setDetailsVersion] = useState(0);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isHydratingQuery, setIsHydratingQuery] = useState(false);
  const [isMounted, setIsMounted] = useState(open);
  const [isEntered, setIsEntered] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRefs = useRef<(HTMLLIElement | null)[]>([]);
  const pendingDetailFetchesRef = useRef(new Set<string>());
  const queryRef = useRef(query);
  const previewHandoffRef = useRef<HTMLDivElement>(null);
  const prevOpenRef = useRef(false);
  const isFiltering = query !== deferredQuery;

  queryRef.current = query;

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

  const results = useMemo(
    () => filterTasks(searchIndex, deferredQuery, searchScope),
    [deferredQuery, searchIndex, searchScope],
  );

  useEffect(() => {
    setActiveIndex(results.length > 0 ? 0 : -1);
    resultRefs.current = [];
  }, [results]);

  useEffect(() => {
    if (activeIndex < 0) return;

    resultRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, results]);

  useEffect(() => {
    if (!isMounted) {
      setSearchScope("all");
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
      void saveLastSearchQuery(query).catch(() => {});
    }, SEARCH_QUERY_SAVE_MS);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [open, query]);

  useEffect(() => {
    if (prevOpenRef.current && !open) {
      void saveLastSearchQuery(queryRef.current).catch(() => {});
    }

    prevOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open || searchScope === "names") {
      setIsLoadingDetails(false);
      return;
    }

    const tasksNeedingDetails = tasks.filter(
      (task) =>
        task.hasDetails &&
        !taskDetailsHasContent(getEffectiveDetails(task)) &&
        !pendingDetailFetchesRef.current.has(task.id),
    );

    if (tasksNeedingDetails.length === 0) {
      setIsLoadingDetails(false);
      return;
    }

    let cancelled = false;
    setIsLoadingDetails(true);

    for (const task of tasksNeedingDetails) {
      pendingDetailFetchesRef.current.add(task.id);
    }

    void Promise.all(
      tasksNeedingDetails.map((task) =>
        fetchTaskById(task.id)
          .then((fetched) => {
            if (cancelled) return;
            detailsCache.set(task.id, fetched?.details ?? "");
            setDetailsVersion((current) => current + 1);
          })
          .catch(() => {
            detailsCache.set(task.id, "");
          })
          .finally(() => {
            pendingDetailFetchesRef.current.delete(task.id);
          }),
      ),
    ).finally(() => {
      if (!cancelled) {
        setIsLoadingDetails(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, searchScope, tasks]);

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

  function handleSearchScopeChange(scope: SearchScope) {
    setSearchScope(scope);
    requestAnimationFrame(() => {
      focusSearchInputSelectAll();
    });
  }

  if (!isMounted) return null;

  const trimmedQuery = query.trim();
  const highlightQuery = deferredQuery.trim();
  const previewTask = activeIndex >= 0 ? (results[activeIndex] ?? null) : null;
  const unblurCompleted = Boolean(previewTask?.completed);
  const showSplitLayout = trimmedQuery.length > 0 && results.length > 0;
  const emptyStateMessage =
    searchScope === "names"
      ? "Start typing to search task and note names"
      : searchScope === "content"
        ? "Start typing to search content"
        : searchScope === "tasks"
          ? "Start typing to search tasks"
          : searchScope === "notes"
            ? "Start typing to search notes"
            : "Start typing to search task names and content";
  const noResultsMessage =
    searchScope === "notes" ? "No notes found" : "No tasks found";
  const isSearchingContent =
    searchScope === "content" ||
    searchScope === "all" ||
    searchScope === "tasks" ||
    searchScope === "notes";
  const showResultsSkeleton =
    isHydratingQuery ||
    (isLoadingDetails && Boolean(trimmedQuery) && isSearchingContent);
  const origin = revealOrigin ?? getDefaultSearchRevealOrigin();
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
        className={`search-modal-panel relative flex max-h-[min(75vh,600px)] w-full max-w-4xl flex-col overflow-hidden bg-white dark:bg-zinc-900 ${
          isEntered ? "is-entered" : ""
        }`}
        style={revealStyle}
      >
        <div className="absolute right-2 top-2 z-20">
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className={`flex size-[29px] -mt-[2px] -mr-[2px] cursor-pointer items-center justify-center rounded-full text-zinc-500 transition-colors bg-zinc-200/30 hover:text-zinc-600 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
          >
            <LuX className="size-[15px]" aria-hidden="true" />
          </button>
        </div>
        <div className="shrink-0 border-b border-zinc-200 px-4 py-3 pr-12 dark:border-zinc-800">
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
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tasks and notes"
              className="h-[35px] w-full appearance-none bg-transparent text-[16px] text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-50 [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
            />
          </div>
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="tablist"
            aria-label="Search scope"
          >
            {SEARCH_SCOPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={searchScope === tab.id}
                onClick={() => handleSearchScopeChange(tab.id)}
                className={`rounded-full px-[13px] py-[5px] text-xs font-medium transition-colors cursor-pointer ${
                  searchScope === tab.id
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "bg-zinc-200 text-zinc-600 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="search-modal-body min-h-0 flex-1">
          <div className="search-modal-body-inner flex min-h-0 flex-col">
            <div
              className={`min-h-0 flex-1 transition-opacity ${
                isFiltering ? "opacity-70" : "opacity-100"
              } ${showSplitLayout || showResultsSkeleton ? "flex" : "overflow-y-auto"}`}
            >
          {showResultsSkeleton ? (
            <SearchModalResultsSkeleton
              splitLayout={Boolean(trimmedQuery) || isHydratingQuery}
            />
          ) : !trimmedQuery ? (
            <p className="px-4 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              {emptyStateMessage}
            </p>
          ) : results.length === 0 ? (
            <p className="px-4 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              {noResultsMessage}
            </p>
          ) : (
            <>
              <div className="flex min-h-0 min-w-0 flex-1">
                <div className="flex min-h-0 w-[calc(42%-20px)] shrink-0 flex-col overflow-y-auto border-r border-zinc-200 dark:border-zinc-800">
                  <ul
                    role="listbox"
                    aria-activedescendant={
                      activeIndex >= 0
                        ? `search-result-${results[activeIndex]?.id}`
                        : undefined
                    }
                  >
                    {results.map((task, index) => {
                      const isFirstCompleted =
                        task.completed &&
                        (index === 0 || !results[index - 1]?.completed);
                      const isCompleting = completingTaskIds?.has(task.id) ?? false;
                      const isCheckAnimating =
                        checkAnimatingTaskIds?.has(task.id) ?? false;

                      return (
                        <Fragment key={task.id}>
                          {isFirstCompleted ? (
                            <li
                              role="presentation"
                              className="px-4 pb-1 pt-[10px] text-[10px] font-medium text-[#999999]"
                            >
                              Completed
                            </li>
                          ) : null}
                          <li
                            id={`search-result-${task.id}`}
                            ref={(element) => {
                              resultRefs.current[index] = element;
                            }}
                            role="option"
                            aria-selected={index === activeIndex}
                            onMouseEnter={() => setActiveIndex(index)}
                            onClick={(event) => selectTask(task, event)}
                            className={`group flex min-h-11 cursor-pointer items-center gap-3 border-b border-zinc-100 px-4 transition-[filter] duration-150 dark:border-zinc-800 ${
                              task.completed && !unblurCompleted
                                ? "blur-[1px]"
                                : ""
                            } ${
                              index === activeIndex
                                ? "bg-zinc-100 dark:bg-zinc-800"
                                : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                            }`}
                          >
                            <TaskCompletionCheckbox
                              variant="box"
                              checkKey={task.id}
                              animateCheck={isCheckAnimating}
                              persistCheckmark={
                                task.completed &&
                                !isCheckAnimating &&
                                !isCompleting
                              }
                              checked={
                                task.completed ||
                                isCheckAnimating ||
                                isCompleting
                              }
                              onChange={
                                isCompleting
                                  ? () => {}
                                  : () => onToggleTask(task.id)
                              }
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
                            <div className="min-w-0 flex-1 cursor-pointer py-2.5 text-left">
                              <span
                                className={`block truncate text-sm ${
                                  task.completed
                                    ? "text-zinc-400 dark:text-zinc-500"
                                    : "text-zinc-900 dark:text-zinc-50"
                                }`}
                              >
                                {highlightSearchMatch(task.name, highlightQuery)}
                              </span>
                              <span className="flex min-w-0 items-center gap-2">
                                <span className="truncate text-xs text-zinc-400 dark:text-zinc-500">
                                  {task.listName}
                                </span>
                                <SearchResultLabels
                                  labels={task.labels}
                                  maxVisible={2}
                                />
                              </span>
                            </div>
                          </li>
                        </Fragment>
                      );
                    })}
                  </ul>
                  {results.length >= SEARCH_RESULT_LIMIT && (
                    <p className="px-4 py-3 text-xs text-zinc-400 dark:text-zinc-500">
                      Showing first {SEARCH_RESULT_LIMIT} matches
                    </p>
                  )}
                </div>

                <div className="min-h-0 min-w-0 flex-1 bg-[#fefeff] dark:bg-zinc-950/40">
                  <SearchTaskPreviewPanel
                    task={previewTask}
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
        <SearchModalFooter />
      </div>
    </div>
  );
}
