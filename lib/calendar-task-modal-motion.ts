/**
 * Waits for a CSS `animationend` on `element`, or resolves after `timeoutMs`.
 */
export function waitForNamedAnimationEnd(
  element: HTMLElement,
  animationName: string,
  timeoutMs: number,
): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      element.removeEventListener("animationend", onEnd);
      resolve();
    };

    const onEnd = (event: AnimationEvent) => {
      if (event.target !== element) return;
      if (event.animationName !== animationName) return;
      finish();
    };

    element.addEventListener("animationend", onEnd);
    window.setTimeout(finish, timeoutMs);
  });
}