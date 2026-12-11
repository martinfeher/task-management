"use client";

import { useLayoutEffect, useRef } from "react";
import { AiOutlineLineHeight } from "react-icons/ai";
import {
  DETAIL_LINE_HEIGHT_OPTIONS,
  type DetailLineHeightOption,
} from "./detail-line-height";
import {
  FORMAT_TOOLBAR_FONT_SIZE_SELECTED_COLOR,
  FORMAT_TOOLBAR_ICON_COLOR,
  FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR,
} from "./detail-format-toolbar-menus";
import { FROSTED_POPOVER_SURFACE_CLASS } from "@/lib/frosted-popover-surface";
import { TASK_DETAIL_HEADER_FORMAT_MENU_SURFACE_CLASS } from "@/lib/task-detail-header-format-menu-surface";
import { TASK_DETAILS_HEADER_ICON_HOVER_CLASS } from "@/lib/task-details-header-icon-hover";
import { TaskRowMenuTransition } from "./task-row-menu-transition";

const DETAIL_LINE_HEIGHT_LIST_CLASS = `format-toolbar-dropdown-menu min-w-[188px] overflow-y-auto overscroll-contain rounded-lg py-1 ${FROSTED_POPOVER_SURFACE_CLASS}`;

type DetailLineHeightControlProps = {
  value: DetailLineHeightOption;
  onSelect: (lineHeight: DetailLineHeightOption) => void;
  className?: string;
  open?: boolean;
};

function lineHeightsMatch(
  left: DetailLineHeightOption,
  right: DetailLineHeightOption,
) {
  return Math.abs(left - right) < 0.001;
}

function getLineHeightScrollTarget(
  value: DetailLineHeightOption,
): DetailLineHeightOption {
  const exactMatch = DETAIL_LINE_HEIGHT_OPTIONS.find((option) =>
    lineHeightsMatch(option, value),
  );
  if (exactMatch !== undefined) {
    return exactMatch;
  }

  return DETAIL_LINE_HEIGHT_OPTIONS.reduce((closest, option) =>
    Math.abs(option - value) < Math.abs(closest - value) ? option : closest,
  );
}

function scrollLineHeightOptionToCenter(
  container: HTMLElement,
  option: DetailLineHeightOption,
) {
  const optionButton = container.querySelector<HTMLElement>(
    `[data-line-height-option="${option}"]`,
  );
  if (!optionButton) return;

  const scrollTop =
    optionButton.offsetTop -
    container.clientHeight / 2 +
    optionButton.offsetHeight / 2;

  container.scrollTop = Math.max(
    0,
    Math.min(scrollTop, container.scrollHeight - container.clientHeight),
  );
}

export function DetailLineHeightControl({
  value,
  onSelect,
  className = "",
  open = true,
}: DetailLineHeightControlProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;

    const container = listRef.current;
    if (!container) return;

    scrollLineHeightOptionToCenter(
      container,
      getLineHeightScrollTarget(value),
    );
  }, [open, value]);

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label="Line height"
      className={`${DETAIL_LINE_HEIGHT_LIST_CLASS} max-h-[180px] py-1 ${className}`}
    >
      {DETAIL_LINE_HEIGHT_OPTIONS.map((option) => {
        const selected = lineHeightsMatch(option, value);

        return (
          <button
            key={option}
            type="button"
            role="option"
            aria-selected={selected}
            data-line-height-option={option}
            className={`menu-item-hover-focus flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
              selected
                ? `font-medium ${FORMAT_TOOLBAR_FONT_SIZE_SELECTED_COLOR}`
                : FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR
            }`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(option)}
          >
            <span>{option.toFixed(1)}</span>
          </button>
        );
      })}
    </div>
  );
}

const FORMAT_TOOLBAR_HEADER_LINE_HEIGHT_TRIGGER_ACTIVE_CLASS =
  "task-details-header-format-active";

const FORMAT_TOOLBAR_HEADER_LINE_HEIGHT_GROUP_HOVER_CLASS =
  "group-hover/control:bg-[var(--panel-text-task-detail-header-icon-hover-background)] dark:group-hover/control:bg-zinc-800";

const FORMAT_TOOLBAR_LINE_HEIGHT_HOVER_CLOSE_MS = 120;

const formatToolbarLineHeightMenuPanelClassName = `format-toolbar-dropdown-menu overflow-visible rounded-[11px] py-1 ${TASK_DETAIL_HEADER_FORMAT_MENU_SURFACE_CLASS} ${FROSTED_POPOVER_SURFACE_CLASS}`;

type DetailLineHeightToolbarControlProps = {
  value: DetailLineHeightOption;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSelect: (lineHeight: DetailLineHeightOption) => void;
};

export function DetailLineHeightToolbarControl({
  value,
  disabled = false,
  open = false,
  onOpenChange,
  onSelect,
}: DetailLineHeightToolbarControlProps) {
  const closeTimerRef = useRef<number | null>(null);

  const buttonClassName = `flex h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-[8px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FORMAT_TOOLBAR_ICON_COLOR} ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS} ${FORMAT_TOOLBAR_HEADER_LINE_HEIGHT_GROUP_HOVER_CLASS} ${
    open ? FORMAT_TOOLBAR_HEADER_LINE_HEIGHT_TRIGGER_ACTIVE_CLASS : ""
  }`;

  function clearCloseTimer() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleMouseEnter() {
    if (disabled) return;
    clearCloseTimer();
    onOpenChange?.(true);
  }

  function handleMouseLeave() {
    if (disabled) return;
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onOpenChange?.(false);
    }, FORMAT_TOOLBAR_LINE_HEIGHT_HOVER_CLOSE_MS);
  }

  return (
    <div
      className="group/control relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Line height: ${value}`}
        className={buttonClassName}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (!open) {
            onOpenChange?.(true);
          }
        }}
      >
        <AiOutlineLineHeight className="size-[18px] shrink-0" aria-hidden="true" />
      </button>

      {open ? (
        <div className="absolute top-full left-1/2 z-50 -translate-x-1/2 pt-1">
          <TaskRowMenuTransition solid active>
            <div className={`${formatToolbarLineHeightMenuPanelClassName} min-w-[188px]`}>
              <DetailLineHeightControl
                open={open}
                value={value}
                onSelect={(nextLineHeight) => {
                  onSelect(nextLineHeight);
                  onOpenChange?.(false);
                }}
                className="max-h-[min(70vh,280px)] border-0 shadow-none"
              />
            </div>
          </TaskRowMenuTransition>
        </div>
      ) : null}
    </div>
  );
}
