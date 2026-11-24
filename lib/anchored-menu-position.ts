export type AnchoredMenuPosition = {
  left: number;
  /** Set when the menu opens below the anchor: its top edge sits `gap` under it. */
  top?: number;
  /**
   * Set when the menu opens above the anchor: CSS `bottom` for a fixed menu, so
   * its bottom edge sits exactly `gap` over the anchor whatever its real height.
   */
  bottom?: number;
  placement: "below" | "above" | "beside";
};

type VerticalBounds = { top: number; bottom: number };

type ComputeAnchoredMenuPositionOptions = {
  menuWidth: number;
  /** Max/estimated height; only used to choose above vs. below, never to place the menu. */
  menuHeight: number;
  gap?: number;
  /** Horizontal offset when the menu opens beside the anchor (defaults to `gap`). */
  besideGap?: number;
  /** Horizontal alignment against the anchor. */
  align?: "center" | "left" | "right";
  /** Extra shift to the right (px), applied after alignment. */
  offsetX?: number;
  /** Region the menu should stay in (defaults to the viewport). */
  bounds?: VerticalBounds;
  viewportPadding?: number;
  /** When the menu does not fit below the anchor (default opens above). */
  verticalFallback?: "above" | "beside";
};

/**
 * Places a fixed-position menu directly under or over its anchor.
 *
 * The above/below choice uses the estimated height, but the menu is then pinned
 * to the anchor edge (`top` when below, `bottom` when above) instead of being
 * placed from that estimate. A menu shorter than the estimate therefore never
 * ends up floating away from its icon.
 */
export function computeAnchoredMenuPosition(
  rect: DOMRect,
  {
    menuWidth,
    menuHeight,
    gap = 4,
    besideGap,
    align = "center",
    offsetX = 0,
    bounds,
    viewportPadding = 8,
    verticalFallback = "above",
  }: ComputeAnchoredMenuPositionOptions,
): AnchoredMenuPosition {
  const horizontalBesideGap = besideGap ?? gap;
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;

  let left: number;
  if (align === "right") {
    left = rect.right - menuWidth;
  } else if (align === "left") {
    left = rect.left;
  } else {
    left = rect.left + rect.width / 2 - menuWidth / 2;
  }
  left = Math.max(
    viewportPadding,
    Math.min(left + offsetX, viewportWidth - menuWidth - viewportPadding),
  );

  const regionTop = Math.max(bounds?.top ?? 0, viewportPadding);
  const regionBottom = Math.min(
    bounds?.bottom ?? viewportHeight,
    viewportHeight - viewportPadding,
  );
  const spaceBelow = regionBottom - (rect.bottom + gap);
  const spaceAbove = rect.top - gap - regionTop;

  const placeBelow =
    menuHeight <= spaceBelow ||
    (verticalFallback !== "beside" &&
      menuHeight > spaceAbove &&
      spaceBelow >= spaceAbove);

  if (placeBelow) {
    return { left, top: rect.bottom + gap, placement: "below" };
  }

  if (verticalFallback === "beside") {
    const idealTop = rect.top + rect.height / 2 - menuHeight / 2;
    const top = Math.max(
      regionTop,
      Math.min(idealTop, regionBottom - menuHeight),
    );

    let left = rect.right + horizontalBesideGap;
    left = Math.min(left, viewportWidth - menuWidth - viewportPadding);
    left = Math.max(left, viewportPadding);

    return { left, top, placement: "beside" };
  }

  return {
    left,
    bottom: viewportHeight - rect.top + gap,
    placement: "above",
  };
}
