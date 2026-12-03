"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { LuRotateCcw, LuTrash2, LuX } from "react-icons/lu";
import {
  getArchivedTasks,
  permanentlyDeleteArchivedTask,
  purgeEmptyCompletedAndArchivedTasks,
  restoreArchivedTask,
  type ArchivedTaskItem,
  type RestoredTaskItem,
} from "@/app/actions/todo";
import {
  ARCHIVED_TASKS_ADDED_EVENT,
  type ArchivedTasksAddedEventDetail,
} from "@/lib/archive-events";
import {
  formatStorageBytes,
  permanentDeleteFreesLabel,
} from "@/lib/format-storage-bytes";
import {
  APP_HOVER_TOOLTIP_ABOVE_CENTER,
  APP_HOVER_TOOLTIP_BELOW_CENTER,
} from "@/lib/app-hover-tooltip-classes";
import { formatTimestampForDisplay } from "@/lib/display-time-format";
import { useTimeFormatPreference } from "@/lib/time-format-settings";
import { ConfirmModal } from "./confirm-modal";

const ARCHIVE_RESTORE_TOOLTIP_CHROME =
  "archive-restore-tooltip pointer-events-none absolute z-[60] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium";

const ARCHIVE_RESTORE_TOOLTIP_ABOVE = `add-task-date-tooltip ${ARCHIVE_RESTORE_TOOLTIP_CHROME} ${APP_HOVER_TOOLTIP_ABOVE_CENTER} bottom-[calc(100%+8px)]`;

const ARCHIVE_RESTORE_TOOLTIP_BELOW = `add-task-date-tooltip add-task-date-tooltip-below ${ARCHIVE_RESTORE_TOOLTIP_CHROME} ${APP_HOVER_TOOLTIP_BELOW_CENTER} top-[calc(100%+8px)]`;

type ArchiveScope = "all" | "tasks" | "notes";
type ArchiveSort = "deleted" | "size";

type ArchiveModalProps = {
  open: boolean;
  revealOrigin?: { x: number; y: number } | null;
  onClose: () => void;
  onTasksRestored?: (tasks: RestoredTaskItem[]) => void;
  onPurgeEmptyTasks?: (taskIds: string[]) => void;
};

const ARCHIVE_SCOPE_TABS: { id: ArchiveScope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tasks", label: "Tasks" },
  { id: "notes", label: "Notes" },
];

const ARCHIVE_SORT_TABS: { id: ArchiveSort; label: string }[] = [
  { id: "deleted", label: "Recent" },
  { id: "size", label: "Size" },
];

const ARCHIVE_FILTER_PILL_ACTIVE_CLASS =
  "bg-[#454553] text-white dark:bg-zinc-100 dark:text-zinc-900";

const ARCHIVE_FILTER_PILL_INACTIVE_CLASS =
  "bg-zinc-200 text-zinc-600 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700";

function archiveFilterPillClass(isActive: boolean) {
  return `rounded-full px-[13px] py-[4px] text-xs font-medium transition-colors cursor-pointer ${
    isActive ? ARCHIVE_FILTER_PILL_ACTIVE_CLASS : ARCHIVE_FILTER_PILL_INACTIVE_CLASS
  }`;
}

function getDefaultArchiveRevealOrigin() {
  return {
    x: typeof window !== "undefined" ? window.innerWidth / 2 : 0,
    y: typeof window !== "undefined" ? window.innerHeight * 0.12 : 0,
  };
}

function formatDeletedAt(
  value: string,
  timeFormatPreference: import("@/lib/time-format-preference").TimeFormatPreference,
) {
  return formatTimestampForDisplay(value, timeFormatPreference);
}

function matchesScope(item: ArchivedTaskItem, scope: ArchiveScope) {
  if (scope === "all") return true;
  if (scope === "notes") return item.isNote;
  return !item.isNote;
}

function mergeArchivedTaskItems(
  current: ArchivedTaskItem[],
  additions: ArchivedTaskItem[],
) {
  if (additions.length === 0) return current;

  const knownIds = new Set(current.map((item) => item.id));
  const merged = [
    ...additions.filter((item) => !knownIds.has(item.id)),
    ...current,
  ];

  return merged.sort((left, right) => {
    const leftBytes = left.storageBytes ?? 0;
    const rightBytes = right.storageBytes ?? 0;
    if (rightBytes !== leftBytes) return rightBytes - leftBytes;
    return right.deletedAt.localeCompare(left.deletedAt);
  });
}

