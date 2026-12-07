"use client";

import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { BiSearch } from "react-icons/bi";
import { LuCheck, LuInbox, LuList } from "react-icons/lu";
import type { TodoList } from "./todo-app";
import { FROSTED_POPOVER_SURFACE_CLASS } from "@/lib/frosted-popover-surface";
import { TASK_MODAL_CONTEXT_SURFACE_CLASS } from "@/lib/task-modal-context-surface";
import {
  TASK_LIST_CONTEXT_MENU_SURFACE_CLASS,
  getTaskListContextMenuShellClassName,
} from "@/lib/task-list-context-menu-surface";
import {
  TASK_CONTEXT_MENU_ITEM_TEXT_COLOR,
  taskContextMenuTextColor,
} from "@/lib/task-context-menu-colors";

type TaskMoveToSelectorProps = {
  lists: TodoList[];
  currentListId: string | null;
  query: string;
  onQueryChange: (value: string) => void;
  onSelectList: (listId: string) => void;
  onCancel: () => void;
  showCurrentList?: boolean;
  autoFocus?: boolean;
  tone?: "default" | "contextMenu";
  /** Calendar task modal: match sidebar task preview frosted surface. */
  surface?: "solid" | "frosted" | "modalContext" | "taskListContextMenu";
  /** Matches task row context menu frosted tokens (`--task-list-context-menu-*`). */
  surfacePresentationStyle?: CSSProperties;
  taskListPanelPopover?: boolean;
};

const TASK_CONTEXT_MENU_MOVE_FLYOUT_WIDTH_CLASS =
  "w-fit min-w-[120px] max-w-[240px]";

const TASK_CONTEXT_MENU_MOVE_ITEM_CLASS =
  "tcm-menu-item group flex h-[35px] w-full cursor-pointer items-center gap-1.5 pl-2 pr-3 text-left text-[14px] transition-colors hover:text-[#5c5c6a]!";

const TASK_CONTEXT_MENU_MOVE_LIST_ICON_STYLE = {
  color: "var(--tcm-icon)",
  ["--tcm-icon" as string]: "#bdbdca",
  ["--tcm-icon-hover" as string]: "#787889",
} as const;

const MOVE_TO_SURFACE_CLASS = {
  solid:
    "bg-white shadow-[0_12px_32px_rgba(0,0,0,0.12)] dark:bg-zinc-900 dark:shadow-[0_12px_32px_rgba(0,0,0,0.32)]",
  frosted: FROSTED_POPOVER_SURFACE_CLASS,
  modalContext: TASK_MODAL_CONTEXT_SURFACE_CLASS,
} as const;

function getListIcon(name: string) {
  if (name.trim().toLowerCase() === "inbox") {
    return LuInbox;
  }

  return LuList;
}

