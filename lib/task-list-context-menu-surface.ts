import type { CSSProperties } from "react";

/** Task row “more options” context menu frosted panel (see `.task-list-context-menu-surface` in globals.css). */
export const TASK_LIST_CONTEXT_MENU_SURFACE = {
  backgroundColor: "#fdfdfd",
  backgroundOpacity: 0.7,
  backdropBlurPx: 20,
} as const;

export const TASK_LIST_CONTEXT_MENU_SURFACE_CLASS =
  "task-list-context-menu-surface";

function hexToRgbChannels(hex: string) {
  const normalized = hex.replace("#", "");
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
} as CSSProperties;

/** Literal pixel blur — Safari does not reliably apply `blur(var(--px))` from CSS. */
export function getTaskListContextMenuSurfaceBackdropStyle(): CSSProperties {
  const blur = `blur(${TASK_LIST_CONTEXT_MENU_SURFACE.backdropBlurPx}px)`;
  return {
    WebkitBackdropFilter: blur,
    backdropFilter: blur,
  };
}

export function getTaskListContextMenuSurfacePresentationStyle(): CSSProperties {
  return {
    ...TASK_LIST_CONTEXT_MENU_SURFACE_CSS_VARS,
    ...getTaskListContextMenuSurfaceBackdropStyle(),
  };
}