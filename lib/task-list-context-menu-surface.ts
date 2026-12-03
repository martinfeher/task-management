import type { CSSProperties } from "react";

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

  return {
    backgroundColor,
    backgroundOpacity,
    backdropBlurPx,
    backgroundRgb: hexToRgbChannels(backgroundColor),
  };
}

export function getTaskListContextMenuSurfacePresentationStyle(
  overrides?: TaskListContextMenuSurfaceOverrides,
): CSSProperties {
  const resolved = resolveSurfaceTokens(overrides);

  return {
    "--task-list-context-menu-surface-bg": resolved.backgroundRgb,
    "--task-list-context-menu-surface-opacity": String(
      resolved.backgroundOpacity,
    ),
    "--task-list-context-menu-surface-blur": `${resolved.backdropBlurPx}px`,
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