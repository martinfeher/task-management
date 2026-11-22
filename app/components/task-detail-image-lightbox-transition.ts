export type LightboxOriginRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export const TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_MS = 273;
export const TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_EASING =
  "cubic-bezier(0.16, 1, 0.3, 1)";

export function readLightboxOriginRect(element: HTMLElement): LightboxOriginRect | null {
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

/** Transform that maps the preview image's laid-out box onto `source`. */
export function getLightboxExpandTransform(
  source: LightboxOriginRect,
  target: DOMRect,
): string {
  if (target.width <= 0 || target.height <= 0) return "none";

  const scaleX = source.width / target.width;
  const scaleY = source.height / target.height;
  const sourceCenterX = source.left + source.width / 2;
  const sourceCenterY = source.top + source.height / 2;
  const targetCenterX = target.left + target.width / 2;
  const targetCenterY = target.top + target.height / 2;

  return `translate(${sourceCenterX - targetCenterX}px, ${sourceCenterY - targetCenterY}px) scale(${scaleX}, ${scaleY})`;
}

export function prefersReducedImageLightboxMotion() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}