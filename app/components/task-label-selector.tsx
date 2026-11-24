"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BiCheck, BiSearch } from "react-icons/bi";
import { IoPricetagsOutline } from "react-icons/io5";
import { LuPlus, LuX } from "react-icons/lu";
import {
  getLabelColor,
  getLabelPillClassName,
  getLabelPillStyle,
  LABEL_PRESET_COLORS,
  normalizeLabelColorHex,
} from "@/lib/label-colors";
import { FROSTED_POPOVER_SURFACE_CLASS } from "@/lib/frosted-popover-surface";
import { TASK_LIST_METADATA_POPOVER_SHADOW_CLASS } from "@/lib/task-list-metadata-popover-shadow";
import { TASK_MODAL_CONTEXT_SURFACE_CLASS } from "@/lib/task-modal-context-surface";
import { taskContextMenuTextColor } from "@/lib/task-context-menu-colors";

export type Label = {
  id: string;
  label: string;
  color?: string | null;
};

type TaskLabelSelectorProps = {
  labels: Label[];
  assignedLabelIds: string[];
  query: string;
  isSubmitting?: boolean;
  autoFocus?: boolean;
  onQueryChange: (value: string) => void;
  onToggleLabel: (labelId: string) => void;
  onCreateLabel: (label: string, color: string) => void;
  onCancel: () => void;
  tone?: "default" | "contextMenu";
  /** Scrollable label list max height in px (default 275). */
  listMaxHeightPx?: number;
  surface?: "solid" | "frosted" | "modalContext";
  className?: string;
};

export const TASK_LABEL_SELECTOR_WIDTH_PX = 213;
export const TASK_LABEL_SELECTOR_LIST_MIN_HEIGHT_PX = 50;
export const TASK_LABEL_SELECTOR_LIST_DEFAULT_MAX_HEIGHT_PX = 275;

const LABEL_SELECTOR_SURFACE_CLASS = {
  solid: `bg-white dark:bg-zinc-900 ${TASK_LIST_METADATA_POPOVER_SHADOW_CLASS}`,
  frosted: FROSTED_POPOVER_SURFACE_CLASS,
  modalContext: TASK_MODAL_CONTEXT_SURFACE_CLASS,
} as const;

function hasExactLabelMatch(labels: Label[], query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return false;

  return labels.some((item) => item.label.toLowerCase() === normalized);
}

type NavigableLabelItem =
  | { type: "create" }
  | { type: "label"; label: Label };

type LabelCreateColorPickerProps = {
  color: string;
  labelName: string;
  disabled?: boolean;
  onChange: (color: string) => void;
};

