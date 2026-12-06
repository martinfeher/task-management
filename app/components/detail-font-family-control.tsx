"use client";

import { useRef } from "react";
import { LuChevronDown } from "react-icons/lu";
import {
  getDetailFontFamilyLabel,
  getDetailFontFamilyValue,
  getFormatToolbarFontFamilyOptions,
  type DetailFontFamilyId,
} from "./detail-fonts";
import {
  FORMAT_TOOLBAR_FONT_FAMILY_ITEM_CLASS,
  FORMAT_TOOLBAR_FONT_FAMILY_MENU_CLASS,
} from "./detail-format-toolbar-menus";
import { TASK_DETAIL_HEADER_FORMAT_MENU_SURFACE_CLASS } from "@/lib/task-detail-header-format-menu-surface";
import { FROSTED_POPOVER_SURFACE_CLASS } from "@/lib/frosted-popover-surface";
import { TASK_DETAILS_HEADER_ICON_HOVER_CLASS } from "@/lib/task-details-header-icon-hover";
import { TaskRowMenuTransition } from "./task-row-menu-transition";

type DetailFontFamilyControlProps = {
  value: DetailFontFamilyId;
  disabled?: boolean;
  formatToolbar?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSelect: (familyId: DetailFontFamilyId) => void;
  onPreviewFamily?: (familyId: DetailFontFamilyId) => void;
  onPreviewFamilyClear?: () => void;
};

const menuPanelClassName = `overflow-visible rounded-lg py-1 ${FROSTED_POPOVER_SURFACE_CLASS}`;

const formatToolbarMenuPanelClassName = `format-toolbar-dropdown-menu ${FORMAT_TOOLBAR_FONT_FAMILY_MENU_CLASS} ${TASK_DETAIL_HEADER_FORMAT_MENU_SURFACE_CLASS}`;

const FORMAT_TOOLBAR_HEADER_TRIGGER_ACTIVE_CLASS =
  "task-details-header-format-active";

const FORMAT_TOOLBAR_HEADER_TRIGGER_GROUP_HOVER_CLASS =
  "group-hover/control:bg-[var(--panel-text-task-detail-header-icon-hover-background)] dark:group-hover/control:bg-zinc-800";

const menuItemClassName =
  "flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-zinc-900 hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-800 cursor-pointer";

const FORMAT_TOOLBAR_FONT_FAMILY_HOVER_CLOSE_MS = 120;

export function DetailFontFamilyControl({
  value,
  disabled = false,
  formatToolbar = false,
  open = false,
  onOpenChange,
  onSelect,
  onPreviewFamily,
  onPreviewFamilyClear,
}: DetailFontFamilyControlProps) {
  const closeTimerRef = useRef<number | null>(null);
  const fontOptions = getFormatToolbarFontFamilyOptions();
  const label = getDetailFontFamilyLabel(value);
  const selectedFontFamily = getDetailFontFamilyValue(value);

  const buttonClassName = formatToolbar
    ? `flex h-[34px] min-w-[80px] cursor-pointer items-center justify-center rounded-[8px] text-[13px] text-zinc-550 px-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-200 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS} ${FORMAT_TOOLBAR_HEADER_TRIGGER_GROUP_HOVER_CLASS} ${
        open ? FORMAT_TOOLBAR_HEADER_TRIGGER_ACTIVE_CLASS : ""
      }`
    : "flex h-8 min-w-[125px] cursor-pointer items-center justify-between gap-1 rounded-md border border-zinc-200 bg-white px-2.5 text-sm text-zinc-800 transition-colors hover:bg-zinc-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800";

  function clearCloseTimer() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleMouseEnter() {
    if (disabled || !formatToolbar) return;

    clearCloseTimer();
    onOpenChange?.(true);
  }

  function handleMouseLeave() {
    if (disabled || !formatToolbar) return;

    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onOpenChange?.(false);
    }, FORMAT_TOOLBAR_FONT_FAMILY_HOVER_CLOSE_MS);
  }

  const rootMouseHandlers = formatToolbar
    ? { onMouseEnter: handleMouseEnter, onMouseLeave: handleMouseLeave }
    : {};

  return (
    <div
      className={formatToolbar ? "group/control relative" : "relative"}
      {...rootMouseHandlers}
    >
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Font family: ${label}`}
        className={buttonClassName}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (!open) {
            onOpenChange?.(true);
          }
        }}
      >
        <span
          className="truncate leading-none"
          style={
            selectedFontFamily ? { fontFamily: selectedFontFamily } : undefined
          }
        >
          {label}
        </span>
        {formatToolbar ? null : (
          <LuChevronDown className="size-3.5 shrink-0 text-zinc-500" />
        )}
      </button>

      {open ? (
        <div
          className={`absolute top-full z-50 pt-1 ${
            formatToolbar
              ? "left-1/2 -translate-x-1/2"
              : "left-0"
          }`}
        >
          {formatToolbar ? (
            <TaskRowMenuTransition solid active>
              <div
                role="listbox"
                aria-label="Font family"
                className={`${formatToolbarMenuPanelClassName} min-w-[168px] overflow-visible`}
                onMouseLeave={() => onPreviewFamilyClear?.()}
              >
                <div className="max-h-64 overflow-y-auto overflow-x-hidden rounded-[inherit]">
                  {fontOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="option"
                      aria-selected={value !== "mixed" && option.id === value}
                      className={`${FORMAT_TOOLBAR_FONT_FAMILY_ITEM_CLASS} ${
                        value !== "mixed" && option.id === value
                          ? "bg-zinc-100 dark:bg-zinc-800"
                          : ""
                      }`}
                      style={
                        option.value ? { fontFamily: option.value } : undefined
                      }
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => onPreviewFamily?.(option.id)}
                      onClick={() => onSelect(option.id)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </TaskRowMenuTransition>
          ) : (
            <div
              role="listbox"
              aria-label="Font family"
              className={`${menuPanelClassName} min-w-[168px] overflow-visible`}
              onMouseLeave={() => onPreviewFamilyClear?.()}
            >
              <div className="max-h-64 overflow-y-auto overflow-x-hidden rounded-[inherit]">
                {fontOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={value !== "mixed" && option.id === value}
                    className={`${menuItemClassName} ${
                      value !== "mixed" && option.id === value
                        ? "bg-zinc-100 dark:bg-zinc-800"
                        : ""
                    }`}
                    style={
                      option.value ? { fontFamily: option.value } : undefined
                    }
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => onPreviewFamily?.(option.id)}
                    onClick={() => onSelect(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
