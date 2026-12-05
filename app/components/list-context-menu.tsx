"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { RefObject } from "react";
import { BiChevronRight } from "react-icons/bi";
import { RiAiGenerateText, RiDeleteBinLine, RiEditLine } from "react-icons/ri";
import {
  SIDEBAR_FOLDER_ICON_CLASS,
  SidebarFolderIcon,
} from "./sidebar-folder-icon";
import {
  getSidebarContextMenuPresentationStyle,
  getSidebarContextMenuShellClassName,
  SIDEBAR_CONTEXT_MENU_BODY_CLASS,
  SIDEBAR_CONTEXT_MENU_DELETE_ITEM_CLASS,
  SIDEBAR_CONTEXT_MENU_ITEM_CLASS,
} from "@/lib/sidebar-context-menu-chrome";
import {
  TASK_CONTEXT_MENU_COLORS,
  taskContextMenuIconStyle,
  taskContextMenuTextColor,
} from "@/lib/task-context-menu-colors";
import { TASK_LIST_CONTEXT_WINDOW_MOTION } from "@/lib/context-window-motion-variants";
import { ContextWindowMenuTransition } from "./context-window-menu-transition";

export type ListContextMenuPosition = {
  top: number;
  left: number;
};

type ListFolderOption = {
  id: string;
  name: string;
};

type ListContextMenuProps = {
  listName: string;
  fixedPosition: ListContextMenuPosition;
  menuRef?: RefObject<HTMLDivElement | null>;
  folders?: ListFolderOption[];
  currentFolderId?: string | null;
  onEdit: () => void;
  onRename: () => void;
  onRemove: () => void;
  onMoveToFolder?: (folderId: string | null) => void;
  onHoverAway?: () => void;
  onPointerEnter?: () => void;
  open?: boolean;
  onExited?: () => void;
};

const MENU_WIDTH = 176;
const MENU_HEIGHT = 155;
/** Above `.calendar-panel` (`z-[4000]`) so menus opened from the sidebar are not covered. */
const LIST_CONTEXT_MENU_Z_CLASS = "z-[10050]";
const LIST_CONTEXT_MENU_ROW_GAP = 1;
const LIST_CONTEXT_MENU_PADDING_TOP_PX = 6;
const LIST_CONTEXT_MENU_ROW_HEIGHT_PX = 35;
/** Edit, Rename, then Move to — vertical center of the Move to row (px from menu top). */
const LIST_CONTEXT_MENU_MOVE_ROW_CENTER_TOP_PX =
  LIST_CONTEXT_MENU_PADDING_TOP_PX +
  LIST_CONTEXT_MENU_ROW_HEIGHT_PX * 2 +
  LIST_CONTEXT_MENU_ROW_HEIGHT_PX / 2;

export function getListContextMenuPositionFromRowAnchor(
  anchor: Pick<DOMRect, "top" | "right" | "height">,
  menuWidth = MENU_WIDTH,
  menuHeight = MENU_HEIGHT,
): ListContextMenuPosition {
  const top = anchor.top + anchor.height / 2 - menuHeight / 2;
  const left = anchor.right + LIST_CONTEXT_MENU_ROW_GAP;
  return clampListContextMenuPosition(top, left, menuWidth, menuHeight);
}

export const sidebarContextMenuItemWithIconClassName =
  "tcm-menu-item-with-icon flex items-center gap-2 leading-none text-[14px]";

export const sidebarContextMenuItemIconSlotClassName =
  "flex size-[21px] shrink-0 items-center justify-center [&>svg]:block";

const menuItemWithIconClassName = sidebarContextMenuItemWithIconClassName;
const menuItemIconSlotClassName = sidebarContextMenuItemIconSlotClassName;

export function clampListContextMenuPosition(
  top: number,  
  left: number,
  menuWidth = MENU_WIDTH,
  menuHeight = MENU_HEIGHT,
): ListContextMenuPosition {
  if (typeof window === "undefined") {
    return { top, left };
  }

  const maxLeft = window.innerWidth - menuWidth - 8;
  const maxTop = window.innerHeight - menuHeight - 8;

  return {
    top: Math.min(Math.max(8, top), maxTop),
    left: Math.min(Math.max(8, left), maxLeft),
  };
}

