const TOOLBAR_CLASS = "detail-image-controls-toolbar";
const MORE_BUTTON_CLASS = "detail-image-more";

function controlKind(button: HTMLButtonElement) {
  if (button.classList.contains("detail-image-more")) return "more";
  if (button.classList.contains("detail-image-delete")) return "delete";
  if (button.classList.contains("detail-image-crop")) return "crop";
  if (button.classList.contains("detail-image-annotate")) return "annotate";
  if (button.classList.contains("detail-image-extract-text")) return "extract-text";
  if (button.classList.contains("detail-image-gif-toggle")) return "gif-toggle";
  return "other";
}

const TOOLBAR_CONTROL_ORDER = [
  "more",
  "delete",
  "crop",
  "annotate",
  "extract-text",
  "gif-toggle",
  "other",
] as const;

function sortToolbarControls(toolbar: HTMLElement) {
  const nodes = Array.from(toolbar.children);
  const sorted = [...nodes].sort((left, right) => {
    const leftKind =
      left instanceof HTMLButtonElement ? controlKind(left) : "other";
    const rightKind =
      right instanceof HTMLButtonElement ? controlKind(right) : "other";
    return (
      TOOLBAR_CONTROL_ORDER.indexOf(leftKind) -
      TOOLBAR_CONTROL_ORDER.indexOf(rightKind)
    );
  });
  if (
    nodes.length === sorted.length &&
    nodes.every((node, index) => node === sorted[index])
  ) {
    return;
  }
  sorted.forEach((node) => toolbar.appendChild(node));
}

export function ensureDetailImageControlsToolbar(
  wrapper: HTMLElement,
): HTMLElement | null {
  if (wrapper.classList.contains("detail-file-attachment-wrapper")) {
    return null;
  }

  const existingToolbar = wrapper.querySelector(`:scope > .${TOOLBAR_CLASS}`);
  let toolbar: HTMLElement;
  if (existingToolbar instanceof HTMLElement) {
    toolbar = existingToolbar;
  } else {
    toolbar = document.createElement("div");
    toolbar.className = TOOLBAR_CLASS;
    toolbar.contentEditable = "false";
    wrapper.appendChild(toolbar);
  }

  wrapper
    .querySelectorAll(
      ":scope > .detail-image-delete, :scope > .detail-image-crop, :scope > .detail-image-annotate, :scope > .detail-image-extract-text, :scope > .detail-image-gif-toggle",
    )
    .forEach((control) => {
      if (control instanceof HTMLElement) {
        toolbar.appendChild(control);
      }
    });

  sortToolbarControls(toolbar);

  const handles = wrapper.querySelector(".detail-image-resize-handles");
  if (
    handles &&
    (handles.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING) ===
      0
  ) {
    wrapper.appendChild(toolbar);
  }

  bindDetailImageControlButtons(toolbar);

  return toolbar;
}

function removeDetailImageControlsMoreButton(toolbar: HTMLElement) {
  const more = toolbar.querySelector(`:scope > .${MORE_BUTTON_CLASS}`);
  if (more instanceof HTMLButtonElement) {
    more.remove();
  }
}

export function syncDetailImageControlLayout(wrapper: HTMLElement) {
  if (wrapper.classList.contains("detail-file-attachment-wrapper")) {
    return;
  }

  delete wrapper.dataset.imageControlsOverflow;
  delete wrapper.dataset.imageControlsExpanded;

  const existingToolbar = wrapper.querySelector(`:scope > .${TOOLBAR_CLASS}`);
  if (existingToolbar instanceof HTMLElement) {
    const hasOrphanControls = Boolean(
      wrapper.querySelector(
        ":scope > .detail-image-delete, :scope > .detail-image-crop, :scope > .detail-image-annotate, :scope > .detail-image-extract-text, :scope > .detail-image-gif-toggle",
      ),
    );
    if (!hasOrphanControls) {
      removeDetailImageControlsMoreButton(existingToolbar);
      const handles = wrapper.querySelector(".detail-image-resize-handles");
      if (
        handles &&
        (handles.compareDocumentPosition(existingToolbar) &
          Node.DOCUMENT_POSITION_FOLLOWING) ===
          0
      ) {
        wrapper.appendChild(existingToolbar);
      }
      return;
    }
  }

  const toolbar = ensureDetailImageControlsToolbar(wrapper);
  if (!toolbar) return;

  removeDetailImageControlsMoreButton(toolbar);
}

export function syncAllDetailImageControlLayouts(root: ParentNode) {
  root
    .querySelectorAll(".detail-image-wrapper:not(.detail-file-attachment-wrapper)")
    .forEach((node) => {
      if (node instanceof HTMLElement) {
        syncDetailImageControlLayout(node);
      }
    });
}

export function toggleDetailImageControlsExpanded(wrapper: HTMLElement) {
  if (wrapper.dataset.imageControlsOverflow !== "true") return false;

  const expanded = wrapper.dataset.imageControlsExpanded === "true";
  if (expanded) {
    delete wrapper.dataset.imageControlsExpanded;
  } else {
    wrapper.dataset.imageControlsExpanded = "true";
  }

  const more = wrapper.querySelector(
    `.${TOOLBAR_CLASS} > .${MORE_BUTTON_CLASS}`,
  );
  if (more instanceof HTMLButtonElement) {
    more.setAttribute(
      "aria-expanded",
      wrapper.dataset.imageControlsExpanded === "true" ? "true" : "false",
    );
  }

  return wrapper.dataset.imageControlsExpanded === "true";
}

