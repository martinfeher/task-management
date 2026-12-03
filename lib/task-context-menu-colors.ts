import type { CSSProperties } from "react";

/** Mix each sRGB channel `percent` toward black (0–100). */
export function darkenHexTowardBlack(hex: string, percent: number): string {
  const normalized = hex.trim().replace(/^#/, "");
  if (normalized.length !== 6) return hex;

  const mix = Math.min(100, Math.max(0, percent)) / 100;
  const channels = [0, 2, 4].map((start) =>
    parseInt(normalized.slice(start, start + 2), 16),
  );
  const darkened = channels.map((channel) =>
    Math.round(channel * (1 - mix)),
  );

  return `#${darkened
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
}

export const TASK_CONTEXT_MENU_ICON_HOVER_DARKEN_PERCENT = 30;

/** Base + 40% darker hover hex on `.tcm-menu-item:hover .tcm-icon`. */
export function taskContextMenuIconStyle(
  baseHex: string,
  extra?: CSSProperties,
): CSSProperties {
  return {
    ...extra,
    color: "var(--tcm-icon)",
    ["--tcm-icon" as string]: baseHex,
    ["--tcm-icon-hover" as string]: darkenHexTowardBlack(
      baseHex,
      TASK_CONTEXT_MENU_ICON_HOVER_DARKEN_PERCENT,
    ),
  };
}

/** Mix each sRGB channel 12% toward white. */
export function lightenHexBy12(hex: string): string {
  const normalized = hex.trim().replace(/^#/, "");
  if (normalized.length !== 6) return hex;

  const channels = [0, 2, 4].map((start) =>
    parseInt(normalized.slice(start, start + 2), 16),
  );
  const lightened = channels.map((channel) =>
    Math.round(channel + (255 - channel) * 0.12),
  );

  return `#${lightened
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
}

const TASK_CONTEXT_MENU_COLOR_BASE = {
  textPrimary: "#18181b",
  textSecondary: "#27272a",
  icon350: "#c3c3c8",
  icon400: "#a1a1aa",
  icon450: "#9a9aa1",
  icon500: "#71717a",
  icon550: "#7a7a81",
  icon600: "#52525b",
  icon650: "#65656b",
  tagIcon: "#b4b4c8",
  deleteIcon: "#e07142",
  deleteText: "#dc2626",
  deleteIconHover: "#ef4444",
  dateIcon: "#8b8d92",
  sunsetIcon: "#adaeb2",
  calendarPlusIcon: "#acafb4",
  clearDate: "#c8c1b6",
  searchIcon: "#6f6f6f",
} as const;

export type TaskContextMenuColorKey = keyof typeof TASK_CONTEXT_MENU_COLOR_BASE;

export const TASK_CONTEXT_MENU_COLORS = Object.fromEntries(
  Object.entries(TASK_CONTEXT_MENU_COLOR_BASE).map(([key, value]) => [
    key,
    lightenHexBy12(value),
  ]),
) as { [K in TaskContextMenuColorKey]: string };

/** Text color of the main task-row context menu items (used as-is, not lightened). */
export const TASK_CONTEXT_MENU_ITEM_TEXT_COLOR = "#787890";

export function taskContextMenuTextColor(
  key: TaskContextMenuColorKey,
): CSSProperties {
  return { color: TASK_CONTEXT_MENU_COLORS[key] };
}

/** CSS variables for `.tcm-menu-item` hover + icon colors on frosted menus. */
export function getTaskContextMenuSurfaceChromeStyle(): CSSProperties {
  return {
    color: TASK_CONTEXT_MENU_ITEM_TEXT_COLOR,
    ["--tcm-text-primary" as string]: TASK_CONTEXT_MENU_COLORS.textPrimary,
    ["--tcm-text-secondary" as string]: TASK_CONTEXT_MENU_COLORS.textSecondary,
    ["--tcm-icon-350" as string]: TASK_CONTEXT_MENU_COLORS.icon350,
    ["--tcm-icon-400" as string]: TASK_CONTEXT_MENU_COLORS.icon400,
    ["--tcm-icon-450" as string]: TASK_CONTEXT_MENU_COLORS.icon450,
    ["--tcm-icon-500" as string]: TASK_CONTEXT_MENU_COLORS.icon500,
    ["--tcm-icon-550" as string]: TASK_CONTEXT_MENU_COLORS.icon550,
    ["--tcm-icon-600" as string]: TASK_CONTEXT_MENU_COLORS.icon600,
    ["--tcm-icon-650" as string]: TASK_CONTEXT_MENU_COLORS.icon650,
    ["--tcm-tag-icon" as string]: TASK_CONTEXT_MENU_COLORS.tagIcon,
    ["--tcm-delete-icon" as string]: TASK_CONTEXT_MENU_COLORS.deleteIcon,
    ["--tcm-delete-text" as string]: TASK_CONTEXT_MENU_COLORS.deleteText,
    ["--tcm-delete-icon-hover" as string]:
      TASK_CONTEXT_MENU_COLORS.deleteIconHover,
  };
}
