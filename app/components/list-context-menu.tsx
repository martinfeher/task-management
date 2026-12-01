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
import { VscRename } from "react-icons/vsc";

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

const menuItemClassName =
  "flex h-[35px] w-full cursor-pointer items-center px-3 text-left text-sm text-zinc-700 hover:bg-zinc-100 dark:ptxt-50 dark:hover:bg-zinc-800";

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
}: ListContextMenuProps) {
  const [isMoveSubmenuOpen, setIsMoveSubmenuOpen] = useState(false);
  const menuHoverAwayCloseTimerRef = useRef<number | null>(null);
  const moveSubmenuCloseTimerRef = useRef<number | null>(null);
  const moveTargets = folders.filter((folder) => folder.id !== currentFolderId);
  const showMoveItem = Boolean(
    onMoveToFolder && (moveTargets.length > 0 || currentFolderId),
  );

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
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Menu for ${listName}`}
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
        <div className="sidebar-context-menu w-[155px] pt-1.5 pb-0.5 px-1.5 z-1000">
          <button
            type="button"
            role="menuitem"
            className={`${menuItemClassName} group rounded-[7px] cursor-pointer gap-2.5`}
            onClick={onEdit}
          >
            <RiEditLine
              className="size-[18px] mb-[2px] shrink-0 text-[#b3b5b7] group-hover:text-[#9194a0]"
              aria-hidden="true"
            />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${menuItemClassName} group rounded-[7px] cursor-pointer gap-2.5`}
            onClick={onRename}
          >
            <RiAiGenerateText
              className="size-[20px] mb-[2px] shrink-0 text-[#b3b5b7] group-hover:text-[#9194a0]"
              style={{ transform: "scaleX(0.87)" }}
              strokeWidth={0.05}
            />
            Rename
          </button>
          {showMoveItem ? (
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={isMoveSubmenuOpen}
              className={`${menuItemClassName} group rounded-[7px] cursor-pointer justify-between ${
                isMoveSubmenuOpen ? "bg-zinc-100 dark:bg-zinc-800" : ""
              }`}
              onMouseEnter={openMoveSubmenu}
              onMouseLeave={scheduleCloseMoveSubmenu}
              onClick={(event) => {
                event.stopPropagation();
                openMoveSubmenu();
              }}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <SidebarFolderIcon className={SIDEBAR_FOLDER_ICON_CLASS} />
                Move to
              </span>
              <BiChevronRight
                className="size-4 shrink-0 mb-[2px] text-zinc-300 group-hover:text-zinc-500"
              />
            </button>
          ) : null}
          <div className="mx-3 my-1 h-px bg-zinc-200 dark:bg-zinc-700" />
          <button
            type="button"
            role="menuitem"
            className="flex h-[35px] group rounded-[7px] w-full items-center gap-2.5 px-3 text-left text-sm text-red-600  cursor-pointer hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
            onClick={onRemove}
          >
            <RiDeleteBinLine
              className="size-[21px]! pb-[3px]! shrink-0 text-[#ee5353] group-hover:text-[#cc5353]"
              style={{ transform: "scaleX(0.87)" }}
              strokeWidth={0.05}
            />
            Remove
          </button>
        </div>

        {showMoveItem && isMoveSubmenuOpen ? (
          <div
            role="menu"
            aria-label="Move list to folder"
            className="sidebar-context-menu absolute left-full z-10 w-44 py-1"
            style={{
              top: LIST_CONTEXT_MENU_MOVE_ROW_CENTER_TOP_PX,
              transform: "translateY(-50%)",
            }}
            onMouseEnter={openMoveSubmenu}
            onMouseLeave={scheduleCloseMoveSubmenu}
          >
            {moveTargets.map((folder) => (
              <button
                key={folder.id}
                type="button"
                role="menuitem"
                className={`${menuItemClassName} gap-2.5`}
                onClick={() => onMoveToFolder?.(folder.id)}
              >
                <SidebarFolderIcon className={SIDEBAR_FOLDER_ICON_CLASS} />
                <span className="min-w-0 truncate">{folder.name}</span>
              </button>
            ))}
            {currentFolderId ? (
              <>
                {moveTargets.length > 0 ? (
                  <div className="mx-3 my-1 h-px bg-zinc-200 dark:bg-zinc-700" />
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  className={menuItemClassName}
                  onClick={() => onMoveToFolder?.(null)}
                >
                  Remove from folder
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
