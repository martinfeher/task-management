"use client";

import { MdKeyboardArrowLeft, MdKeyboardArrowRight } from "react-icons/md";

type SidebarNavigationArrowsProps = {
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
};

const ARROW_BUTTON_CLASS =
  "flex size-[21px] cursor-pointer items-center justify-center rounded-md bg-transparent text-zinc-500 transition-colors enabled:hover:bg-zinc-200/80 enabled:hover:text-zinc-800 disabled:opacity-35 dark:text-zinc-400 dark:enabled:hover:bg-zinc-800 dark:enabled:hover:text-zinc-100";

export function SidebarNavigationArrows({
  canGoBack,
  canGoForward,
  onBack,
  onForward,
}: SidebarNavigationArrowsProps) {
  return (
    <nav
      aria-label="Recent views"
      className="inline-flex items-center mt-[2px] self-start bg-transparent p-0"
    >
      <button
        type="button"
        aria-label="Previous view"
        className={ARROW_BUTTON_CLASS}
        disabled={!canGoBack}
        onClick={onBack}
      >
        <MdKeyboardArrowLeft className="size-[13.5px] shrink-0" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Next view"
        className={ARROW_BUTTON_CLASS}
        disabled={!canGoForward}
        onClick={onForward}
      >
        <MdKeyboardArrowRight className="size-[13.5px] shrink-0" aria-hidden="true" />
      </button>
    </nav>
  );
}