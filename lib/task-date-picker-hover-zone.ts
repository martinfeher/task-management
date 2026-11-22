/** Extra space around the date/time picker before hover-dismiss runs. */
export const TASK_DATE_PICKER_HOVER_BUFFER_PX = 30;

const ZONE_SELECTORS = [
  "[data-task-date-picker-root]",
  "[data-task-time-menu]",
  "[data-task-date-picker-menu]",
  "[data-task-date-picker-trigger][aria-expanded='true']",
] as const;

function collectTaskDatePickerZoneRects(
  extraElements?: (HTMLElement | null)[],
): DOMRect[] {
  const rects: DOMRect[] = [];

  if (typeof document === "undefined") {
    return rects;
  }

  for (const selector of ZONE_SELECTORS) {
    document.querySelectorAll(selector).forEach((node) => {
      if (node instanceof HTMLElement) {
        rects.push(node.getBoundingClientRect());
      }
    });
  }

  for (const element of extraElements ?? []) {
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
  },
): boolean {
  const bufferPx = options?.bufferPx ?? TASK_DATE_PICKER_HOVER_BUFFER_PX;
  const rects = collectTaskDatePickerZoneRects(options?.extraElements);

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