export type UndoAnchorRect = {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

export type ToggleTaskOptions = {
  undoVisibleMs?: number;
  undoAnchor?: UndoAnchorRect;
};

export const COMPLETION_UNDO_BELOW_CONFIRM_GAP_PX = 5;

export function undoAnchorRectFromElement(
  element: HTMLElement | null,
): UndoAnchorRect | undefined {
  if (!element) return undefined;

  const rect = element.getBoundingClientRect();
  return {
    top: rect.top,
    left: rect.left,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}