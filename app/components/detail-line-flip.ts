/**
 * FLIP (First, Last, Invert, Play) animation for `.detail-line` blocks.
 *
 * When a font size or block type (heading, list, ...) changes, the new layout is
 * applied instantly and every line that moved glides from its old position to
 * its new one using compositor-driven transforms (Web Animations API). This
 * avoids per-frame reflow, which is what makes animating `font-size` choppy.
 */

export const DETAIL_LINE_FLIP_DURATION_MS = 200;
export const DETAIL_LINE_FLIP_EASING = "cubic-bezier(0.2, 0, 0, 1)";
/** Dispatched on the editor once all line animations have settled. */
export const DETAIL_LINES_FLIP_END_EVENT = "detail-lines-flip-end";

const DETAIL_LINE_SELECTOR = ":scope > .detail-line";
/** Lines further than this outside the viewport are not animated. */
const VIEWPORT_MARGIN_PX = 320;
const MIN_DELTA_PX = 0.5;

const activeLineAnimations = new WeakMap<HTMLElement, Animation>();
const flipRunTokens = new WeakMap<HTMLElement, number>();

export function shouldAnimateDetailLineFlip() {
  if (typeof window === "undefined") return false;
  if (typeof HTMLElement.prototype.animate !== "function") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type LineTopSnapshot = {
  line: HTMLElement;
  top: number;
};

function snapshotLineTops(editor: HTMLElement): LineTopSnapshot[] {
  const lines = Array.from(
    editor.querySelectorAll<HTMLElement>(DETAIL_LINE_SELECTOR),
  );
  const viewportHeight = window.innerHeight;
  const snapshot: LineTopSnapshot[] = [];

  for (const line of lines) {
    const rect = line.getBoundingClientRect();
    if (
      rect.bottom < -VIEWPORT_MARGIN_PX ||
      rect.top > viewportHeight + VIEWPORT_MARGIN_PX
    ) {
      continue;
    }
    snapshot.push({ line, top: rect.top });
  }

  return snapshot;
}

function cancelActiveLineAnimations(editor: HTMLElement) {
  editor
    .querySelectorAll<HTMLElement>(DETAIL_LINE_SELECTOR)
    .forEach((line) => {
      const animation = activeLineAnimations.get(line);
      if (!animation) return;
      animation.cancel();
      activeLineAnimations.delete(line);
    });
}

/**
 * Runs `mutate` (which changes font size / block type synchronously) and then
 * animates every visible line from its previous vertical position to its new one.
 */
export function runWithDetailLineFlip<T>(
  editor: HTMLElement,
  mutate: () => T,
  options?: { animate?: boolean },
): T {
  if (options?.animate === false || !shouldAnimateDetailLineFlip()) {
    return mutate();
  }

  // First: measure the visual position (including any in-flight animation), then
  // drop the in-flight animations so the next measurement is pure layout.
  const before = snapshotLineTops(editor);
  cancelActiveLineAnimations(editor);

  const result = mutate();

  // Last + Invert + Play.
  const animations: Animation[] = [];
  for (const { line, top } of before) {
    if (!line.isConnected || !editor.contains(line)) continue;

    const deltaY = top - line.getBoundingClientRect().top;
    if (Math.abs(deltaY) < MIN_DELTA_PX) continue;

    const animation = line.animate(
      [{ transform: `translateY(${deltaY}px)` }, { transform: "none" }],
      {
        duration: DETAIL_LINE_FLIP_DURATION_MS,
        easing: DETAIL_LINE_FLIP_EASING,
      },
    );
    activeLineAnimations.set(line, animation);
    animations.push(animation);

    const clear = () => {
      if (activeLineAnimations.get(line) === animation) {
        activeLineAnimations.delete(line);
      }
    };
    animation.addEventListener("finish", clear);
    animation.addEventListener("cancel", clear);
  }

  if (animations.length > 0) {
    const token = (flipRunTokens.get(editor) ?? 0) + 1;
    flipRunTokens.set(editor, token);

    void Promise.allSettled(animations.map((animation) => animation.finished)).then(
      () => {
        // A newer flip owns the notification.
        if (flipRunTokens.get(editor) !== token) return;
        editor.dispatchEvent(new Event(DETAIL_LINES_FLIP_END_EVENT));
      },
    );
  }

  return result;
}