function LabelCreateColorPicker({
  color,
  labelName,
  disabled = false,
  onChange,
}: LabelCreateColorPickerProps) {
  const [showPresets, setShowPresets] = useState(false);

  return (
    <div
      className="relative shrink-0"
      onMouseEnter={() => setShowPresets(true)}
      onMouseLeave={() => setShowPresets(false)}
    >
      <label className="relative flex size-5 cursor-pointer items-center justify-center rounded-full border border-zinc-200 p-0.5 dark:border-zinc-600">
        <span
          aria-hidden="true"
          className="size-full rounded-full"
          style={{ backgroundColor: color }}
        />
        <input
          type="color"
          aria-label={`Pick color for ${labelName}`}
          value={normalizeLabelColorHex(color)}
          disabled={disabled}
          onChange={(event) => {
            event.stopPropagation();
            onChange(event.target.value);
          }}
          onClick={(event) => event.stopPropagation()}
          className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
      </label>

      {showPresets ? (
        <div
          className={`absolute left-0 top-full z-10 mt-1 flex items-center gap-1 rounded-md p-1.5 ${FROSTED_POPOVER_SURFACE_CLASS}`}
        >
          {LABEL_PRESET_COLORS.map((preset) => (
            <button
              key={preset.dot}
              type="button"
              aria-label={`Set label color ${preset.dot}`}
              disabled={disabled}
              className="size-5 rounded-full border border-zinc-200 transition-transform hover:scale-110 disabled:opacity-50 dark:border-zinc-600"
              style={{ backgroundColor: preset.dot }}
              onClick={(event) => {
                event.stopPropagation();
                onChange(preset.dot);
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function TaskLabelSelector({
  labels,
  assignedLabelIds,
  query,
  isSubmitting = false,
  autoFocus = true,
  onQueryChange,
  onToggleLabel,
  onCreateLabel,
  onCancel,
  tone = "default",
  listMaxHeightPx = TASK_LABEL_SELECTOR_LIST_DEFAULT_MAX_HEIGHT_PX,
  surface = "frosted",
  className,
}: TaskLabelSelectorProps) {
  const isContextMenuTone = tone === "contextMenu";
  const isFrostedSurface = surface === "frosted";
  const isModalContextSurface = surface === "modalContext";
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const trimmedQuery = query.trim();
  const [createLabelColor, setCreateLabelColor] = useState(
    LABEL_PRESET_COLORS[0].dot,
  );
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (!autoFocus) return;

    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [autoFocus]);

  const assignedLabels = useMemo(
    () => labels.filter((item) => assignedLabelIds.includes(item.id)),
    [assignedLabelIds, labels],
  );

  const filteredLabels = useMemo(() => {
    const normalized = trimmedQuery.toLowerCase();
    if (!normalized) return labels;

    return labels.filter((item) =>
      item.label.toLowerCase().includes(normalized),
    );
  }, [labels, trimmedQuery]);

  const showCreateLabel =
    trimmedQuery.length > 0 && !hasExactLabelMatch(labels, trimmedQuery);
  const navigableItems = useMemo<NavigableLabelItem[]>(() => {
    const items: NavigableLabelItem[] = [];
    if (showCreateLabel) {
      items.push({ type: "create" });
    }
    filteredLabels.forEach((label) => {
      items.push({ type: "label", label });
    });
    return items;
  }, [filteredLabels, showCreateLabel]);
  const wasCreatingLabelRef = useRef(false);

  useEffect(() => {
    if (activeIndex < 0) return;
    const highlightedIndex =
      navigableItems.length === 0
        ? -1
        : Math.min(activeIndex, navigableItems.length - 1);
    if (highlightedIndex < 0) return;
    itemRefs.current[highlightedIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, navigableItems.length]);

  const highlightedIndex =
    activeIndex < 0 || navigableItems.length === 0
      ? -1
      : Math.min(activeIndex, navigableItems.length - 1);

  useEffect(() => {
    if (!showCreateLabel) {
      setCreateLabelColor(LABEL_PRESET_COLORS[0].dot);
      wasCreatingLabelRef.current = false;
      return;
    }

    if (!wasCreatingLabelRef.current) {
      setCreateLabelColor(
        getLabelColor({ id: trimmedQuery, label: trimmedQuery }).dot,
      );
    }

    wasCreatingLabelRef.current = true;
  }, [showCreateLabel, trimmedQuery]);

  function handleCreateLabel() {
    onCreateLabel(trimmedQuery, createLabelColor);
  }

  function activateNavigableItem(index: number) {
    const item = navigableItems[index];
    if (!item) return;

    if (item.type === "create") {
      handleCreateLabel();
      return;
    }

    onToggleLabel(item.label.id);
  }

  function moveActiveIndex(delta: number) {
    if (navigableItems.length === 0) return;

    setActiveIndex((current) => {
      if (current === -1 && delta > 0) return 0;
      if (current === -1 && delta < 0) return -1;
      return Math.max(-1, Math.min(current + delta, navigableItems.length - 1));
    });
  }

  function getNavigableItemClassName(isActive: boolean, extra = "") {
    return `${extra} ${
      isActive
        ? "bg-zinc-100 dark:bg-zinc-800"
        : "hover:bg-zinc-50 dark:hover:bg-zinc-800/70"
    }`;
  }

  return (
    <div
      role="dialog"
      aria-label="Add label"
      data-task-label-menu
      className={`shrink-0 overflow-visible rounded-3xl ${
        isModalContextSurface
          ? ""
          : "border border-[#eaeaea] dark:border-zinc-700"
      } ${LABEL_SELECTOR_SURFACE_CLASS[surface]} ${className ?? ""}`}
      style={{ width: TASK_LABEL_SELECTOR_WIDTH_PX }}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="overflow-hidden rounded-[inherit]">
      <div
        className={`border-b px-3 py-2.5 ${
          isContextMenuTone
            ? "border-[#f2f2f8] dark:border-zinc-700"
            : "border-zinc-200 dark:border-zinc-700"
        }`}
      >
        {assignedLabels.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {assignedLabels.map((item) => {
              const palette = getLabelColor(item);

              return (
              <span
                key={item.id}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${getLabelPillClassName(palette)}`}
                style={getLabelPillStyle(palette)}
              >
                {item.label}
                <button
                  type="button"
                  aria-label={`Remove ${item.label}`}
                  disabled={isSubmitting}
                  onPointerDown={(event) => {
                    if (event.button !== 0 || isSubmitting) return;
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onClick={(event) => {
                    if (isSubmitting) return;
                    event.preventDefault();
                    event.stopPropagation();
                    onToggleLabel(item.id);
                  }}
                  className="rounded-full p-0.5 transition-colors hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-50 -mr-[5px] cursor-pointer"
                >
                  <LuX className="size-3" aria-hidden="true" />
                </button>
              </span>
              );
            })}
          </div>
        ) : null}

        <div className="flex items-center gap-2">
          {showCreateLabel ? (
            <LabelCreateColorPicker
              color={createLabelColor}
              labelName={trimmedQuery}
              disabled={isSubmitting}
              onChange={setCreateLabelColor}
            />
          ) : (
            <BiSearch
              className={`size-4 shrink-0 ${
                isContextMenuTone ? "" : "text-[#6f6f6f]"
              }`}
              style={
                isContextMenuTone
                  ? taskContextMenuTextColor("searchIcon")
                  : undefined
              }
              aria-hidden="true"
            />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setActiveIndex(-1);
              onQueryChange(event.target.value);
            }}
            placeholder="Type in a label"
            aria-label="Type in a label"
            className={`min-w-0 flex-1 bg-transparent text-sm outline-none dark:text-zinc-50 ${
              isContextMenuTone
                ? "placeholder:text-[#acacb4]"
                : "text-zinc-900 placeholder:text-zinc-400"
            }`}
            style={
              isContextMenuTone
                ? taskContextMenuTextColor("textPrimary")
                : undefined
            }
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                if (navigableItems.length > 0) {
                  event.preventDefault();
                  moveActiveIndex(1);
                }
                return;
              }

              if (event.key === "ArrowUp") {
                if (navigableItems.length > 0) {
                  event.preventDefault();
                  moveActiveIndex(-1);
                }
                return;
              }

              if (event.key === "Enter" && !isSubmitting) {
                event.preventDefault();
                if (highlightedIndex >= 0) {
                  activateNavigableItem(highlightedIndex);
                  return;
                }
                if (showCreateLabel) {
                  handleCreateLabel();
                }
              }

              if (event.key === "Escape") {
                event.preventDefault();
                onCancel();
              }
            }}
          />
        </div>
      </div>

      <div
        className="overflow-y-auto py-1 pr-1 [scrollbar-gutter:stable]"
        style={{
          minHeight: TASK_LABEL_SELECTOR_LIST_MIN_HEIGHT_PX,
          maxHeight: listMaxHeightPx,
        }}
        role="listbox"
        aria-label="Labels"
        aria-activedescendant={
          highlightedIndex >= 0 ? `label-option-${highlightedIndex}` : undefined
        }
      >
        {navigableItems.length === 0 && !showCreateLabel ? (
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
            {trimmedQuery ? "No matching labels" : "No labels yet"}
          </p>
        ) : (
          navigableItems.map((item, index) => {
            const isActive = highlightedIndex === index;

            if (item.type === "create") {
              return (
                <button
                  key="create-label"
                  id={`label-option-${index}`}
                  ref={(element) => {
                    itemRefs.current[index] = element;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  disabled={isSubmitting}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={handleCreateLabel}
                  className={getNavigableItemClassName(
                    isActive,
                    `flex min-h-[38px] w-full items-center gap-2.5 px-4 py-2 text-left text-sm transition-colors disabled:opacity-50 dark:text-zinc-100 ${
                      isContextMenuTone ? "" : "text-zinc-800"
                    }`,
                  )}
                  style={
                    isContextMenuTone
                      ? taskContextMenuTextColor("textSecondary")
                      : undefined
                  }
                >
                  <span
                    className={`relative flex size-4 shrink-0 items-center justify-center dark:text-zinc-400 ${
                      isContextMenuTone ? "" : "text-zinc-500"
                    }`}
                    style={
                      isContextMenuTone
                        ? taskContextMenuTextColor("icon500")
                        : undefined
                    }
                  >
                    <IoPricetagsOutline className="size-4" />
                    <LuPlus className="absolute -right-1 -top-1 size-2.5 rounded-full bg-white dark:bg-zinc-900" />
                  </span>
                  <span className="truncate">
                    Create label &quot;{trimmedQuery}&quot;
                  </span>
                </button>
              );
            }

            const isAssigned = assignedLabelIds.includes(item.label.id);
            const palette = getLabelColor(item.label);

            return (
              <button
                key={item.label.id}
                id={`label-option-${index}`}
                ref={(element) => {
                  itemRefs.current[index] = element;
                }}
                type="button"
                role="option"
                aria-selected={isActive || isAssigned}
                disabled={isSubmitting}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => onToggleLabel(item.label.id)}
                className={getNavigableItemClassName(
                  isActive,
                  `flex h-[38px] w-full items-center gap-2.5 px-4 text-left text-sm transition-colors cursor-pointer disabled:opacity-50 ${
                    isAssigned
                      ? isActive
                        ? ""
                        : "hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                      : isContextMenuTone
                        ? "dark:text-zinc-100"
                        : "text-zinc-800 dark:text-zinc-100"
                  }`,
                )}
                style={
                  isAssigned
                    ? { color: palette.text }
                    : isContextMenuTone && !isAssigned
                      ? taskContextMenuTextColor("textSecondary")
                      : undefined
                }
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: palette.dot }}
                />
                <span className="min-w-0 flex-1 truncate">{item.label.label}</span>
                {isAssigned ? (
                  <BiCheck
                    className="size-4 shrink-0"
                    style={{ color: palette.text }}
                    aria-hidden="true"
                  />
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
