import type { CSSProperties } from "react";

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

/** Base fill before brighten step (hex). */
const TASK_LIST_CONTEXT_MENU_SURFACE_BASE_HEX = "#ffffff";

/** Task row “more options” context menu frosted panel (see `.task-list-context-menu-surface` in globals.css). */
export const TASK_LIST_CONTEXT_MENU_SURFACE = {
  baseColor: TASK_LIST_CONTEXT_MENU_SURFACE_BASE_HEX,
  backgroundColor: brightenHexTowardWhite(
    TASK_LIST_CONTEXT_MENU_SURFACE_BASE_HEX,
    20,
  ),
  backgroundOpacity: 0.8,
  backdropBlurPx: 10,
} as const;

export const TASK_LIST_CONTEXT_MENU_SURFACE_CLASS =
  "task-list-context-menu-surface";

/** Turns `#RRGGBB` into `"R G B"` for CSS variables used with `rgb(R G B / opacity)` (see globals). */
function hexToRgbChannels(hex: string) {
  const normalized = hex.replace("#", "");
  // parse this string as a hexadecimal number, 16 is the base
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

const TASK_LIST_CONTEXT_MENU_SURFACE_RGB = hexToRgbChannels(
  TASK_LIST_CONTEXT_MENU_SURFACE.backgroundColor,
);

export const TASK_LIST_CONTEXT_MENU_SURFACE_CSS_VARS = {
  "--task-list-context-menu-surface-bg": TASK_LIST_CONTEXT_MENU_SURFACE_RGB,
  "--task-list-context-menu-surface-opacity": String(
    TASK_LIST_CONTEXT_MENU_SURFACE.backgroundOpacity,
  ),
  "--task-list-context-menu-surface-blur": `${TASK_LIST_CONTEXT_MENU_SURFACE.backdropBlurPx}px`,
} as CSSProperties;

export function getTaskListContextMenuSurfacePresentationStyle(): CSSProperties {
  return {
    ...TASK_LIST_CONTEXT_MENU_SURFACE_CSS_VARS,
  };
}