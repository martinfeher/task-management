"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { RefObject } from "react";
import { LuList } from "react-icons/lu";
import {
  clampListContextMenuPosition,
  sidebarContextMenuItemIconSlotClassName,
  sidebarContextMenuItemWithIconClassName,
} from "./list-context-menu";
import {
  SIDEBAR_FOLDER_ICON_CLASS,
  SidebarFolderIcon,
} from "./sidebar-folder-icon";
import {
  getSidebarContextMenuPresentationStyle,
  SIDEBAR_CONTEXT_MENU_ITEM_CLASS,
  SIDEBAR_CONTEXT_MENU_SURFACE_CLASS,
} from "@/lib/sidebar-context-menu-chrome";
import {
  TASK_CONTEXT_MENU_COLORS,
  taskContextMenuIconStyle,
} from "@/lib/task-context-menu-colors";
import { ContextWindowMenuTransition } from "./context-window-menu-transition";

export type SidebarAddContextMenuPosition = {
  top: number;
  left: number;
};

const SIDEBAR_ADD_CONTEXT_MENU_WIDTH_PX = 110;
const MENU_WIDTH = SIDEBAR_ADD_CONTEXT_MENU_WIDTH_PX;
const MENU_HEIGHT = 82;
const MENU_ROW_GAP = 1;

/** Above `.calendar-panel` (`z-[4000]`) so menus opened from the sidebar are not covered. */
const SIDEBAR_ADD_CONTEXT_MENU_Z_CLASS = "z-[10050]";

const SIDEBAR_ADD_CONTEXT_MENU_SHELL_CLASS =
  "task-list-context-menu sidebar-add-context-menu mt-2 z-1000 overflow-hidden border border-[#e7e9ef] dark:border-zinc-700 task-list-context-menu-popover";

const SIDEBAR_ADD_CONTEXT_MENU_BODY_CLASS = `task-context-window-body ${SIDEBAR_CONTEXT_MENU_SURFACE_CLASS}  px-0 pt-0 pb-0`;

const SIDEBAR_ADD_CONTEXT_MENU_ITEM_LABEL_CLASS =
  "tcm-menu-item-label inline-flex flex-col items-start transition-all duration-200 group-hover:scale-101 after:content-[attr(data-text)] after:h-0 after:invisible after:overflow-hidden after:select-none";

export function getSidebarAddContextMenuPositionFromAnchor(
  anchor: Pick<DOMRect, "top" | "right" | "height">,
  menuWidth = MENU_WIDTH,
  menuHeight = MENU_HEIGHT,
): SidebarAddContextMenuPosition {
  const top = anchor.top + anchor.height / 2 - menuHeight / 2;
  const left = anchor.right + MENU_ROW_GAP;
  return clampListContextMenuPosition(top, left, menuWidth, menuHeight);
}

type SidebarAddContextMenuProps = {
  fixedPosition: SidebarAddContextMenuPosition;
  menuRef?: RefObject<HTMLDivElement | null>;
  onAddFolder: () => void;
  onAddList: () => void;
  onHoverAway?: () => void;
  onPointerEnter?: () => void;
  open?: boolean;
  onExited?: () => void;
};

export function SidebarAddContextMenu({
  fixedPosition,
  menuRef,
  onAddFolder,
  onAddList,
  onHoverAway,
  onPointerEnter,
  open = true,
  onExited,
}: SidebarAddContextMenuProps) {
  const menuHoverAwayCloseTimerRef = useRef<number | null>(null);
  const surfacePresentationStyle = getSidebarContextMenuPresentationStyle();

  const clearMenuHoverAwayCloseTimer = () => {
    if (menuHoverAwayCloseTimerRef.current !== null) {
      window.clearTimeout(menuHoverAwayCloseTimerRef.current);
      menuHoverAwayCloseTimerRef.current = null;
    }
  };

  const scheduleMenuHoverAwayClose = () => {
    if (!onHoverAway) return;
    clearMenuHoverAwayCloseTimer();
    menuHoverAwayCloseTimerRef.current = window.setTimeout(() => {
      menuHoverAwayCloseTimerRef.current = null;
      onHoverAway();
    }, 120);
  };

  useEffect(() => {
    return () => clearMenuHoverAwayCloseTimer();
  }, []);

  return createPortal(
    <ContextWindowMenuTransition
      open={open}
      onExited={onExited}
      innerRef={menuRef}
      role="menu"
      aria-label="Add list or folder"
      motionTransformOrigin="top left"
      className={`fixed ${SIDEBAR_ADD_CONTEXT_MENU_Z_CLASS}`}
      style={{
        top: fixedPosition.top,
        left: fixedPosition.left,
      }}
      onMouseEnter={() => {
        clearMenuHoverAwayCloseTimer();
        onPointerEnter?.();
      }}
      onMouseLeave={scheduleMenuHoverAwayClose}
    >
      <div
        className={SIDEBAR_ADD_CONTEXT_MENU_SHELL_CLASS}
        style={{ ...surfacePresentationStyle, width: MENU_WIDTH }}
      >
        <div
          className={SIDEBAR_ADD_CONTEXT_MENU_BODY_CLASS}
          style={surfacePresentationStyle}
        >
          <button
            type="button"
            role="menuitem"
            className={`${SIDEBAR_CONTEXT_MENU_ITEM_CLASS} cursor-pointer`}
            onClick={onAddFolder}
          >
            <span className={sidebarContextMenuItemWithIconClassName}>
              <span className={sidebarContextMenuItemIconSlotClassName}>
                <SidebarFolderIcon
                  className={`${SIDEBAR_FOLDER_ICON_CLASS} transition-[filter] duration-200 group-hover:brightness-[0.92] group-focus-visible:brightness-[0.83]`}
                />
              </span>
              <span data-text="Folder" className={SIDEBAR_ADD_CONTEXT_MENU_ITEM_LABEL_CLASS}>
                Folder
              </span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${SIDEBAR_CONTEXT_MENU_ITEM_CLASS} cursor-pointer`}
            onClick={onAddList}
          >
            <span className={sidebarContextMenuItemWithIconClassName}>
              <span className={sidebarContextMenuItemIconSlotClassName}>
                <LuList
                  className="tcm-icon size-[15px] mb-[2.5px]"
                  style={taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon350)}
                />
              </span>
              <span data-text="List" className={SIDEBAR_ADD_CONTEXT_MENU_ITEM_LABEL_CLASS}>
                List
              </span>
            </span>
          </button>
        </div>
      </div>
    </ContextWindowMenuTransition>,
    document.body,
  );
}