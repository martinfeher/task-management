"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { BsArchiveFill } from "react-icons/bs";
import { LuExternalLink, LuRotateCcw, LuTrash2 } from "react-icons/lu";
import {
  getTasksStorageBytes,
  listStorageManagedTasks,
  restoreArchivedTask,
  type RestoredTaskItem,
  type StorageManagedTask,
  type StorageManagedTaskLifecycle,
} from "@/app/actions/todo";
import {
  formatStorageBytes,
  permanentDeleteFreesLabel,
} from "@/lib/format-storage-bytes";
import {
  APP_HOVER_TOOLTIP_ABOVE_CENTER,
  APP_HOVER_TOOLTIP_BELOW_CENTER,
} from "@/lib/app-hover-tooltip-classes";
import { buildTodoPath } from "@/lib/todo-routes";
import { ConfirmModal } from "./confirm-modal";

type StorageScope = "all" | "tasks" | "notes";
type StorageSort = "size" | "recent";

const LIFECYCLE_TABS: { id: StorageManagedTaskLifecycle; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "archived", label: "Archived" },
];

const SCOPE_TABS: { id: StorageScope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tasks", label: "Tasks" },
  { id: "notes", label: "Notes" },
];

const SORT_TABS: { id: StorageSort; label: string }[] = [
  { id: "size", label: "Size" },
  { id: "recent", label: "Recent" },
];

const FILTER_PILL_ACTIVE_CLASS =
  "bg-[#454553] text-white dark:bg-zinc-100 dark:text-zinc-900";

const FILTER_PILL_INACTIVE_CLASS =
  "bg-zinc-200 text-zinc-600 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700";

function filterPillClass(isActive: boolean) {
  return `rounded-full px-[13px] py-[5px] text-xs font-medium transition-colors cursor-pointer ${
    isActive ? FILTER_PILL_ACTIVE_CLASS : FILTER_PILL_INACTIVE_CLASS
  }`;
}

function matchesScope(item: StorageManagedTask, scope: StorageScope) {
  if (scope === "all") return true;
  if (scope === "notes") return item.isNote;
  return !item.isNote;
}

const STORAGE_ACTION_TOOLTIP_CHROME =
  "pointer-events-none absolute z-[200] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium";

const STORAGE_ACTION_TOOLTIP_ABOVE = `add-task-date-tooltip ${STORAGE_ACTION_TOOLTIP_CHROME} ${APP_HOVER_TOOLTIP_ABOVE_CENTER} bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2`;

const STORAGE_ACTION_TOOLTIP_BELOW = `add-task-date-tooltip add-task-date-tooltip-below ${STORAGE_ACTION_TOOLTIP_CHROME} ${APP_HOVER_TOOLTIP_BELOW_CENTER} top-[calc(100%+8px)] left-1/2 -translate-x-1/2`;

function StorageManagerActionButton({
  tooltipId,
  tooltip,
  tooltipBelow = false,
  ariaLabel,
  disabled,
  onClick,
  buttonClassName,
  children,
}: {
  tooltipId: string;
  tooltip: string;
  tooltipBelow?: boolean;
  ariaLabel: string;
  disabled?: boolean;
  onClick: () => void;
  buttonClassName: string;
  children: ReactNode;
}) {
  return (
    <span className="group/storage-action relative inline-flex">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-describedby={tooltipId}
        disabled={disabled}
        onClick={onClick}
        className={buttonClassName}
      >
        {children}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={
          tooltipBelow ? STORAGE_ACTION_TOOLTIP_BELOW : STORAGE_ACTION_TOOLTIP_ABOVE
        }
      >
        {tooltip}
      </span>
    </span>
  );
}

function openStorageItemInNewTab(taskId: string) {
  const path = buildTodoPath({ kind: "task", taskId });
  window.open(path, "_blank", "noopener,noreferrer");
}

export type TaskStorageManagerProps = {
  onArchiveTask?: (taskId: string) => void | Promise<void>;
  onUncompleteTask?: (taskId: string) => void | Promise<void>;
  onTasksRestored?: (tasks: RestoredTaskItem[]) => void;
  onPermanentDeleteTask?: (taskId: string) => void | Promise<void>;
};

