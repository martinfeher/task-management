/** Default buffer for generic hover-dismiss (task details, add-task bridge). */
export const TASK_DATE_PICKER_HOVER_BUFFER_PX = 30;

/** Task list: close once the pointer is this far outside the picker shells. */
export const TASK_DATE_PICKER_SURFACE_CLOSE_BUFFER_PX = 8;

const PICKER_SURFACE_SELECTORS = [
  "[data-task-date-picker-root]",
  "[data-task-time-menu]",
  "[data-task-date-picker-menu]",
] as const;

const TRIGGER_SELECTOR =
  "[data-task-date-picker-trigger][aria-expanded='true']";

function collectTaskDatePickerZoneRects(options?: {
  extraElements?: (HTMLElement | null)[];
  includeTriggers?: boolean;
}): DOMRect[] {
  const rects: DOMRect[] = [];

  if (typeof document === "undefined") {
    return rects;
  }

  const selectors: string[] = [...PICKER_SURFACE_SELECTORS];
  if (options?.includeTriggers !== false) {
    selectors.push(TRIGGER_SELECTOR);
  }

  for (const selector of selectors) {
    document.querySelectorAll(selector).forEach((node) => {
      if (node instanceof HTMLElement) {
        rects.push(node.getBoundingClientRect());
      }
    });
  }

  for (const element of options?.extraElements ?? []) {
    if (element) {
      rects.push(element.getBoundingClientRect());
    }
  }

  return rects;
}

export function isClientPointInTaskDatePickerHoverZone(
  clientX: number,
  clientY: number,
  options?: {
    bufferPx?: number;
    extraElements?: (HTMLElement | null)[];
    includeTriggers?: boolean;
  },
): boolean {
  const bufferPx = options?.bufferPx ?? TASK_DATE_PICKER_HOVER_BUFFER_PX;
  const rects = collectTaskDatePickerZoneRects({
    extraElements: options?.extraElements,
    includeTriggers: options?.includeTriggers,
  });

  return rects.some(
    (rect) =>
      clientX >= rect.left - bufferPx &&
      clientX <= rect.right + bufferPx &&
      clientY >= rect.top - bufferPx &&
      clientY <= rect.bottom + bufferPx,
  );
}

type TaskDatePickerHoverDismissOptions = {
  extraElements?: () => (HTMLElement | null)[];
  shouldDismiss?: () => boolean;
  initialClientX?: number;
  initialClientY?: number;
  bufferPx?: number;
  includeTriggers?: boolean;
};

let activeHoverDismissDisarm: (() => void) | null = null;

export function disarmTaskDatePickerHoverDismiss() {
  activeHoverDismissDisarm?.();
  activeHoverDismissDisarm = null;
}

/**
 * Closes the picker only after the pointer leaves an expanded hit zone (buffer
 * around the picker, time subpanel, and optional trigger elements).
 */
export function armTaskDatePickerHoverDismiss(
  onDismiss: () => void,
  options?: TaskDatePickerHoverDismissOptions,
) {
  disarmTaskDatePickerHoverDismiss();

  const maybeDismiss = (clientX: number, clientY: number) => {
    if (options?.shouldDismiss && !options.shouldDismiss()) {
      return;
    }

    const extras = options?.extraElements?.() ?? [];
    if (
      isClientPointInTaskDatePickerHoverZone(clientX, clientY, {
        extraElements: extras,
        bufferPx: options?.bufferPx,
        includeTriggers: options?.includeTriggers,
      })
    ) {
      return;
    }

    disarmTaskDatePickerHoverDismiss();
    onDismiss();
  };

  const handlePointerMove = (event: PointerEvent) => {
    maybeDismiss(event.clientX, event.clientY);
  };

  document.addEventListener("pointermove", handlePointerMove, true);

  const disarm = () => {
    document.removeEventListener("pointermove", handlePointerMove, true);
    if (activeHoverDismissDisarm === disarm) {
      activeHoverDismissDisarm = null;
    }
  };

  activeHoverDismissDisarm = disarm;

  if (
    options?.initialClientX !== undefined &&
    options?.initialClientY !== undefined
  ) {
    maybeDismiss(options.initialClientX, options.initialClientY);
  }

  return disarm;
}