export function ArchiveModal({
  open,
  revealOrigin = null,
  onClose,
  onTasksRestored,
  onPurgeEmptyTasks,
}: ArchiveModalProps) {
  const { timeFormatPreference } = useTimeFormatPreference();
  const [isMounted, setIsMounted] = useState(open);
  const [isEntered, setIsEntered] = useState(false);
  const [scope, setScope] = useState<ArchiveScope>("all");
  const [sort, setSort] = useState<ArchiveSort>("size");
  const [items, setItems] = useState<ArchivedTaskItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ArchivedTaskItem | null>(
    null,
  );
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    setIsMounted(true);
    const frame = requestAnimationFrame(() => setIsEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (open) return;

    setIsEntered(false);
    const timeout = window.setTimeout(() => setIsMounted(false), 180);
    return () => window.clearTimeout(timeout);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setIsLoading(true);

    void purgeEmptyCompletedAndArchivedTasks()
      .then((removedIds) => {
        if (!cancelled && removedIds.length > 0) {
          onPurgeEmptyTasks?.(removedIds);
        }
        return getArchivedTasks();
      })
      .then((archivedItems) => {
        if (!cancelled) {
          setItems(archivedItems);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [onPurgeEmptyTasks, open]);

  useEffect(() => {
    function handleArchivedTasksAdded(event: Event) {
      const customEvent = event as CustomEvent<ArchivedTasksAddedEventDetail>;
      if (!Array.isArray(customEvent.detail) || customEvent.detail.length === 0) {
        return;
      }

      setItems((current) => mergeArchivedTaskItems(current, customEvent.detail));
    }

    window.addEventListener(ARCHIVED_TASKS_ADDED_EVENT, handleArchivedTasksAdded);
    return () => {
      window.removeEventListener(
        ARCHIVED_TASKS_ADDED_EVENT,
        handleArchivedTasksAdded,
      );
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const filteredItems = useMemo(() => {
    const scoped = items.filter((item) => matchesScope(item, scope));

    if (sort === "size") {
      return [...scoped].sort((left, right) => {
        if (right.storageBytes !== left.storageBytes) {
          return right.storageBytes - left.storageBytes;
        }
        return right.deletedAt.localeCompare(left.deletedAt);
      });
    }

    return [...scoped].sort((left, right) =>
      right.deletedAt.localeCompare(left.deletedAt),
    );
  }, [items, scope, sort]);

  const filteredStorageTotal = useMemo(
    () => filteredItems.reduce((sum, item) => sum + item.storageBytes, 0),
    [filteredItems],
  );

  async function handleRestore(taskId: string) {
    setBusyTaskId(taskId);

    try {
      const restoredTasks = await restoreArchivedTask(taskId);
      setItems((current) => current.filter((item) => item.id !== taskId));
      onTasksRestored?.(restoredTasks);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handlePermanentDelete() {
    if (!pendingDelete) return;

    const taskId = pendingDelete.id;
    setBusyTaskId(taskId);

    try {
      await permanentlyDeleteArchivedTask(taskId);
      setItems((current) => current.filter((item) => item.id !== taskId));
      setPendingDelete(null);
    } finally {
      setBusyTaskId(null);
    }
  }

  if (!isMounted) return null;

  const origin = revealOrigin ?? getDefaultArchiveRevealOrigin();
  const revealStyle = {
    "--search-reveal-x": `${origin.x}px`,
    "--search-reveal-y": `${origin.y}px`,
  } as CSSProperties;

  return (
    <>
      <div
        className={`search-modal-overlay fixed inset-0 z-50 flex items-start justify-center p-4 pt-[8vh] ${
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
          aria-labelledby="archive-modal-title"
          className={`search-modal-panel flex max-h-[min(75vh,600px)] w-full max-w-2xl flex-col overflow-hidden bg-white dark:bg-zinc-900 ${
            isEntered ? "is-entered" : ""
          }`}
          style={revealStyle}
        >
          <div className="relative z-10 flex shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-4 pt-3 pb-1.5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2
              id="archive-modal-title"
              className="text-[16px] font-semibold text-zinc-700 dark:text-zinc-50"
            >
              Archive
            </h2>
            <button
              type="button"
              aria-label="Close archive"
              onClick={onClose}
              className="flex size-8 -mt-[3px] -mr-[5px] cursor-pointer bg-[#f6f6f9] items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
            >
              <LuX className="size-4" />
            </button>
          </div>

          <div className="relative z-10 flex shrink-0 flex-col gap-1.5 border-b border-zinc-200 bg-white px-4 pt-2 pb-[6.5px] dark:border-zinc-800 dark:bg-zinc-900">
            <div
              className="flex flex-wrap items-center gap-2"
              role="tablist"
              aria-label="Archive filters"
            >
              {ARCHIVE_SCOPE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={scope === tab.id}
                  onClick={() => setScope(tab.id)}
                  className={archiveFilterPillClass(scope === tab.id)}
                >
                  {tab.label}
                </button>
              ))}
              <span className="hidden h-5 w-px shrink-0 bg-zinc-200 sm:inline dark:bg-zinc-700" />
              {ARCHIVE_SORT_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={sort === tab.id}
                  onClick={() => setSort(tab.id)}
                  className={archiveFilterPillClass(sort === tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {filteredItems.length > 0 ? (
              <p className="text-[11px] text-zinc-450 ml-1 dark:text-zinc-400">
                {filteredItems.length}{" "}
                {filteredItems.length === 1 ? "item" : "items"} ·{" "}
                {formatStorageBytes(filteredStorageTotal)} total if deleted
              </p>
            ) : null}
          </div>

          <div className="archive-modal-scroll--tooltip-clearance search-modal-results-scroll min-h-0 flex-1 overflow-y-auto px-2 pt-1! pr-0 pl-2">
            {isLoading ? (
              <p className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
                Loading deleted items...
              </p>
            ) : filteredItems.length === 0 ? (
              <p className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
                {scope === "all"
                  ? "No deleted tasks or notes."
                  : scope === "notes"
                    ? "No deleted notes."
                    : "No deleted tasks."}
              </p>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {filteredItems.map((item, itemIndex) => (
                  <li
                    key={item.id}
                    className="group flex items-center gap-3 rounded-md px-3 py-2 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm text-zinc-900 dark:text-zinc-50">
                          {item.name}
                        </p>
                        <span className="shrink-0 rounded-full px-[7px] bg-zinc-200/80 pb-[1px] pt-1 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {item.isNote ? "Note" : "Task"}
                        </span>
                      </div>
                      <p className="truncate text-[10px] text-zinc-450 dark:text-zinc-400">
                        {item.listName} · Deleted {formatDeletedAt(item.deletedAt, timeFormatPreference)}
                      </p>
                      <p className="truncate text-[10px] text-zinc-500 sm:hidden dark:text-zinc-400">
                        {permanentDeleteFreesLabel(item.storageBytes)}
                      </p>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className="text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-200">
                        {formatStorageBytes(item.storageBytes)}
                      </p>
                      <p className="max-w-[9.5rem] truncate text-[10px] text-zinc-350 dark:text-zinc-400">
                        {permanentDeleteFreesLabel(item.storageBytes)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center mb-2.5 ml-1">
                      <span className="group/restore relative inline-flex">
                        <button
                          type="button"
                          aria-label={`Restore ${item.name}`}
                          aria-describedby={`archive-restore-tooltip-${item.id}`}
                          disabled={busyTaskId === item.id}
                          onClick={() => void handleRestore(item.id)}
                          className="flex h-7.5 w-7.5 items-center justify-center cursor-pointer rounded-full text-[#bdbdc0] transition-colors group-hover:text-zinc-500 hover:bg-zinc-200/80 hover:text-zinc-600 disabled:opacity-50 dark:group-hover:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-50"
                        >
                          <LuRotateCcw className="size-[14px]" strokeWidth={2}  />
                        </button>
                        <span
                          id={`archive-restore-tooltip-${item.id}`}
                          role="tooltip"
                          className={
                            itemIndex === 0
                              ? ARCHIVE_RESTORE_TOOLTIP_BELOW
                              : ARCHIVE_RESTORE_TOOLTIP_ABOVE
                          }
                        >
                          Restore {item.isNote ? "note" : "task"}
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete ${item.name} permanently`}
                        disabled={busyTaskId === item.id}
                        onClick={() => setPendingDelete(item)}
                        className="flex h-7.5 w-7.5 items-center justify-center cursor-pointer  rounded-full text-[#bdbdc0] transition-colors group-hover:text-gray-600 hover:bg-red-100 hover:text-gray-700 disabled:opacity-50 dark:group-hover:text-red-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                      >
                        <LuTrash2 className="size-[15px]" strokeWidth={1.5} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={pendingDelete !== null}
        title="Delete permanently?"
        message={
          pendingDelete
            ? `"${pendingDelete.name}" will be removed forever and cannot be restored. ${permanentDeleteFreesLabel(pendingDelete.storageBytes)}.`
            : ""
        }
        confirmLabel="Delete forever"
        onConfirm={() => void handlePermanentDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
