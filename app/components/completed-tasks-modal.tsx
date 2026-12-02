"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { BsArchiveFill } from "react-icons/bs";
import { LuRotateCcw, LuX } from "react-icons/lu";
import {
  getCompletedTasksStorageBytes,
  purgeEmptyCompletedAndArchivedTasks,
} from "@/app/actions/todo";
import {
  formatStorageBytes,
  permanentDeleteFreesLabel,
} from "@/lib/format-storage-bytes";
import type { CompletedTask } from "./todo-app";

type CompletedTasksModalProps = {
  open: boolean;
  revealOrigin?: { x: number; y: number } | null;
  tasks: CompletedTask[];
  onClose: () => void;
  onUndoTask: (taskId: string) => void | Promise<void>;
  onArchiveTask: (taskId: string) => void | Promise<void>;
  onOpenTask?: (taskId: string, listId: string) => void;
  onPurgeEmptyTasks?: (taskIds: string[]) => void;
};

type CompletedScope = "all" | "tasks" | "notes";
type CompletedSort = "recent" | "size";

const COMPLETED_SCOPE_TABS: { id: CompletedScope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tasks", label: "Tasks" },
  { id: "notes", label: "Notes" },
];

const COMPLETED_SORT_TABS: { id: CompletedSort; label: string }[] = [
  { id: "recent", label: "Recent" },
  { id: "size", label: "Size" },
];

const COMPLETED_FILTER_PILL_ACTIVE_CLASS =
  "bg-[#454553] text-white dark:bg-zinc-100 dark:text-zinc-900";

const COMPLETED_FILTER_PILL_INACTIVE_CLASS =
  "bg-zinc-200 text-zinc-600 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700";

function completedFilterPillClass(isActive: boolean) {
  return `rounded-full px-[13px] py-[5px] text-xs font-medium transition-colors cursor-pointer ${
    isActive ? COMPLETED_FILTER_PILL_ACTIVE_CLASS : COMPLETED_FILTER_PILL_INACTIVE_CLASS
  }`;
}

function matchesCompletedScope(task: CompletedTask, scope: CompletedScope) {
  if (scope === "all") return true;
  if (scope === "notes") return task.isNote;
  return !task.isNote;
}

function getDefaultCompletedRevealOrigin() {
  return {
    x: typeof window !== "undefined" ? window.innerWidth / 2 : 0,
    y: typeof window !== "undefined" ? window.innerHeight * 0.12 : 0,
  };
}

