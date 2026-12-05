"use client";

import { PiListStarThin, PiNoteThin } from "react-icons/pi";
import { RiDeleteBinLine } from "react-icons/ri";
import { LuX } from "react-icons/lu";
import {
  TASK_CONTEXT_MENU_COLORS,
  taskContextMenuIconStyle,
} from "@/lib/task-context-menu-colors";

type TaskListBulkEditBarProps = {
  selectedCount: number;
  showConvertToNotes: boolean;
  showConvertToTasks: boolean;
  showDelete: boolean;
  onConvertToNotes: () => void;
  onConvertToTasks: () => void;
  onDelete: () => void;
  onDismiss: () => void;
};

export function TaskListBulkEditBar({
  selectedCount,
  showConvertToNotes,
  showConvertToTasks,
  showDelete,
  onConvertToNotes,
  onConvertToTasks,
  onDelete,
  onDismiss,
}: TaskListBulkEditBarProps) {
  return (
    <div
      data-task-bulk-edit-bar
      className="pointer-events-auto absolute bottom-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-[20px] border border-[#e3e6ec] bg-white/[0.92] px-2 py-1.5 shadow-[0_8px_28px_-6px_rgba(15,23,42,0.22),0_0_0_1px_rgba(15,23,42,0.04)] backdrop-blur-[10px] dark:border-zinc-700 dark:bg-zinc-900/[0.9]"
      role="toolbar"
      aria-label={`Bulk edit ${selectedCount} items`}
    >
      <span className="shrink-0 px-2 text-[12px] font-medium text-zinc-600 dark:text-zinc-300">
        {selectedCount} selected
      </span>
      <div className="mx-0.5 h-5 w-px shrink-0 bg-zinc-200 dark:bg-zinc-700" />
      {showConvertToNotes ? (
        <button
          type="button"
          className="flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          onClick={onConvertToNotes}
        >
          <PiNoteThin
            className="size-[15px] shrink-0"
            style={taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon350)}
            aria-hidden
          />
          Convert to notes
        </button>
      ) : null}
      {showConvertToTasks ? (
        <button
          type="button"
          className="flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          onClick={onConvertToTasks}
        >
          <PiListStarThin
            className="size-[15px] shrink-0"
            style={taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon350)}
            aria-hidden
          />
          Convert to tasks
        </button>
      ) : null}
      {showDelete ? (
        <button
          type="button"
          className="flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
          onClick={onDelete}
        >
          <RiDeleteBinLine className="size-[15px] shrink-0" aria-hidden />
          Delete
        </button>
      ) : null}
      <button
        type="button"
        aria-label="Clear selection"
        className="ml-0.5 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        onClick={onDismiss}
      >
        <LuX className="size-4" aria-hidden />
      </button>
    </div>
  );
}