export function TaskMoveToSelector({
  lists,
  currentListId,
  query,
  onQueryChange,
  onSelectList,
  onCancel,
  showCurrentList = false,
  autoFocus = true,
  tone = "default",
  surface = "frosted",
  surfacePresentationStyle,
  taskListPanelPopover = false,
}: TaskMoveToSelectorProps) {
  const isContextMenuTone = tone === "contextMenu";
  const isTaskListContextMenuSurface = surface === "taskListContextMenu";
  const isFrostedSurface =
    surface === "frosted" || surface === "modalContext" || isTaskListContextMenuSurface;
  const inputRef = useRef<HTMLInputElement>(null);
  const trimmedQuery = query.trim();

  useEffect(() => {
    if (!autoFocus) return;

    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [autoFocus]);

  const filteredLists = useMemo(() => {
    const candidates = showCurrentList
      ? lists
      : lists.filter((list) => list.id !== currentListId);
    const normalized = trimmedQuery.toLowerCase();
    if (!normalized) return candidates;

    return candidates.filter((list) =>
      list.name.toLowerCase().includes(normalized),
    );
  }, [currentListId, lists, showCurrentList, trimmedQuery]);

  const flyoutWidthClass = isContextMenuTone
    ? TASK_CONTEXT_MENU_MOVE_FLYOUT_WIDTH_CLASS
    : "w-[240px]";

  const rootClassName = isTaskListContextMenuSurface
    ? `${flyoutWidthClass} ${getTaskListContextMenuShellClassName(taskListPanelPopover)} ${TASK_LIST_CONTEXT_MENU_SURFACE_CLASS}`
    : `${flyoutWidthClass} overflow-visible rounded-3xl ${MOVE_TO_SURFACE_CLASS[surface]}`;

  const rootStyle = isTaskListContextMenuSurface
    ? ({
        ...surfacePresentationStyle,
        color: isContextMenuTone
          ? TASK_CONTEXT_MENU_ITEM_TEXT_COLOR
          : undefined,
      } as CSSProperties)
    : undefined;

  return (
    <div
      role="dialog"
      aria-label="Move to list"
      className={rootClassName}
      style={rootStyle}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="relative z-1 overflow-hidden rounded-[inherit]">
      <div
        className={`border-b ${
          isContextMenuTone ? "py-2 pl-2 pr-3" : "px-3 py-2.5"
        } ${
          isFrostedSurface
            ? "border-zinc-200/70 dark:border-zinc-700/70"
            : "border-zinc-200 dark:border-zinc-700"
        }`}
      >
        <div
          className={`flex items-center ${isContextMenuTone ? "gap-1" : "gap-2"}`}
        >
          <BiSearch
            className={`size-4 shrink-0 ${isContextMenuTone ? "" : "text-zinc-400"}`}
            style={
              isContextMenuTone
                ? taskContextMenuTextColor("icon400")
                : undefined
            }
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search"
            aria-label="Search lists"
            className={`min-w-0 flex-1 bg-transparent outline-none dark:text-zinc-50 ${
              isContextMenuTone
                ? "text-[14px] placeholder:text-[#9090aa]"
                : "text-sm text-zinc-900 placeholder:text-zinc-400"
            }`}
            style={
              isContextMenuTone
                ? taskContextMenuTextColor("textPrimary")
                : undefined
            }
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onCancel();
              }
            }}
          />
        </div>
      </div>

      <div className="max-h-[240px] overflow-y-auto py-1">
        {filteredLists.length === 0 ? (
          <p
            className={`px-4 py-3 text-sm dark:text-zinc-500 ${
              isContextMenuTone ? "" : "text-zinc-400"
            }`}
            style={
              isContextMenuTone
                ? taskContextMenuTextColor("icon400")
                : undefined
            }
          >
            {trimmedQuery ? "No matching lists" : "No lists"}
          </p>
        ) : (
          filteredLists.map((list) => {
            const Icon = getListIcon(list.name);
            const isCurrent = list.id === currentListId;

            return (
              <button
                key={list.id}
                type="button"
                disabled={showCurrentList && isCurrent}
                onClick={() => onSelectList(list.id)}
                className={`flex w-full items-center text-left transition-colors ${
                  isContextMenuTone && isTaskListContextMenuSurface
                    ? TASK_CONTEXT_MENU_MOVE_ITEM_CLASS
                    : isContextMenuTone
                      ? "tcm-menu-item h-[34px] gap-1.5 pl-2 pr-3 text-xs"
                      : "h-[38px] gap-2.5 px-4 text-sm"
                } ${
                  showCurrentList && isCurrent
                    ? "cursor-default text-[#4873c7] dark:text-[#7da2ff]"
                    : `cursor-pointer ${
                        isTaskListContextMenuSurface
                          ? ""
                          : isFrostedSurface
                            ? "text-zinc-800 hover:bg-white/45 dark:text-zinc-100 dark:hover:bg-white/[0.08]"
                            : isContextMenuTone
                              ? "hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/70"
                              : "text-zinc-800 hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/70"
                      }`
                }`}
                style={
                  isContextMenuTone &&
                  !(showCurrentList && isCurrent) &&
                  !isTaskListContextMenuSurface
                    ? taskContextMenuTextColor("textSecondary")
                    : undefined
                }
              >
                <Icon
                  className={`size-4 shrink-0 ${
                    showCurrentList && isCurrent
                      ? "tcm-icon text-[#4873c7] dark:text-[#7da2ff]"
                      : isContextMenuTone && isTaskListContextMenuSurface
                        ? "tcm-icon"
                        : isContextMenuTone
                          ? "dark:text-zinc-400"
                          : "text-zinc-500 dark:text-zinc-400"
                  }`}
                  style={
                    showCurrentList && isCurrent
                      ? undefined
                      : isContextMenuTone && isTaskListContextMenuSurface
                        ? TASK_CONTEXT_MENU_MOVE_LIST_ICON_STYLE
                        : isContextMenuTone
                          ? taskContextMenuTextColor("icon500")
                          : undefined
                  }
                />
                <span className="min-w-0 flex-1 truncate">{list.name}</span>
                {showCurrentList && isCurrent ? (
                  <LuCheck className="size-4 shrink-0" aria-hidden="true" />
                ) : null}
              </button>
            );
          })
        )}
      </div>
      </div>
    </div>
  );
}
