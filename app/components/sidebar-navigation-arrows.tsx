"use client";

import { MdKeyboardArrowLeft, MdKeyboardArrowRight } from "react-icons/md";

type SidebarNavigationArrowsProps = {
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
};

const ARROW_BUTTON_CLASS =
  "flex size-[21px] items-center cursor-pointer justify-center rounded-md text-zinc-500 transition-colors enabled:hover:bg-zinc-200/80 enabled:hover:text-zinc-800 disabled:opacity-35 dark:text-zinc-400 dark:enabled:hover:bg-zinc-800 dark:enabled:hover:text-zinc-100";

export function SidebarNavigationArrows({
  canGoBack,
  canGoForward,
  onBack,
  onForward,
}: SidebarNavigationArrowsProps) {
  return (
    <nav
      aria-label="Recent views"
      className="-ml-0.5 mb-[1px] flex items-center gap-0.5 self-start pl-0.5"
    >
      <button
        type="button"
        aria-label="Previous view"
        className={ARROW_BUTTON_CLASS}
        disabled={!canGoBack}
        onClick={onBack}
      >
        <MdKeyboardArrowLeft className="size-[12.5px] shrink-0" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Next view"
        className={ARROW_BUTTON_CLASS}
        disabled={!canGoForward}
        onClick={onForward}
      >
        <MdKeyboardArrowRight className="size-[12.5px] shrink-0" aria-hidden="true" />
      </button>
    </nav>
  );
}