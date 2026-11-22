const SEARCH_TO_DETAIL_HANDOFF_MS = 300;
const SEARCH_TO_DETAIL_HANDOFF_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
const SEARCH_TO_DETAIL_HANDOFF_TARGET_WAIT_MS = 2400;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

function waitForHandoffTarget(
  taskId: string,
  maxMs = SEARCH_TO_DETAIL_HANDOFF_TARGET_WAIT_MS,
): Promise<HTMLElement | null> {
  const deadline = performance.now() + maxMs;

  return new Promise((resolve) => {
    function tryResolve() {
      const panel = document.querySelector<HTMLElement>(
        `[data-task-details-panel][data-task-details-task-id="${taskId}"]`,
      );
      if (!panel) {
        if (performance.now() >= deadline) {
          resolve(null);
          return;
        }
        window.requestAnimationFrame(tryResolve);
        return;
      }

      if (panel.closest(".calendar-task-modal")) {
        resolve(null);
        return;
      }

      const content = panel.querySelector<HTMLElement>(
        "[data-task-details-content]",
      );
      if (!content) {
        if (performance.now() >= deadline) {
          resolve(null);
          return;
        }
        window.requestAnimationFrame(tryResolve);
        return;
      }

      const rect = content.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) {
        if (performance.now() >= deadline) {
          resolve(null);
          return;
        }
        window.requestAnimationFrame(tryResolve);
        return;
      }

      resolve(content);
    }

    tryResolve();
  });
}

export function runSearchToDetailHandoff({
  sourceEl,
  taskId,
}: {
  sourceEl: HTMLElement;
  taskId: string;
}) {
  if (typeof window === "undefined" || prefersReducedMotion()) {
    return false;
  }

  const from = sourceEl.getBoundingClientRect();
  if (from.width < 8 || from.height < 8) {
    return false;
  }

  const ghost = document.createElement("div");
  ghost.className = "search-to-detail-handoff";
  ghost.setAttribute("aria-hidden", "true");

  const inner = sourceEl.cloneNode(true) as HTMLElement;
  inner.classList.add("search-to-detail-handoff__inner");
  ghost.appendChild(inner);

  document.body.appendChild(ghost);

  let cleanedUp = false;
  let targetPanel: HTMLElement | null = null;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    ghost.remove();
    targetPanel?.removeAttribute("data-search-handoff-target-pending");
  };

  void waitForHandoffTarget(taskId).then((target) => {
    if (cleanedUp) return;

    if (!target) {
      cleanup();
      return;
    }

    const panel = target.closest<HTMLElement>("[data-task-details-panel]");
    targetPanel = panel;
    panel?.setAttribute("data-search-handoff-target-pending", "true");

    const to = target.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    const sx = from.width / to.width;
    const sy = from.height / to.height;

    Object.assign(ghost.style, {
      left: `${to.left}px`,
      top: `${to.top}px`,
      width: `${to.width}px`,
      height: `${to.height}px`,
      transformOrigin: "top left",
      transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
    });

    if (typeof ghost.animate !== "function") {
      cleanup();
      return;
    }

    const animation = ghost.animate(
      [{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transform: "none" }],
      {
        duration: SEARCH_TO_DETAIL_HANDOFF_MS,
        easing: SEARCH_TO_DETAIL_HANDOFF_EASING,
        fill: "forwards",
      },
    );

    const finish = () => {
      cleanup();
    };
    animation.onfinish = finish;
    animation.oncancel = finish;
  });

  window.setTimeout(cleanup, SEARCH_TO_DETAIL_HANDOFF_TARGET_WAIT_MS + SEARCH_TO_DETAIL_HANDOFF_MS + 120);
  return true;
}