export function ListContextMenu({
  listName,
  fixedPosition,
  menuRef,
  folders = [],
  currentFolderId = null,
  onEdit,
  onRename,
  onRemove,
  onMoveToFolder,
  onHoverAway,
  onPointerEnter,
  open = true,
  onExited,
}: ListContextMenuProps) {
  const [isMoveSubmenuOpen, setIsMoveSubmenuOpen] = useState(false);
  const menuHoverAwayCloseTimerRef = useRef<number | null>(null);
  const moveSubmenuCloseTimerRef = useRef<number | null>(null);
  const moveTargets = folders.filter((folder) => folder.id !== currentFolderId);
  const showMoveItem = Boolean(
    onMoveToFolder && (moveTargets.length > 0 || currentFolderId),
  );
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

  const clearMoveSubmenuCloseTimer = () => {
    if (moveSubmenuCloseTimerRef.current !== null) {
      window.clearTimeout(moveSubmenuCloseTimerRef.current);
      moveSubmenuCloseTimerRef.current = null;
    }
  };

  const openMoveSubmenu = () => {
    if (!showMoveItem) return;
    clearMoveSubmenuCloseTimer();
    setIsMoveSubmenuOpen(true);
  };

  const scheduleCloseMoveSubmenu = () => {
    clearMoveSubmenuCloseTimer();
    moveSubmenuCloseTimerRef.current = window.setTimeout(() => {
      moveSubmenuCloseTimerRef.current = null;
      setIsMoveSubmenuOpen(false);
    }, 120);
  };

  useEffect(() => {
    return () => {
      clearMenuHoverAwayCloseTimer();
      clearMoveSubmenuCloseTimer();
    };
  }, []);

  return createPortal(
    <ContextWindowMenuTransition
      open={open}
      onExited={onExited}
      motionTiming={TASK_LIST_CONTEXT_WINDOW_MOTION}
      innerRef={menuRef}
      role="menu"
      aria-label={`Menu for ${listName}`}
      motionTransformOrigin="top left"
      className={`fixed ${LIST_CONTEXT_MENU_Z_CLASS}`}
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
        className="relative"
        onMouseLeave={() => {
          clearMoveSubmenuCloseTimer();
          setIsMoveSubmenuOpen(false);
        }}
      >
        <div
          className={`task-list-context-menu z-1000 w-[155px] ${getSidebarContextMenuShellClassName()}`}
          style={surfacePresentationStyle}
        >
          <div
            className={SIDEBAR_CONTEXT_MENU_BODY_CLASS}
            style={surfacePresentationStyle}
          >
            <button
              type="button"
              role="menuitem"
              className={`${SIDEBAR_CONTEXT_MENU_ITEM_CLASS} cursor-pointer`}
              onClick={onEdit}
            >
              <span className={menuItemWithIconClassName}>
                <span className={menuItemIconSlotClassName}>
                  <RiEditLine
                    className="tcm-icon size-[18px] mb-[2px]"
                    aria-hidden="true"
                    style={taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon450)}
                  />
                </span>
                Edit
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${SIDEBAR_CONTEXT_MENU_ITEM_CLASS} cursor-pointer`}
              onClick={onRename}
            >
              <span className={menuItemWithIconClassName}>
                <span className={menuItemIconSlotClassName}>
                  <RiAiGenerateText
                    className="tcm-icon size-[20px] mb-[2px]"
                    style={{
                      ...taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon450),
                      transform: "scaleX(0.87)",
                    }}
                    strokeWidth={0.05}
                  />
                </span>
                Rename
              </span>
            </button>
            {showMoveItem ? (
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={isMoveSubmenuOpen}
                className={`${SIDEBAR_CONTEXT_MENU_ITEM_CLASS} cursor-pointer justify-between ${
                  isMoveSubmenuOpen ? "tcm-menu-item--active" : ""
                }`}
                onMouseEnter={openMoveSubmenu}
                onMouseLeave={scheduleCloseMoveSubmenu}
                onClick={(event) => {
                  event.stopPropagation();
                  openMoveSubmenu();
                }}
              >
                <span className={`${menuItemWithIconClassName} min-w-0`}>
                  <span className={menuItemIconSlotClassName}>
                    <SidebarFolderIcon className={SIDEBAR_FOLDER_ICON_CLASS} />
                  </span>
                  Move to
                </span>
                <BiChevronRight
                  className="tcm-icon mb-[2px] size-4 shrink-0"
                  style={taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon350)}
                />
              </button>
            ) : null}
            <div
              role="separator"
              className="task-list-context-menu-delete-divider border-t"
            />
            <button
              type="button"
              role="menuitem"
              className={`${SIDEBAR_CONTEXT_MENU_DELETE_ITEM_CLASS} cursor-pointer`}
              style={taskContextMenuTextColor("deleteText")}
              onClick={onRemove}
            >
              <span className={menuItemWithIconClassName}>
                <span className="flex size-[25px] shrink-0 items-center justify-center [&>svg]:block [&>svg]:size-[21px]">
                  <RiDeleteBinLine
                    className="tcm-icon mb-[2px] ml-[3px] !size-[18px]"
                    style={{
                      ...taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.deleteIcon),
                      transform: "scaleX(0.87)",
                    }}
                    strokeWidth={0.2}
                  />
                </span>
                Remove
              </span>
            </button>
          </div>
        </div>

        {showMoveItem && isMoveSubmenuOpen ? (
          <div
            role="menu"
            aria-label="Move list to folder"
            className={`task-list-context-menu absolute left-full z-10 w-44 ${getSidebarContextMenuShellClassName()}`}
            style={{
              top: LIST_CONTEXT_MENU_MOVE_ROW_CENTER_TOP_PX,
              transform: "translateY(-50%)",
              ...surfacePresentationStyle,
            }}
            onMouseEnter={openMoveSubmenu}
            onMouseLeave={scheduleCloseMoveSubmenu}
          >
            <div
              className={SIDEBAR_CONTEXT_MENU_BODY_CLASS}
              style={surfacePresentationStyle}
            >
              {moveTargets.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  role="menuitem"
                  className={`${SIDEBAR_CONTEXT_MENU_ITEM_CLASS} cursor-pointer`}
                  onClick={() => onMoveToFolder?.(folder.id)}
                >
                  <span className={menuItemWithIconClassName}>
                    <span className={menuItemIconSlotClassName}>
                      <SidebarFolderIcon className={SIDEBAR_FOLDER_ICON_CLASS} />
                    </span>
                    <span className="min-w-0 truncate">{folder.name}</span>
                  </span>
                </button>
              ))}
              {currentFolderId ? (
                <>
                  {moveTargets.length > 0 ? (
                    <div
                      role="separator"
                      className="task-list-context-menu-delete-divider border-t"
                    />
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    className={`${SIDEBAR_CONTEXT_MENU_ITEM_CLASS} cursor-pointer text-[15px]`}
                    onClick={() => onMoveToFolder?.(null)}
                  >
                    Remove from folder
                  </button>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </ContextWindowMenuTransition>,
    document.body,
  );
}
