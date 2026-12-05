"use client";

import { createPortal } from "react-dom";
import type { RefObject } from "react";
import { ContextWindowMenuTransition } from "./context-window-menu-transition";
import { AiOutlineDelete } from "react-icons/ai";
import { MdDriveFileRenameOutline } from "react-icons/md";

export type FolderContextMenuPosition = {
  top: number;
  left: number;
};

type FolderContextMenuProps = {
  folderName: string;
  fixedPosition: FolderContextMenuPosition;
  menuRef?: RefObject<HTMLDivElement | null>;
  onRename: () => void;
  onRemove: () => void;
  open?: boolean;
  onExited?: () => void;
};

const MENU_WIDTH = 144;
const MENU_HEIGHT = 88;
const FOLDER_CONTEXT_MENU_ROW_GAP = 4;
const FOLDER_CONTEXT_MENU_LEFT_NUDGE = 3;

export function getFolderContextMenuPositionFromRowAnchor(
  anchor: Pick<DOMRect, "top" | "right" | "height">,
  menuWidth = MENU_WIDTH,
  menuHeight = MENU_HEIGHT,
): FolderContextMenuPosition {
  const top = anchor.top + anchor.height / 2 - menuHeight / 2;
  const left = anchor.right + FOLDER_CONTEXT_MENU_ROW_GAP - FOLDER_CONTEXT_MENU_LEFT_NUDGE;
  return clampFolderContextMenuPosition(top, left, menuWidth, menuHeight);
}

export function clampFolderContextMenuPosition(
  top: number,
  left: number,
  menuWidth = MENU_WIDTH,
  menuHeight = MENU_HEIGHT,
): FolderContextMenuPosition {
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

export function FolderContextMenu({
  folderName,
  fixedPosition,
  menuRef,
  onRename,
  onRemove,
  open = true,
  onExited,
}: FolderContextMenuProps) {
  return createPortal(
    <ContextWindowMenuTransition
      open={open}
      onExited={onExited}
      innerRef={menuRef}
      role="menu"
      aria-label={`Menu for ${folderName}`}
      motionTransformOrigin="top left"
      className="fixed z-[10050]"
      style={{
        top: fixedPosition.top,
        left: fixedPosition.left,
      }}
    >
      <div className="sidebar-context-menu w-36 py-1">
        <button
          type="button"
          role="menuitem"
          className="group flex h-[35px] w-full items-center gap-2.5 px-3 text-left text-sm ptxt-900 hover:bg-zinc-100 dark:ptxt-50 dark:hover:bg-zinc-800"
          onClick={onRename}
        >
          <MdDriveFileRenameOutline
            className="size-[18px] shrink-0 text-[#b3b5b7] group-hover:text-[#9194a0]"
            aria-hidden="true"
          />
          Rename
        </button>
        <button
          type="button"
          role="menuitem"
          className="group flex h-[35px] w-full items-center gap-2.5 px-3 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
          onClick={onRemove}
        >
          <AiOutlineDelete
            className="size-[18px] shrink-0 text-[#ee5353] group-hover:text-[#cc5353]"
            aria-hidden="true"
          />
          Delete
        </button>
      </div>
    </ContextWindowMenuTransition>,
    document.body,
  );
}
