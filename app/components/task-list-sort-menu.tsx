"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BiChevronLeft } from "react-icons/bi";
import { LuCheck, LuChevronRight, LuLayoutList } from "react-icons/lu";
const GROUP_SUBMENU_MIN_WIDTH = 152;
const GROUP_SUBMENU_GAP_PX = 4;
const GROUP_SUBMENU_EDGE_PADDING = 8;

export type SortField = "date" | "title" | "manual";
export type SortDirection = "asc" | "desc";
export type GroupField =
  | "none"
  | "kindNotes"
  | "kindTasks"
  | "list"
  | "groupDate"
  | "priority";

export type SortOption = {
  group: GroupField;
  field: SortField;
  direction: SortDirection;
};

export type SortMenuView = "main" | "group";

export const DEFAULT_SORT_OPTION: SortOption = {
  group: "none",
  field: "date",
  direction: "asc",
};

export const MANUAL_SORT_OPTION: SortOption = {
  group: "none",
  field: "manual",
  direction: "asc",
};

const GROUP_BY_OPTIONS: { value: GroupField; label: string }[] = [
  { value: "none", label: "None" },
  { value: "kindNotes", label: "Type: Notes first" },
  { value: "kindTasks", label: "Type: Tasks first" },
  { value: "list", label: "List" },
  { value: "groupDate", label: "Due date" },
  { value: "priority", label: "Priority" },
];

const SORT_BY_OPTIONS: { value: SortField; label: string }[] = [
  { value: "manual", label: "Custom" },
  { value: "date", label: "Date" },
  { value: "title", label: "Title" },
];

const ORDER_LABELS: Record<SortField, Record<SortDirection, string>> = {
  date: { asc: "Oldest First", desc: "Newest First" },
  title: { asc: "A to Z", desc: "Z to A" },
  manual: { asc: "Manual", desc: "Manual" },
};

export function isManualSortOption(option: SortOption | null | undefined) {
  return option?.field === "manual";
}

export function sortOptionsEqual(a: SortOption | null, b: SortOption | null) {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return (
    a.group === b.group && a.field === b.field && a.direction === b.direction
  );
}

export function describeSortOption(option: SortOption) {
  if (isManualSortOption(option)) {
    return "custom manual order";
  }

  const group = GROUP_BY_OPTIONS.find((item) => item.value === option.group);
  const sort = SORT_BY_OPTIONS.find((item) => item.value === option.field);
  return `${group?.value === "none" ? "No grouping" : `grouped by ${group?.label}`}, sorted by ${sort?.label} (${ORDER_LABELS[option.field][option.direction]})`;
}

type TaskListSortMenuProps = {
  activeSort: SortOption | null;
  sortMenuView: SortMenuView;
  onSortMenuViewChange: (view: SortMenuView) => void;
  onApplySort: (option: SortOption) => void;
  /** When the portaled group flyout is left and focus does not return to this menu. */
  onInteractionEnd?: () => void;
  className?: string;
};