export function TaskStorageManager({
  onArchiveTask,
  onUncompleteTask,
  onTasksRestored,
  onPermanentDeleteTask,
}: TaskStorageManagerProps) {
  const [lifecycle, setLifecycle] =
    useState<StorageManagedTaskLifecycle>("active");
  const [scope, setScope] = useState<StorageScope>("all");
  const [sort, setSort] = useState<StorageSort>("size");
  const [rows, setRows] = useState<StorageManagedTask[]>([]);
  const [isLoadingRows, setIsLoadingRows] = useState(true);
  const [storageByTaskId, setStorageByTaskId] = useState<Record<string, number>>(
    {},
  );
  const [isLoadingSizes, setIsLoadingSizes] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [pendingPermanentDelete, setPendingPermanentDelete] =
    useState<StorageManagedTask | null>(null);

  const loadRows = useCallback(async (nextLifecycle: StorageManagedTaskLifecycle) => {
    setIsLoadingRows(true);
    try {
      const next = await listStorageManagedTasks(nextLifecycle);
      setRows(next);
    } catch {
      setRows([]);
    } finally {
      setIsLoadingRows(false);
    }
  }, []);

  useEffect(() => {
    void loadRows(lifecycle);
  }, [lifecycle, loadRows]);

  useEffect(() => {
    if (rows.length === 0) {
      setStorageByTaskId({});
      return;
    }

    let cancelled = false;
    setIsLoadingSizes(true);

    void getTasksStorageBytes(
      rows.map((row) => ({ id: row.id, parentId: row.parentId })),
      { includeArchivedChildren: lifecycle === "archived" },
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
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingSizes(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [lifecycle, rows]);

  const scopedRows = useMemo(
    () => rows.filter((row) => matchesScope(row, scope)),
    [rows, scope],
  );

  const filteredRows = useMemo(() => {
    if (sort === "size") {
      return [...scopedRows].sort((left, right) => {
        const leftBytes = storageByTaskId[left.id] ?? 0;
        const rightBytes = storageByTaskId[right.id] ?? 0;
        if (rightBytes !== leftBytes) {
          return rightBytes - leftBytes;
        }
        return left.name.localeCompare(right.name);
      });
    }

    return [...scopedRows].sort((left, right) =>
      right.sortTimestamp.localeCompare(left.sortTimestamp),
    );
  }, [scopedRows, sort, storageByTaskId]);

  const filteredStorageTotal = useMemo(
    () =>
      filteredRows.reduce(
        (sum, row) => sum + (storageByTaskId[row.id] ?? 0),
        0,
      ),
    [filteredRows, storageByTaskId],
  );

  function removeRow(taskId: string) {
    setRows((current) => current.filter((row) => row.id !== taskId));
    setStorageByTaskId((current) => {
      const next = { ...current };
      delete next[taskId];
      return next;
    });
  }

  async function runBusy(taskId: string, action: () => void | Promise<void>) {
    setBusyTaskId(taskId);
    try {
      await action();
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleArchive(row: StorageManagedTask) {
    if (!onArchiveTask) return;

    await runBusy(row.id, async () => {
      await onArchiveTask(row.id);
      removeRow(row.id);
    });
  }

  async function handleUncomplete(row: StorageManagedTask) {
    if (!onUncompleteTask) return;

    await runBusy(row.id, async () => {
      await onUncompleteTask(row.id);
      removeRow(row.id);
    });
  }

  async function handleRestore(row: StorageManagedTask) {
    await runBusy(row.id, async () => {
      const restored = await restoreArchivedTask(row.id);
      onTasksRestored?.(restored);
      removeRow(row.id);
    });
  }

  async function confirmPermanentDelete() {
    if (!pendingPermanentDelete || !onPermanentDeleteTask) return;

    const row = pendingPermanentDelete;
    setPendingPermanentDelete(null);

    await runBusy(row.id, async () => {
      await onPermanentDeleteTask(row.id);
      removeRow(row.id);
    });
  }

  const pendingDeleteBytes = pendingPermanentDelete
    ? (storageByTaskId[pendingPermanentDelete.id] ?? 0)
    : 0;

  const emptyLifecycleLabel =
    lifecycle === "active"
      ? "No active items"
      : lifecycle === "completed"
        ? "No completed items"
        : "No archived items";

  return (
    <>
      <div className="space-y-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Item lifecycle"
        >
          {LIFECYCLE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={lifecycle === tab.id}
              onClick={() => setLifecycle(tab.id)}
              className={filterPillClass(lifecycle === tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Storage filters"
        >
          {SCOPE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={scope === tab.id}
              onClick={() => setScope(tab.id)}
              className={filterPillClass(scope === tab.id)}
            >
              {tab.label}
            </button>
          ))}
          <span className="hidden h-5 w-px shrink-0 bg-zinc-200 sm:inline dark:bg-zinc-700" />
          {SORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={sort === tab.id}
              onClick={() => setSort(tab.id)}
              className={filterPillClass(sort === tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filteredRows.length > 0 ? (
          <p className="text-[11px] text-zinc-450 ml-0.5 dark:text-zinc-400">
            {filteredRows.length}{" "}
            {filteredRows.length === 1 ? "item" : "items"}
            {isLoadingSizes ? " · calculating…" : null}
            {!isLoadingSizes ? (
              <>
                {" · "}
                {formatStorageBytes(filteredStorageTotal)} total storage
              </>
            ) : null}
          </p>
        ) : null}

        <div className="max-h-[min(55vh,480px)] min-h-[12rem] overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          {isLoadingRows ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className="h-12 animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-800"
                />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              {emptyLifecycleLabel}
            </p>
          ) : filteredRows.length === 0 ? (
            <p className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
              {scope === "notes"
                ? "No notes in this view"
                : scope === "tasks"
                  ? "No tasks in this view"
                  : emptyLifecycleLabel}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5 p-1.5">
              {filteredRows.map((row, rowIndex) => {
                const storageBytes = storageByTaskId[row.id] ?? 0;
                const isBusy = busyTaskId === row.id;
                const tooltipBelow = rowIndex === 0;
                const actionTooltipId = (suffix: string) =>
                  `storage-action-${row.id}-${suffix}`;

                return (
                  <li
                    key={row.id}
                    className="group flex items-center gap-2 rounded-md px-2 py-2 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm text-zinc-900 dark:text-zinc-50">
                          {row.name || "(Untitled)"}
                        </p>
                        <span className="shrink-0 rounded-full bg-zinc-200/80 px-2 pt-0.5 pb-px text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {row.isNote ? "Note" : "Task"}
                        </span>
                      </div>
                      <p className="truncate text-[10px] text-zinc-450 dark:text-zinc-400">
                        {row.listName}
                      </p>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className="text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-200">
                        {isLoadingSizes && storageBytes === 0
                          ? "…"
                          : storageBytes > 0
                            ? formatStorageBytes(storageBytes)
                            : "—"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <StorageManagerActionButton
                        tooltipId={actionTooltipId("open-tab")}
                        tooltip="Open in new tab"
                        tooltipBelow={tooltipBelow}
                        ariaLabel={`Open ${row.name || "item"} in a new tab`}
                        onClick={() => openStorageItemInNewTab(row.id)}
                        buttonClassName="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#bdbdc0] transition-colors hover:bg-zinc-200/80 hover:text-zinc-600 dark:hover:bg-zinc-700 dark:hover:text-zinc-50"
                      >
                        <LuExternalLink
                          className="size-[14px]"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </StorageManagerActionButton>
                      {lifecycle === "completed" && onUncompleteTask ? (
                        <StorageManagerActionButton
                          tooltipId={actionTooltipId("restore-active")}
                          tooltip="Restore to active"
                          tooltipBelow={tooltipBelow}
                          ariaLabel={`Restore ${row.name} to active`}
                          disabled={isBusy}
                          onClick={() => void handleUncomplete(row)}
                          buttonClassName="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#bdbdc0] transition-colors group-hover:text-zinc-500 hover:bg-zinc-200/80 hover:text-zinc-600 disabled:opacity-50 dark:group-hover:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-50"
                        >
                          <LuRotateCcw className="size-[14px]" strokeWidth={2} />
                        </StorageManagerActionButton>
                      ) : null}
                      {lifecycle === "archived" ? (
                        <StorageManagerActionButton
                          tooltipId={actionTooltipId("restore")}
                          tooltip={`Restore ${row.isNote ? "note" : "task"}`}
                          tooltipBelow={tooltipBelow}
                          ariaLabel={`Restore ${row.name} from archive`}
                          disabled={isBusy}
                          onClick={() => void handleRestore(row)}
                          buttonClassName="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#bdbdc0] transition-colors group-hover:text-zinc-500 hover:bg-zinc-200/80 hover:text-zinc-600 disabled:opacity-50 dark:group-hover:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-50"
                        >
                          <LuRotateCcw className="size-[14px]" strokeWidth={2} />
                        </StorageManagerActionButton>
                      ) : null}
                      {lifecycle !== "archived" && onArchiveTask ? (
                        <StorageManagerActionButton
                          tooltipId={actionTooltipId("archive")}
                          tooltip="Archive"
                          tooltipBelow={tooltipBelow}
                          ariaLabel={`Archive ${row.name}`}
                          disabled={isBusy}
                          onClick={() => void handleArchive(row)}
                          buttonClassName="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#bdbdc0] transition-colors group-hover:text-zinc-500 hover:bg-zinc-200/80 hover:text-zinc-600 disabled:opacity-50 dark:group-hover:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-50"
                        >
                          <BsArchiveFill className="size-3.5" aria-hidden="true" />
                        </StorageManagerActionButton>
                      ) : null}
                      <StorageManagerActionButton
                        tooltipId={actionTooltipId("delete")}
                        tooltip="Delete permanently"
                        tooltipBelow={tooltipBelow}
                        ariaLabel={`Delete ${row.name} permanently`}
                        disabled={isBusy}
                        onClick={() => setPendingPermanentDelete(row)}
                        buttonClassName="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#bdbdc0] transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <LuTrash2 className="size-[14px]" strokeWidth={2} />
                      </StorageManagerActionButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <ConfirmModal
        open={pendingPermanentDelete !== null}
        title="Delete permanently?"
        message={
          pendingPermanentDelete
            ? `"${pendingPermanentDelete.name || "Untitled"}" will be removed forever and cannot be restored. ${
                pendingDeleteBytes > 0
                  ? permanentDeleteFreesLabel(pendingDeleteBytes)
                  : ""
              }`.trim()
            : ""
        }
        confirmLabel="Delete permanently"
        overlayClassName="z-[10020]"
        onConfirm={() => void confirmPermanentDelete()}
        onCancel={() => setPendingPermanentDelete(null)}
      />
    </>
  );
}