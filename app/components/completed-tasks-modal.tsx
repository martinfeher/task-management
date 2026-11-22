"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { BsArchiveFill } from "react-icons/bs";
import { LuRotateCcw, LuX } from "react-icons/lu";
import type { CompletedTask } from "./todo-app";

type CompletedTasksModalProps = {
  open: boolean;
  revealOrigin?: { x: number; y: number } | null;
  tasks: CompletedTask[];
  onClose: () => void;
  onUndoTask: (taskId: string) => void | Promise<void>;
  onArchiveTask: (taskId: string) => void | Promise<void>;
  onOpenTask?: (taskId: string, listId: string) => void;
};

type CompletedScope = "all" | "tasks" | "notes";

const COMPLETED_SCOPE_TABS: { id: CompletedScope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tasks", label: "Tasks" },
  { id: "notes", label: "Notes" },
];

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
}: CompletedTasksModalProps) {
  const [isMounted, setIsMounted] = useState(open);
  const [isEntered, setIsEntered] = useState(false);
  const [scope, setScope] = useState<CompletedScope>("all");
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const filteredTasks = useMemo(
    () => tasks.filter((task) => matchesCompletedScope(task, scope)),
    [tasks, scope],
  );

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
  }, [open]);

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
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <h2
            id="completed-tasks-modal-title"
            className="text-[16px] font-semibold text-zinc-900 dark:text-zinc-50"
          >
            Completed items
          </h2>
          <button
            type="button"
            aria-label="Close completed tasks"
            onClick={onClose}
            className="flex size-8 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
          >
            <LuX className="size-4" aria-hidden="true" />
          </button>
        </div>

        <p className="shrink-0 border-b border-zinc-200 px-4 py-2 text-[13px] text-zinc-400 z-[10000] dark:border-zinc-800 dark:text-zinc-400">
          {tasks.length === 0
            ? "Tasks you mark complete appear here."
            : scope === "all"
              ? `${tasks.length} completed ${tasks.length === 1 ? "item" : "items"}. Undo reopens a task; archive moves it to Archive.`
              : `${filteredTasks.length} of ${tasks.length} completed items. Undo reopens a task; archive moves it to Archive.`}
        </p>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
          <div
            className="flex flex-wrap gap-2"
            role="tablist"
            aria-label="Completed items filter"
          >
            {COMPLETED_SCOPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={scope === tab.id}
                onClick={() => setScope(tab.id)}
                className={`rounded-full px-[13px] py-[5px] text-xs font-medium transition-colors cursor-pointer ${
                  scope === tab.id
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "bg-zinc-200 text-zinc-600 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {scope !== "all" ? (
            <button
              type="button"
              onClick={() => setScope("all")}
              className="ml-auto text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
            >
              Clear filter
            </button>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {tasks.length === 0 ? (
            <p className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              No completed items
            </p>
          ) : filteredTasks.length === 0 ? (
            <p className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              {scope === "notes"
                ? "No completed notes"
                : "No completed tasks"}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {filteredTasks.map((task) => (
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
                    <p className="truncate text-sm text-zinc-500 dark:text-zinc-400">
                      {task.name}
                    </p>
                    <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                      {task.listName}
                      {task.isNote ? " · Note" : ""}
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                    <button
                      type="button"
                      aria-label={`Undo completion of ${task.name}`}
                      disabled={busyTaskId === task.id}
                      onClick={() => void runAction(task.id, onUndoTask)}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200/80 hover:text-zinc-900 disabled:opacity-50 dark:hover:bg-zinc-700 dark:hover:text-zinc-50"
                      title="Undo"
                    >
                      <LuRotateCcw className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Archive ${task.name}`}
                      disabled={busyTaskId === task.id}
                      onClick={() => void runAction(task.id, onArchiveTask)}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200/80 hover:text-zinc-900 disabled:opacity-50 dark:hover:bg-zinc-700 dark:hover:text-zinc-50"
                      title="Archive"
                    >
                      <BsArchiveFill className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}