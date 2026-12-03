import { getTaskContextMenuSurfaceChromeStyle } from "@/lib/task-context-menu-colors";
import {
  getTaskListContextMenuShellClassName,
  getTaskListContextMenuSurfacePresentationStyle,
  TASK_LIST_CONTEXT_MENU_SURFACE_CLASS,
} from "@/lib/task-list-context-menu-surface";

export const SIDEBAR_CONTEXT_MENU_SURFACE_CLASS =
  TASK_LIST_CONTEXT_MENU_SURFACE_CLASS;

export function getSidebarContextMenuShellClassName(extra = "") {
  return `${getTaskListContextMenuShellClassName(true)} ${extra}`.trim();
}

export function getSidebarContextMenuPresentationStyle() {
  return {
    ...getTaskContextMenuSurfaceChromeStyle(),
    ...getTaskListContextMenuSurfacePresentationStyle(),
  };
}

export const SIDEBAR_CONTEXT_MENU_ITEM_CLASS =
  "group tcm-menu-item flex h-[35px] w-full cursor-pointer items-center px-3 text-left text-sm hover:text-[#5c5c6a]!";

export const SIDEBAR_CONTEXT_MENU_DELETE_ITEM_CLASS =
  "group tcm-menu-item tcm-menu-item--delete flex h-[37px] w-full cursor-pointer items-center px-3 text-left text-sm transition-colors";

export const SIDEBAR_CONTEXT_MENU_BODY_CLASS = `task-context-window-body ${TASK_LIST_CONTEXT_MENU_SURFACE_CLASS} rounded-[26px]! px-0 pt-0 pb-0`;