export function CompletedTasksModal({
  open,
  revealOrigin = null,
  tasks,
  onClose,
  onUndoTask,
  onArchiveTask,
  onOpenTask,
  onPurgeEmptyTasks,
}: CompletedTasksModalProps) {
  const [isMounted, setIsMounted] = useState(open);
  const [isEntered, setIsEntered] = useState(false);
  const [scope, setScope] = useState<CompletedScope>("all");
  const [sort, setSort] = useState<CompletedSort>("recent");
  const [storageByTaskId, setStorageByTaskId] = useState<Record<string, number>>(
    {},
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
    if (open) return;
    setScope("all");
    setSort("recent");
  }, [open]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    void purgeEmptyCompletedAndArchivedTasks()
      .then((removedIds) => {
        if (!cancelled && removedIds.length > 0) {
          onPurgeEmptyTasks?.(removedIds);
        }
      })
      .catch(() => {
        // Ignore purge errors; the list still reflects client-side filters.
      });

    return () => {
      cancelled = true;
    };
  }, [onPurgeEmptyTasks, open]);

  useEffect(() => {
    if (!open || tasks.length === 0) {
      setStorageByTaskId({});
      return;
    }

    let cancelled = false;

    void getCompletedTasksStorageBytes(
      tasks.map((task) => ({
        id: task.id,
        parentId: task.parentId,
      })),
    )
      .then((next) => {
        if (!cancelled) {
          setStorageByTaskId(next);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStorageByTaskId({});
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, tasks]);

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

  const scopedTasks = useMemo(
    () => tasks.filter((task) => matchesCompletedScope(task, scope)),
    [tasks, scope],
  );

  const filteredTasks = useMemo(() => {
    if (sort === "size") {
      return [...scopedTasks].sort((left, right) => {
        const leftBytes = storageByTaskId[left.id] ?? 0;
        const rightBytes = storageByTaskId[right.id] ?? 0;
        if (rightBytes !== leftBytes) {
          return rightBytes - leftBytes;
        }
        return left.name.localeCompare(right.name);
      });
    }

    return scopedTasks;
  }, [scopedTasks, sort, storageByTaskId]);

  const filteredStorageTotal = useMemo(
    () =>
      filteredTasks.reduce(
        (sum, task) => sum + (storageByTaskId[task.id] ?? 0),
        0,
      ),
    [filteredTasks, storageByTaskId],
  );

  async function runAction(
    taskId: string,
    action: (id: string) => void | Promise<void>,
  ) {
    setBusyTaskId(taskId);
    try {
      await action(taskId);
    } finally {
      setBusyTaskId(null);
    }
  }

  if (!isMounted) return null;

  const origin = revealOrigin ?? getDefaultCompletedRevealOrigin();
  const revealStyle = {
    "--search-reveal-x": `${origin.x}px`,
    "--search-reveal-y": `${origin.y}px`,
  } as CSSProperties;

  return (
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
        aria-labelledby="completed-tasks-modal-title"
        className={`search-modal-panel flex max-h-[min(75vh,600px)] w-full max-w-2xl flex-col overflow-hidden bg-white dark:bg-zinc-900 ${
          isEntered ? "is-entered" : ""
        }`}
        style={revealStyle}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 pt-3 pb-1.5 dark:border-zinc-800">
          <h2
            id="completed-tasks-modal-title"
            className="text-[16px] font-semibold text-zinc-750 dark:text-zinc-50"
          >
            Completed
          </h2>
          <button
            type="button"
            aria-label="Close completed tasks"
            onClick={onClose}
            className="flex size-8 -mt-[3px] -mr-[5px] cursor-pointer bg-[#f6f6f9] items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
            >
            <LuX className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex shrink-0 flex-col gap-1.5 border-b border-zinc-200 bg-white px-4 pt-2 pb-[6.5px] dark:border-zinc-800">
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Completed items filters"
          >
            {COMPLETED_SCOPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={scope === tab.id}
                onClick={() => setScope(tab.id)}
                className={completedFilterPillClass(scope === tab.id)}
              >
                {tab.label}
              </button>
            ))}
            <span className="hidden h-5 w-px shrink-0 bg-zinc-200 sm:inline dark:bg-zinc-700" />
            {COMPLETED_SORT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={sort === tab.id}
                onClick={() => setSort(tab.id)}
                className={completedFilterPillClass(sort === tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {filteredTasks.length > 0 ? (
            <p className="text-[11px] text-zinc-450 ml-1 dark:text-zinc-400">
              {filteredTasks.length}{" "}
              {filteredTasks.length === 1 ? "item" : "items"} ·{" "}
              {formatStorageBytes(filteredStorageTotal)} total storage
            </p>
          ) : null}
        </div>

        <div className="search-modal-results-scroll min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {tasks.length === 0 ? (
            <p className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              No completed items
            </p>
          ) : filteredTasks.length === 0 ? (
            <p className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              {scope === "all"
                ? "No completed items"
                : scope === "notes"
                  ? "No completed notes"
                  : "No completed tasks"}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {filteredTasks.map((task) => {
                const storageBytes = storageByTaskId[task.id] ?? 0;

                return (
                  <li
                    key={task.id}
                    className="group flex items-center gap-3 rounded-md px-3 py-2 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                  >
                    <button
                      type="button"
                      disabled={busyTaskId === task.id}
                      onClick={() => {
                        onOpenTask?.(task.id, task.listId);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left disabled:opacity-50"
                    >
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm text-zinc-900 dark:text-zinc-50">
                          {task.name}
                        </p>
                        <span className="shrink-0 rounded-full bg-zinc-200/80 px-2 pt-0.5 pb-px text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {task.isNote ? "Note" : "Task"}
                        </span>
                      </div>
                      <p className="truncate text-[10px] text-zinc-450 dark:text-zinc-400">
                        {task.listName}
                      </p>
                      <p className="truncate text-[10px] text-zinc-500 sm:hidden dark:text-zinc-400">
                        {storageBytes > 0
                          ? permanentDeleteFreesLabel(storageBytes)
                          : "—"}
                      </p>
                    </button>
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className="text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-200">
                        {storageBytes > 0 ? formatStorageBytes(storageBytes) : "—"}
                      </p>
                      <p className="max-w-[9.5rem] truncate text-[10px] text-zinc-350 dark:text-zinc-400">
                        {storageBytes > 0
                          ? permanentDeleteFreesLabel(storageBytes)
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Undo completion of ${task.name}`}
                        disabled={busyTaskId === task.id}
                        onClick={() => void runAction(task.id, onUndoTask)}
                        className="flex h-7.5 w-7.5 cursor-pointer items-center justify-center rounded-full text-[#bdbdc0] transition-colors group-hover:text-zinc-500 hover:bg-zinc-200/80 hover:text-zinc-600 disabled:opacity-50 dark:group-hover:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-50"
                        title="Undo"
                      >
                        <LuRotateCcw className="size-[14px]" strokeWidth={2} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Archive ${task.name}`}
                        disabled={busyTaskId === task.id}
                        onClick={() => void runAction(task.id, onArchiveTask)}
                        className="flex h-7.5 w-7.5 cursor-pointer items-center justify-center rounded-full text-[#bdbdc0] transition-colors group-hover:text-gray-600 hover:bg-zinc-200/80 hover:text-zinc-600 disabled:opacity-50 dark:group-hover:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-50"
                        title="Archive"
                      >
                        <BsArchiveFill className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}