export function collapseDetailImageControlsExpanded(
  root: ParentNode = document,
) {
  root
    .querySelectorAll(
      '.detail-image-wrapper[data-image-controls-expanded="true"]',
    )
    .forEach((node) => {
      if (!(node instanceof HTMLElement)) return;
      delete node.dataset.imageControlsExpanded;
      const more = node.querySelector(
        `.${TOOLBAR_CLASS} > .${MORE_BUTTON_CLASS}`,
      );
      if (more instanceof HTMLButtonElement) {
        more.setAttribute("aria-expanded", "false");
      }
    });
}

export function isDetailImageMoreButton(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    Boolean(target.closest(`.${MORE_BUTTON_CLASS}`))
  );
}

export type DetailImageControlAction =
  | "more"
  | "delete"
  | "crop"
  | "annotate"
  | "extract-text"
  | "gif-toggle"
  | "pdf-open-tab"
  | "pdf-annotate"
  | "pdf-download";

export type DetailImageControlDispatchContext = {
  wrapper: HTMLElement;
  button: HTMLButtonElement;
};

export type DetailImageControlDispatch = (
  action: DetailImageControlAction,
  context: DetailImageControlDispatchContext,
) => void;

let detailImageControlDispatch: DetailImageControlDispatch | null = null;

export function setDetailImageControlDispatch(
  dispatch: DetailImageControlDispatch | null,
) {
  detailImageControlDispatch = dispatch;
}

/** Legacy serialized marker — must not gate binding (clones keep the attr, not listeners). */
const DETAIL_IMAGE_CONTROL_BOUND_ATTR = "data-detail-image-control-bound";

const boundDetailImageControlButtons = new WeakSet<HTMLButtonElement>();

const DETAIL_IMAGE_CONTROL_POINTER_SELECTOR =
  `${TOOLBAR_CLASS}, .detail-image-delete, .detail-image-crop, .detail-image-annotate, .detail-image-extract-text, .detail-image-gif-toggle, .${MORE_BUTTON_CLASS}, .detail-pdf-open-tab, .detail-pdf-annotate, .detail-pdf-download`;

export function isDetailImageControlPointerTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    Boolean(target.closest(DETAIL_IMAGE_CONTROL_POINTER_SELECTOR))
  );
}

function detailImageControlActionForButton(
  button: HTMLButtonElement,
): DetailImageControlAction | null {
  if (button.classList.contains(MORE_BUTTON_CLASS)) return "more";
  if (button.classList.contains("detail-pdf-open-tab")) return "pdf-open-tab";
  if (button.classList.contains("detail-pdf-annotate")) return "pdf-annotate";
  if (button.classList.contains("detail-pdf-download")) return "pdf-download";
  if (button.classList.contains("detail-image-delete")) return "delete";
  if (button.classList.contains("detail-image-crop")) return "crop";
  if (button.classList.contains("detail-image-annotate")) return "annotate";
  if (button.classList.contains("detail-image-extract-text")) return "extract-text";
  if (button.classList.contains("detail-image-gif-toggle")) return "gif-toggle";
  return null;
}

function dispatchDetailImageControlButton(button: HTMLButtonElement) {
  const action = detailImageControlActionForButton(button);
  if (!action) return false;

  const wrapper = button.closest(
    ".detail-image-wrapper, .detail-file-attachment-wrapper",
  );
  if (!(wrapper instanceof HTMLElement)) return false;

  detailImageControlDispatch?.(action, { wrapper, button });
  return true;
}

/**
 * Editor-level fallback for image control clicks. Needed because controls live
 * inside contenteditable and per-button listeners can miss after HTML clone/
 * hydrate, or when the browser swallows the button click.
 */
export function dispatchDetailImageControlFromEventTarget(
  target: EventTarget | null,
) {
  if (!(target instanceof Element)) return false;

  const button = target.closest(
    ".detail-image-delete, .detail-image-crop, .detail-image-annotate, .detail-image-extract-text, .detail-image-gif-toggle, .detail-image-more, .detail-pdf-open-tab, .detail-pdf-annotate, .detail-pdf-download",
  );
  if (!(button instanceof HTMLButtonElement)) return false;

  return dispatchDetailImageControlButton(button);
}

function bindDetailImageControlButton(button: HTMLButtonElement) {
  if (boundDetailImageControlButtons.has(button)) {
    return;
  }
  boundDetailImageControlButtons.add(button);
  button.removeAttribute(DETAIL_IMAGE_CONTROL_BOUND_ATTR);

  // Prevent contenteditable from taking focus / cancelling the subsequent click.
  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    dispatchDetailImageControlButton(button);
  });
}

export function bindDetailImageControlButtons(root: ParentNode) {
  root
    .querySelectorAll(`[${DETAIL_IMAGE_CONTROL_BOUND_ATTR}]`)
    .forEach((node) => {
      if (node instanceof HTMLElement) {
        node.removeAttribute(DETAIL_IMAGE_CONTROL_BOUND_ATTR);
      }
    });

  root
    .querySelectorAll(
      ".detail-image-delete, .detail-image-crop, .detail-image-annotate, .detail-image-extract-text, .detail-image-gif-toggle, .detail-image-more, .detail-pdf-open-tab, .detail-pdf-annotate, .detail-pdf-download",
    )
    .forEach((node) => {
      if (node instanceof HTMLButtonElement) {
        bindDetailImageControlButton(node);
      }
    });
}