export function TaskListSortMenu({
  activeSort,
  sortMenuView,
  onSortMenuViewChange,
  onApplySort,
  onInteractionEnd,
  className = "",
}: TaskListSortMenuProps) {
  const menuRootRef = useRef<HTMLDivElement>(null);
  const groupItemRef = useRef<HTMLButtonElement>(null);
  const groupSubmenuMeasureRef = useRef<HTMLDivElement>(null);
  const [groupSubmenuSide, setGroupSubmenuSide] = useState<"left" | "right">(
    "right",
  );
  const [groupFlyoutStyle, setGroupFlyoutStyle] = useState<{
    top: number;
    left: number;
  } | null>(null);

  const current = activeSort ?? DEFAULT_SORT_OPTION;
  const isManual = isManualSortOption(current);
  const rowClass =
    "flex h-[34px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-[13px] ptxt-700 transition-colors hover:bg-zinc-100 hover:ptxt-900 dark:ptxt-200 dark:hover:bg-zinc-800/80";
  const activeRowClass =
    "bg-[#e6f4ff] font-medium ptxt-900 dark:bg-sky-950/55 dark:ptxt-100";
  const sectionLabelClass =
    "px-3 pb-0.5 pt-1.5 text-[10px] font-medium uppercase tracking-wide ptxt-400 dark:ptxt-500";
  const isGroupSubmenuOpen = sortMenuView === "group";

  useLayoutEffect(() => {
    if (!isGroupSubmenuOpen) {
      setGroupFlyoutStyle(null);
      return;
    }

    function updateGroupFlyoutPlacement() {
      const groupItem = groupItemRef.current;
      const menuRoot = menuRootRef.current;
      if (!groupItem || !menuRoot) return;

      const itemRect = groupItem.getBoundingClientRect();
      const flyoutWidth =
        groupSubmenuMeasureRef.current?.getBoundingClientRect().width ??
        GROUP_SUBMENU_MIN_WIDTH;
      const gap = GROUP_SUBMENU_GAP_PX;
      const pad = GROUP_SUBMENU_EDGE_PADDING;

      const panel =
        menuRoot.closest("section.group\\/tasklist") ?? menuRoot.closest("section");
      const regionLeft = (panel?.getBoundingClientRect().left ?? 0) + pad;
      const regionRight =
        (panel?.getBoundingClientRect().right ?? window.innerWidth) - pad;

      const spaceRight = regionRight - itemRect.right - gap;
      const spaceLeft = itemRect.left - regionLeft - gap;

      let side: "left" | "right" = "right";
      if (spaceRight >= flyoutWidth) {
        side = "right";
      } else if (spaceLeft >= flyoutWidth) {
        side = "left";
      } else {
        side = spaceLeft >= spaceRight ? "left" : "right";
      }

      setGroupSubmenuSide(side);

      const centerY = itemRect.top + itemRect.height / 2;
      let left =
        side === "right"
          ? itemRect.right + gap
          : itemRect.left - gap - flyoutWidth;

      left = Math.max(
        pad,
        Math.min(left, window.innerWidth - flyoutWidth - pad),
      );

      setGroupFlyoutStyle({ top: centerY, left });
    }

    updateGroupFlyoutPlacement();

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateGroupFlyoutPlacement)
        : null;

    if (menuRootRef.current) resizeObserver?.observe(menuRootRef.current);
    if (groupSubmenuMeasureRef.current) {
      resizeObserver?.observe(groupSubmenuMeasureRef.current);
    }

    window.addEventListener("resize", updateGroupFlyoutPlacement);
    window.addEventListener("scroll", updateGroupFlyoutPlacement, true);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateGroupFlyoutPlacement);
      window.removeEventListener("scroll", updateGroupFlyoutPlacement, true);
    };
  }, [isGroupSubmenuOpen, sortMenuView]);

  const sortItems = SORT_BY_OPTIONS.map((item) => ({
    key: item.value,
    label: item.label,
    isActive: current.field === item.value,
    next:
      item.value === "manual"
        ? { ...MANUAL_SORT_OPTION }
        : {
            ...current,
            field: item.value as Exclude<SortField, "manual">,
          },
  }));

  const orderItems = isManual
    ? [
        {
          key: "manual",
          label: "Manual",
          isActive: true,
          next: { ...MANUAL_SORT_OPTION },
        },
      ]
    : (["asc", "desc"] as const).map((direction) => ({
        key: direction,
        label: ORDER_LABELS[current.field][direction],
        isActive: current.direction === direction,
        next: { ...current, direction },
      }));

  const renderOptionRow = (
    item: {
      key: string;
      label: string;
      isActive: boolean;
      next: SortOption;
    },
    inGroupSubmenu = false,
  ) => (
    <button
      key={item.key}
      type="button"
      role="menuitemradio"
      aria-checked={item.isActive}
      onMouseEnter={() => {
        if (!inGroupSubmenu) onSortMenuViewChange("main");
      }}
      onClick={() => onApplySort(item.next)}
      className={`${rowClass} ${item.isActive ? activeRowClass : ""}`}
    >
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      <span className="flex size-[14px] shrink-0 items-center justify-center">
        {item.isActive ? (
          <LuCheck
            className="size-[14px] text-[#00d500]"
            aria-hidden="true"
          />
        ) : null}
      </span>
    </button>
  );

  const groupValue =
    GROUP_BY_OPTIONS.find((item) => item.value === current.group)?.label ??
    "None";

  const groupFlyoutMenu = (
    <div
      ref={groupSubmenuMeasureRef}
      role="menu"
      aria-label="Group by"
      className="task-list-sort-menu p-1.5"
    >
      {GROUP_BY_OPTIONS.map((item) =>
        renderOptionRow(
          {
            key: item.value,
            label: item.label,
            isActive: current.group === item.value,
            next: { ...current, group: item.value },
          },
          true,
        ),
      )}
    </div>
  );

  return (
    <div ref={menuRootRef} className={`relative ${className}`}>
      <div role="menu" className="task-list-sort-menu p-1.5">
        <button
          ref={groupItemRef}
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={isGroupSubmenuOpen}
          aria-label={`Group by: ${groupValue}`}
          onClick={() =>
            onSortMenuViewChange(isGroupSubmenuOpen ? "main" : "group")
          }
          onMouseEnter={() => onSortMenuViewChange("group")}
          className={`${rowClass} h-[38px] ${
            isGroupSubmenuOpen
              ? "bg-[#e6f4ff] ptxt-900 dark:bg-sky-950/55"
              : ""
          }`}
        >
          <span
            className="flex size-[18px] shrink-0 items-center justify-center ptxt-600 dark:ptxt-300"
            aria-hidden="true"
          >
            <LuLayoutList className="size-[17px]" />
          </span>
          <span className="min-w-0 flex-1 truncate">Group by</span>
          <span className="shrink-0 text-[12px] font-normal ptxt-500 dark:ptxt-400">
            {groupValue}
          </span>
          {groupSubmenuSide === "left" ? (
            <BiChevronLeft
              className="size-[14px] shrink-0 ptxt-400 dark:ptxt-500"
              aria-hidden="true"
            />
          ) : (
            <LuChevronRight
              className="size-[14px] shrink-0 ptxt-400 dark:ptxt-500"
              aria-hidden="true"
            />
          )}
        </button>
        <div
          role="separator"
          className="mx-2 my-1 border-t border-zinc-200 dark:border-zinc-700"
        />
        <div
          className={sectionLabelClass}
          onMouseEnter={() => onSortMenuViewChange("main")}
        >
          Sort by
        </div>
        {sortItems.map((item) => renderOptionRow(item))}
        <div
          role="separator"
          className="mx-2 my-1 border-t border-zinc-200 dark:border-zinc-700"
        />
        <div
          className={sectionLabelClass}
          onMouseEnter={() => onSortMenuViewChange("main")}
        >
          Order
        </div>
        {orderItems.map((item) => renderOptionRow(item))}
      </div>

      {isGroupSubmenuOpen && groupFlyoutStyle && typeof document !== "undefined"
        ? createPortal(
            <div
              data-task-list-sort-group-flyout=""
              className="fixed z-[10050] min-w-[152px]"
              style={{
                top: groupFlyoutStyle.top,
                left: groupFlyoutStyle.left,
                transform: "translateY(-50%)",
              }}
              onMouseEnter={() => onSortMenuViewChange("group")}
              onMouseLeave={(event) => {
                const next = event.relatedTarget;
                if (
                  next instanceof Node &&
                  menuRootRef.current?.contains(next)
                ) {
                  return;
                }
                onInteractionEnd?.();
              }}
            >
              {groupFlyoutMenu}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}