"use client";

import { useState } from "react";
import { BiSortAlt2 } from "react-icons/bi";
import { DevLabFixtureCard, DevUiLabShell } from "./dev-ui-lab-shell";
import {
  TaskListSortMenu,
  TASK_LIST_SORT_MENU_MIN_WIDTH_PX,
  DEFAULT_SORT_OPTION,
  describeSortOption,
  type SortMenuView,
  type SortOption,
} from "./task-list-sort-menu";

export function DevTaskListSortLab() {
  const [darkPreview, setDarkPreview] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(true);
  const [sortMenuView, setSortMenuView] = useState<SortMenuView>("main");
  const [activeSort, setActiveSort] = useState<SortOption | null>(
    DEFAULT_SORT_OPTION,
  );

  return (
    <DevUiLabShell
      title="Task list sort & group menu"
      description={
        <>
          Same production menu as the sort button in the task list panel header.
          Group submenu opens to the left of the main menu.
        </>
      }
      controls={
        <>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={darkPreview}
              onChange={(event) => setDarkPreview(event.target.checked)}
            />
            Dark preview
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={isMenuOpen}
              onChange={(event) => setIsMenuOpen(event.target.checked)}
            />
            Menu open
          </label>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Active: {activeSort ? describeSortOption(activeSort) : "default"}
          </span>
        </>
      }
    >
      <DevLabFixtureCard
        title="List panel header control"
        description="Hover the sort control to match production, or keep the menu pinned open below."
        propsNote="TaskListSortMenu · task-list-sort-menu.tsx"
        darkPreview={darkPreview}
        minHeightClass="min-h-[320px]"
      >
        <div className="flex flex-col items-start gap-6 pt-4">
          <div
            className="relative flex shrink-0 items-center justify-center rounded-[6px] border border-[#e7e7eb] bg-[#fbfbfc] shadow-[0_7px_17px_rgba(0,0,0,0.06)] h-[29px] w-[29px]"
            onMouseEnter={() => {
              setSortMenuView("main");
              setIsMenuOpen(true);
            }}
            onMouseLeave={() => setIsMenuOpen(false)}
          >
            <button
              type="button"
              aria-label="Sort tasks (lab)"
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              className="flex size-[27px] cursor-pointer items-center justify-center rounded-lg p-0 text-[13px] ptxt-500 transition-colors hover:ptxt-900 dark:ptxt-400 dark:hover:ptxt-100"
            >
              <BiSortAlt2 className="size-[15px] shrink-0" aria-hidden />
            </button>
            {isMenuOpen ? (
              <div
                className="absolute right-0 top-full z-50 pt-1"
                style={{ minWidth: TASK_LIST_SORT_MENU_MIN_WIDTH_PX }}
              >
                <TaskListSortMenu
                  activeSort={activeSort}
                  sortMenuView={sortMenuView}
                  onSortMenuViewChange={setSortMenuView}
                  onApplySort={(option) => {
                    setActiveSort(option);
                    setSortMenuView("main");
                  }}
                />
              </div>
            ) : null}
          </div>
        </div>
      </DevLabFixtureCard>
    </DevUiLabShell>
  );
}