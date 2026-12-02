export type DialogRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type DialogResizeHandle = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

const DIALOG_DEFAULT_WIDTH_PX = 920;
const DIALOG_VIEWPORT_INSET_PX = 16;
const DIALOG_MIN_WIDTH_PX = 420;
const DIALOG_MIN_HEIGHT_PX = 360;
const DIALOG_DEFAULT_HEIGHT_VH = 0.95;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function getDefaultDialogRect(): DialogRect {
  if (typeof window === "undefined") {
    return {
      left: 0,
      top: 0,
      width: DIALOG_DEFAULT_WIDTH_PX,
      height: 640,
    };
  }

  const width = Math.min(DIALOG_DEFAULT_WIDTH_PX, window.innerWidth - 32);
  const height = Math.min(
    Math.round(window.innerHeight * DIALOG_DEFAULT_HEIGHT_VH),
    window.innerHeight - DIALOG_VIEWPORT_INSET_PX * 2,
  );

  return {
    width,
    height,
    left: Math.round((window.innerWidth - width) / 2),
    top: Math.round((window.innerHeight - height) / 2),
  };
}

export function clampDialogRect(rect: DialogRect): DialogRect {
  if (typeof window === "undefined") return rect;

  const inset = DIALOG_VIEWPORT_INSET_PX;
  const maxWidth = window.innerWidth - inset * 2;
  const maxHeight = window.innerHeight - inset * 2;
  const width = clamp(rect.width, DIALOG_MIN_WIDTH_PX, maxWidth);
  const height = clamp(rect.height, DIALOG_MIN_HEIGHT_PX, maxHeight);
  const left = clamp(rect.left, inset, window.innerWidth - inset - width);
  const top = clamp(rect.top, inset, window.innerHeight - inset - height);

  return { left, top, width, height };
}

export function moveDialogRect(
  start: DialogRect,
  dx: number,
  dy: number,
): DialogRect {
  return clampDialogRect({
    ...start,
    left: start.left + dx,
    top: start.top + dy,
  });
}

export function resizeDialogRect(
  start: DialogRect,
  handle: DialogResizeHandle,
  dx: number,
  dy: number,
): DialogRect {
  let { left, top, width, height } = start;

  const touchesWest =
    handle === "w" || handle === "nw" || handle === "sw";
  const touchesEast =
    handle === "e" || handle === "ne" || handle === "se";
  const touchesNorth =
    handle === "n" || handle === "nw" || handle === "ne";
  const touchesSouth =
    handle === "s" || handle === "sw" || handle === "se";

  if (touchesEast) width = start.width + dx;
  if (touchesWest) {
    width = start.width - dx;
    left = start.left + dx;
  }
  if (touchesSouth) height = start.height + dy;
  if (touchesNorth) {
    height = start.height - dy;
    top = start.top + dy;
  }

  return clampDialogRect({ left, top, width, height });
}

export const DIALOG_RESIZE_HANDLES: Array<{
  id: DialogResizeHandle;
  hitClassName: string;
}> = [
  {
    id: "n",
    hitClassName:
      "left-4 right-4 top-0 h-2.5 cursor-ns-resize rounded-t-[30px]",
  },
  {
    id: "s",
    hitClassName:
      "left-4 right-4 bottom-0 h-2.5 cursor-ns-resize rounded-b-[30px]",
  },
  {
    id: "w",
    hitClassName: "bottom-4 left-0 top-4 w-2.5 cursor-ew-resize",
  },
  {
    id: "e",
    hitClassName: "bottom-4 right-0 top-4 w-2.5 cursor-ew-resize",
  },
  {
    id: "nw",
    hitClassName: "left-0 top-0 size-4 cursor-nwse-resize",
  },
  {
    id: "ne",
    hitClassName: "right-0 top-0 size-4 cursor-nesw-resize",
  },
  {
    id: "sw",
    hitClassName: "bottom-0 left-0 size-4 cursor-nesw-resize",
  },
  {
    id: "se",
    hitClassName: "bottom-0 right-0 size-4 cursor-nwse-resize",
  },
];

/** North/south resize hit areas follow the PDF preview shell radius (40px). */
export const PDF_PREVIEW_DIALOG_RESIZE_HANDLES: Array<{
  id: DialogResizeHandle;
  hitClassName: string;
}> = DIALOG_RESIZE_HANDLES.map((handle) => {
  if (handle.id === "n") {
    return {
      ...handle,
      hitClassName:
        "left-4 right-4 top-0 h-2.5 cursor-ns-resize rounded-t-[40px]",
    };
  }
  if (handle.id === "s") {
    return {
      ...handle,
      hitClassName:
        "left-4 right-4 bottom-0 h-2.5 cursor-ns-resize rounded-b-[40px]",
    };
  }
  return handle;
});