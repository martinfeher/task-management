import type { CSSProperties } from "react";
import { TASK_DETAIL_CONTEXT_POPOVER_SHADOW_CLASS } from "@/lib/task-detail-context-popover-shadow";

/** Base fill before brighten step (hex). */
const TASK_LIST_CONTEXT_MENU_SURFACE_BASE_HEX = "#fafafc";

export const TASK_LIST_CONTEXT_MENU_SURFACE = {
  baseColor: TASK_LIST_CONTEXT_MENU_SURFACE_BASE_HEX,
  backgroundColor: brightenHexTowardWhite(
    TASK_LIST_CONTEXT_MENU_SURFACE_BASE_HEX,
    20,
  ),
  backgroundOpacity: 0.7,
  backdropBlurPx: 8,
  /** Row / icon hover frosted fill (hex). */
  itemHoverColor: "#e3e3ea",
  /** Menu row label color on hover / active / focus. */
  itemHoverTextColor: "#454550",
  itemHoverFontWeight: 600,
  /** Horizontal rule above Delete in the task row context menu. */
  deleteSectionDividerColor: "#E2E2EB",
  /** Horizontal padding on header/body/footer (0 = edge-to-edge rows). */
  contentInsetPx: 0,
  /** Outer corners of the task row context menu (px). */
  shellCornerRadiusPx: 0,
} as const;

/** Mix each RGB channel toward #ffffff by `percent` (0–100). */
export function brightenHexTowardWhite(hex: string, percent: number): string {
  const normalized = hex.replace("#", "");
  const mix = Math.min(100, Math.max(0, percent)) / 100;
  const channels = [0, 2, 4].map((start) =>
    parseInt(normalized.slice(start, start + 2), 16),
  );
  const brightened = channels.map((channel) =>
    Math.round(channel + (255 - channel) * mix),
  );
  return `#${brightened.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}


export type TaskListContextMenuSurfaceOverrides = {
  backgroundColor?: string;
  backgroundOpacity?: number;
  backdropBlurPx?: number;
};

export const TASK_LIST_CONTEXT_MENU_SURFACE_CLASS =
  "task-list-context-menu-surface";

/** Border, radius, and shadow for task row context menu shells (main menu + flyouts). */
export function getTaskListContextMenuShellClassName(
  taskListPanelPopover = false,
) {
  const shadowClass = taskListPanelPopover
    ? "task-list-context-menu-popover"
    : TASK_DETAIL_CONTEXT_POPOVER_SHADOW_CLASS;

  return `overflow-hidden rounded-[26px]! border border-[#e7e9ef] dark:border-zinc-700 ${shadowClass}`;
}

/** Turns `#RRGGBB` into `"R G B"` for CSS variables used with `rgb(R G B / opacity)` (see globals). */
function hexToRgbChannels(hex: string) {
  const normalized = hex.replace("#", "");
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

function resolveSurfaceTokens(overrides?: TaskListContextMenuSurfaceOverrides) {
  const backgroundColor =
    overrides?.backgroundColor ?? TASK_LIST_CONTEXT_MENU_SURFACE.backgroundColor;
  const backgroundOpacity =
    overrides?.backgroundOpacity ?? TASK_LIST_CONTEXT_MENU_SURFACE.backgroundOpacity;
  const backdropBlurPx =
    overrides?.backdropBlurPx ?? TASK_LIST_CONTEXT_MENU_SURFACE.backdropBlurPx;

  const itemHoverRgb = hexToRgbChannels(
    TASK_LIST_CONTEXT_MENU_SURFACE.itemHoverColor,
  );
  const itemHoverTextRgb = hexToRgbChannels(
    TASK_LIST_CONTEXT_MENU_SURFACE.itemHoverTextColor,
  );

  return {
    backgroundColor,
    backgroundOpacity,
    backdropBlurPx,
    backgroundRgb: hexToRgbChannels(backgroundColor),
    itemHoverRgb,
    itemHoverTextRgb,
    itemHoverFontWeight: TASK_LIST_CONTEXT_MENU_SURFACE.itemHoverFontWeight,
  };
}

export function getTaskListContextMenuSurfacePresentationStyle(
  overrides?: TaskListContextMenuSurfaceOverrides,
): CSSProperties {
  const resolved = resolveSurfaceTokens(overrides);

  return {
    "--task-list-context-menu-surface-bg": resolved.backgroundRgb,
    "--task-list-context-menu-item-hover-bg": resolved.itemHoverRgb,
    "--task-list-context-menu-item-hover-text": resolved.itemHoverTextRgb,
    "--task-list-context-menu-item-hover-font-weight": String(
      resolved.itemHoverFontWeight,
    ),
    "--task-list-context-menu-surface-opacity": String(
      resolved.backgroundOpacity,
    ),
    "--task-list-context-menu-surface-blur": `${resolved.backdropBlurPx}px`,
    "--task-list-context-menu-delete-divider":
      TASK_LIST_CONTEXT_MENU_SURFACE.deleteSectionDividerColor,
    "--task-list-context-menu-content-inset": `${TASK_LIST_CONTEXT_MENU_SURFACE.contentInsetPx}px`,
    "--task-list-context-menu-shell-corner-radius": `${TASK_LIST_CONTEXT_MENU_SURFACE.shellCornerRadiusPx}px`,
  } as CSSProperties;
}

/** Shipped token values for dev lab reset / readout. */
export function getDefaultTaskListContextMenuSurfaceOverrides(): TaskListContextMenuSurfaceOverrides {
  return {
    backgroundColor: TASK_LIST_CONTEXT_MENU_SURFACE.backgroundColor,
    backgroundOpacity: TASK_LIST_CONTEXT_MENU_SURFACE.backgroundOpacity,
    backdropBlurPx: TASK_LIST_CONTEXT_MENU_SURFACE.backdropBlurPx,
  };
}

export const TASK_LIST_CONTEXT_MENU_SURFACE_CSS_VARS =
  getTaskListContextMenuSurfacePresentationStyle();