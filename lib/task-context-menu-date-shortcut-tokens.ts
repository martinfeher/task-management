import type { CSSProperties } from "react";
import { TASK_CONTEXT_MENU_COLORS } from "@/lib/task-context-menu-colors";

export type TaskContextMenuDateShortcutId =
  | "today"
  | "tomorrow"
  | "weekend"
  | "custom";

/** Fallbacks when a shortcut omits its own slot / stroke. */
export const TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS = {
  slotSizePx: 22,
  iconSizePx: 22,
  strokeWidth: 1.75,
} as const;

/**
 * Icon colors (#RRGGBB). Edit these hex values directly to tune each shortcut.
 * Initialized from the task context menu palette; they are not linked at runtime.
 */
export const TASK_CONTEXT_MENU_DATE_SHORTCUT_COLOR_HEX = {
  today: TASK_CONTEXT_MENU_COLORS.dateIcon,
  tomorrow: TASK_CONTEXT_MENU_COLORS.sunsetIcon,
  weekend: TASK_CONTEXT_MENU_COLORS.dateIcon,
  custom: TASK_CONTEXT_MENU_COLORS.calendarPlusIcon,
} as const satisfies Record<TaskContextMenuDateShortcutId, string>;

/** Lucide glyph width/height in px per shortcut. */
export const TASK_CONTEXT_MENU_DATE_SHORTCUT_ICON_SIZE_PX = {
  today: 22,
  tomorrow: 22,
  weekend: 22,
  custom: 17,
} as const satisfies Record<TaskContextMenuDateShortcutId, number>;

/**
 * Circular hit-area size in px (can be larger than the glyph).
 * Omitted keys fall back to `TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS.slotSizePx`.
 */
export const TASK_CONTEXT_MENU_DATE_SHORTCUT_SLOT_SIZE_PX: Partial<
  Record<TaskContextMenuDateShortcutId, number>
> = {
  today: 22,
  tomorrow: 22,
  weekend: 22,
  custom: 22,
};

/** Lucide `strokeWidth` — set a single default or override per shortcut. */
export const TASK_CONTEXT_MENU_DATE_SHORTCUT_STROKE_WIDTH = {
  default: TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS.strokeWidth,
  today: TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS.strokeWidth,
  tomorrow: TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS.strokeWidth,
  weekend: TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS.strokeWidth,
  custom: TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS.strokeWidth,
} as const satisfies Record<"default" | TaskContextMenuDateShortcutId, number>;

/** Optional Tailwind nudges per icon. */
export const TASK_CONTEXT_MENU_DATE_SHORTCUT_ICON_CLASS_NAME = {
  tomorrow: "mt-px",
  custom: "mt-[1px]",
} as const satisfies Partial<Record<TaskContextMenuDateShortcutId, string>>;

export type TaskContextMenuDateShortcutResolved = {
  colorStyle: CSSProperties;
  iconSizePx: number;
  slotSizePx: number;
  strokeWidth: number;
  iconClassName: string;
};

function resolveSlotSizePx(shortcutId: TaskContextMenuDateShortcutId): number {
  return (
    TASK_CONTEXT_MENU_DATE_SHORTCUT_SLOT_SIZE_PX[shortcutId] ??
    TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS.slotSizePx
  );
}

function resolveStrokeWidth(shortcutId: TaskContextMenuDateShortcutId): number {
  return (
    TASK_CONTEXT_MENU_DATE_SHORTCUT_STROKE_WIDTH[shortcutId] ??
    TASK_CONTEXT_MENU_DATE_SHORTCUT_STROKE_WIDTH.default
  );
}

function resolveIconClassName(shortcutId: TaskContextMenuDateShortcutId): string {
  const classNames: Partial<Record<TaskContextMenuDateShortcutId, string>> =
    TASK_CONTEXT_MENU_DATE_SHORTCUT_ICON_CLASS_NAME;
  return classNames[shortcutId] ?? "";
}

function buildTaskContextMenuDateShortcutResolved(
  shortcutId: TaskContextMenuDateShortcutId,
): TaskContextMenuDateShortcutResolved {
  const colorHex = TASK_CONTEXT_MENU_DATE_SHORTCUT_COLOR_HEX[shortcutId];
  return {
    colorStyle: { color: colorHex },
    iconSizePx: TASK_CONTEXT_MENU_DATE_SHORTCUT_ICON_SIZE_PX[shortcutId],
    slotSizePx: resolveSlotSizePx(shortcutId),
    strokeWidth: resolveStrokeWidth(shortcutId),
    iconClassName: resolveIconClassName(shortcutId),
  };
}

/** Precomputed at module load — no per-render merges or palette lookups. */
export const TASK_CONTEXT_MENU_DATE_SHORTCUT_RESOLVED: Record<
  TaskContextMenuDateShortcutId,
  TaskContextMenuDateShortcutResolved
> = {
  today: buildTaskContextMenuDateShortcutResolved("today"),
  tomorrow: buildTaskContextMenuDateShortcutResolved("tomorrow"),
  weekend: buildTaskContextMenuDateShortcutResolved("weekend"),
  custom: buildTaskContextMenuDateShortcutResolved("custom"),
};

export function getTaskContextMenuDateShortcutColorHex(
  shortcutId: TaskContextMenuDateShortcutId,
): string {
  return TASK_CONTEXT_MENU_DATE_SHORTCUT_COLOR_HEX[shortcutId];
}

export function getTaskContextMenuDateShortcutIconSizePx(
  shortcutId: TaskContextMenuDateShortcutId,
): number {
  return TASK_CONTEXT_MENU_DATE_SHORTCUT_ICON_SIZE_PX[shortcutId];
}