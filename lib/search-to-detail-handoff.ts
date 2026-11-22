const SEARCH_TO_DETAIL_HANDOFF_MS = 460;
const SEARCH_TO_DETAIL_HANDOFF_EASING = "cubic-bezier(0.16, 1, 0.3, 1)";
const SEARCH_TO_DETAIL_HANDOFF_TARGET_WAIT_MS = 2400;
const SEARCH_TO_DETAIL_HANDOFF_SCALE_BLEND = 0.38;
const SEARCH_TO_DETAIL_TARGET_FADE_MS = 320;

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

  const revealTargetContent = (target: HTMLElement, panel: HTMLElement | null) => {
    target.style.opacity = "0";
    panel?.removeAttribute("data-search-handoff-target-pending");

    requestAnimationFrame(() => {
      target.style.transition = `opacity ${SEARCH_TO_DETAIL_TARGET_FADE_MS}ms ${SEARCH_TO_DETAIL_HANDOFF_EASING}`;
      target.style.opacity = "1";

      const clearInlineRevealStyles = () => {
        target.style.transition = "";
        target.style.opacity = "";
      };

      target.addEventListener("transitionend", clearInlineRevealStyles, {
        once: true,
      });
      window.setTimeout(
        clearInlineRevealStyles,
        SEARCH_TO_DETAIL_TARGET_FADE_MS + 40,
      );
    });
  };

  const cleanup = (target?: HTMLElement | null) => {
    if (cleanedUp) return;
    cleanedUp = true;
    ghost.remove();
    if (target) {
      revealTargetContent(target, targetPanel);
    } else {
      targetPanel?.removeAttribute("data-search-handoff-target-pending");
    }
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
    const sxStart =
      1 + (sx - 1) * SEARCH_TO_DETAIL_HANDOFF_SCALE_BLEND;
    const syStart =
      1 + (sy - 1) * SEARCH_TO_DETAIL_HANDOFF_SCALE_BLEND;
    const startTransform = `translate(${dx}px, ${dy}px) scale(${sxStart}, ${syStart})`;

    Object.assign(ghost.style, {
      left: `${to.left}px`,
      top: `${to.top}px`,
      width: `${to.width}px`,
      height: `${to.height}px`,
      transformOrigin: "top left",
      transform: startTransform,
      opacity: "1",
    });

    if (typeof ghost.animate !== "function") {
      cleanup(target);
      return;
    }

    const animation = ghost.animate(
      [
        { transform: startTransform, opacity: 1 },
        { transform: "none", opacity: 0, offset: 0.72 },
        { transform: "none", opacity: 0 },
      ],
      {
        duration: SEARCH_TO_DETAIL_HANDOFF_MS,
        easing: SEARCH_TO_DETAIL_HANDOFF_EASING,
        fill: "forwards",
      },
    );

    const finish = () => {
      cleanup(target);
    };
    animation.onfinish = finish;
    animation.oncancel = finish;
  });

  window.setTimeout(cleanup, SEARCH_TO_DETAIL_HANDOFF_TARGET_WAIT_MS + SEARCH_TO_DETAIL_HANDOFF_MS + 120);
  return true;
}