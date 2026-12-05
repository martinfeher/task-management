"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { RiDeleteBinLine, RiEditLine, RiPaletteLine } from "react-icons/ri";
import { FROSTED_POPOVER_SURFACE_CLASS } from "@/lib/frosted-popover-surface";
import {
  getLabelColor,
  LABEL_PRESET_COLORS,
  normalizeLabelColorHex,
} from "@/lib/label-colors";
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
import type { TaskLabel } from "./todo-app";
import { TASK_LIST_CONTEXT_WINDOW_MOTION } from "@/lib/context-window-motion-variants";
import { ContextWindowMenuTransition } from "./context-window-menu-transition";
import {
  sidebarContextMenuItemIconSlotClassName,
  sidebarContextMenuItemWithIconClassName,
} from "./list-context-menu";

export type LabelContextMenuPosition = {
  top: number;
  left: number;
};

type LabelContextMenuProps = {
  label: TaskLabel;
  fixedPosition: LabelContextMenuPosition;
  menuRef?: RefObject<HTMLDivElement | null>;
  onEditTitle: () => void;
  onDelete: () => void;
  onColorChange: (color: string) => void;
  onHoverAway?: () => void;
  onPointerEnter?: () => void;
  open?: boolean;
  onExited?: () => void;
};

const MENU_WIDTH = 176;
const MENU_HEIGHT = 108;
const MENU_BODY_HEIGHT = 35 * 3 + 8;
const LABEL_CONTEXT_MENU_ROW_GAP = 1;

export function clampLabelContextMenuPosition(
  top: number,
  left: number,
  menuWidth = MENU_WIDTH,
  menuHeight = MENU_HEIGHT,
): LabelContextMenuPosition {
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

export function getLabelContextMenuPositionFromRowAnchor(
  anchor: Pick<DOMRect, "top" | "right" | "height">,
  menuWidth = MENU_WIDTH,
  menuHeight = MENU_HEIGHT,
): LabelContextMenuPosition {
  const top = anchor.top + anchor.height / 2 - menuHeight / 2;
  const left = anchor.right + LABEL_CONTEXT_MENU_ROW_GAP;
  return clampLabelContextMenuPosition(top, left, menuWidth, menuHeight);
}

export function LabelContextMenu({
  label,
  fixedPosition,
  menuRef,
  onEditTitle,
  onDelete,
  onColorChange,
  onHoverAway,
  onPointerEnter,
  open = true,
  onExited,
}: LabelContextMenuProps) {
  const labelColor = getLabelColor(label);
  const [showPresets, setShowPresets] = useState(false);
  const colorInputRef = useRef<HTMLInputElement>(null);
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
      motionTiming={TASK_LIST_CONTEXT_WINDOW_MOTION}
      innerRef={menuRef}
      motionTransformOrigin="top left"
      className="fixed z-[10050]"
      style={{
        top: fixedPosition.top,
        left: fixedPosition.left,
      }}
      onMouseEnter={() => {
        clearMenuHoverAwayCloseTimer();
        onPointerEnter?.();
      }}
      onMouseLeave={() => {
        setShowPresets(false);
        scheduleMenuHoverAwayClose();
      }}
    >
      <div
        className={`task-list-context-menu relative w-44 overflow-visible ${getSidebarContextMenuShellClassName()}`}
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
          onClick={onEditTitle}
        >
          <span className={sidebarContextMenuItemWithIconClassName}>
            <span className={sidebarContextMenuItemIconSlotClassName}>
              <RiEditLine
                className="tcm-icon size-[18px] mb-[2px]"
                aria-hidden="true"
                style={taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon450)}
              />
            </span>
            Edit title
          </span>
        </button>
        <button
          type="button"
          role="menuitem"
          className={`${SIDEBAR_CONTEXT_MENU_DELETE_ITEM_CLASS} cursor-pointer`}
          style={taskContextMenuTextColor("deleteText")}
          onClick={onDelete}
        >
          <span className={sidebarContextMenuItemWithIconClassName}>
            <span className="flex size-[25px] shrink-0 items-center justify-center [&>svg]:block [&>svg]:size-[21px]">
              <RiDeleteBinLine
                className="tcm-icon mb-[2px] ml-[3px] !size-[18px]"
                style={{
                  ...taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.deleteIcon),
                  transform: "scaleX(0.87)",
                }}
                aria-hidden="true"
              />
            </span>
            Delete
          </span>
        </button>
        <div
          role="menuitem"
          className={`${SIDEBAR_CONTEXT_MENU_ITEM_CLASS} relative flex cursor-default items-center justify-between`}
          onMouseEnter={() => setShowPresets(true)}
        >
          <span className={sidebarContextMenuItemWithIconClassName}>
            <span className={sidebarContextMenuItemIconSlotClassName}>
              <RiPaletteLine
                className="tcm-icon size-[18px] mb-[2px]"
                aria-hidden="true"
                style={taskContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon450)}
              />
            </span>
            Color
          </span>
          <button
            type="button"
            aria-label={`Pick custom color for ${label.label}`}
            className="mr-2 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 p-0.5 dark:border-zinc-600"
            onClick={(event) => {
              event.stopPropagation();
              colorInputRef.current?.click();
            }}
          >
            <span
              aria-hidden="true"
              className="size-full rounded-full"
              style={{ backgroundColor: labelColor.dot }}
            />
          </button>
          <input
            ref={colorInputRef}
            type="color"
            aria-label={`Pick color for ${label.label}`}
            value={normalizeLabelColorHex(labelColor.dot)}
            onChange={(event) => {
              event.stopPropagation();
              onColorChange(event.target.value);
            }}
            className="sr-only"
          />
        </div>
        </div>
      </div>

      {showPresets ? (
        <div
          className={`absolute left-[42%] z-10 flex -translate-x-1/4 items-center gap-1 rounded-md p-1.5 ${FROSTED_POPOVER_SURFACE_CLASS}`}
          style={{ top: MENU_BODY_HEIGHT - 8 }}
          onMouseEnter={() => setShowPresets(true)}
        >
          {LABEL_PRESET_COLORS.map((preset) => (
            <button
              key={preset.dot}
              type="button"
              aria-label={`Set label color ${preset.dot}`}
              className="size-5 rounded-full border border-zinc-200 transition-transform hover:scale-110 dark:border-zinc-600"
              style={{ backgroundColor: preset.dot }}
              onClick={(event) => {
                event.stopPropagation();
                onColorChange(preset.dot);
              }}
            />
          ))}
        </div>
      ) : null}
    </ContextWindowMenuTransition>,
    document.body,
  );
}
