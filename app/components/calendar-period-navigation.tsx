"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BiChevronLeft, BiChevronRight } from "react-icons/bi";

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

type CalendarPeriodNavigationProps = {
  onPrevious: () => void;
  onNext: () => void;
  onToday?: () => void;
  centerLabel?: string;
  isViewingToday?: boolean;
  todayDate?: Date | null;
  previousLabel?: string;
  nextLabel?: string;
  className?: string;
  enableArrowKeyNavigation?: boolean;
};

function formatMoveToTodayLabel(date: Date) {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear()).slice(-2);
  return `move to ${day}.${month}.${year}`;
}

const CALENDAR_PERIOD_TODAY_TOOLTIP_PORTAL_CLASS = `add-task-date-tooltip pointer-events-none fixed z-[120] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium`;

const CALENDAR_PERIOD_NAV_ARROW_BUTTON_CLASS =
  "flex size-6 mx-[1px] shrink-0 cursor-pointer items-center justify-center rounded-full text-gray-700 transition-colors hover:bg-zinc-150 hover:text-gray-800 dark:text-zinc-200 dark:hover:bg-zinc-700/80";

const CALENDAR_PERIOD_NAV_TODAY_BUTTON_CLASS =
  "inline-flex px-[8px] w-auto h-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[14px] text-gray-700 transition-colors hover:bg-zinc-150 hover:text-gray-800 dark:text-zinc-200 dark:hover:bg-zinc-700/80";

function CalendarPeriodTodayNavButton({
  onToday,
  showTodayHint,
  moveToTodayLabel,
}: {
  onToday?: () => void;
  showTodayHint: boolean;
  moveToTodayLabel: string | null;
}) {
  const todayTooltipId = useId();
  const todayButtonRef = useRef<HTMLButtonElement>(null);
  const [todayTooltipVisible, setTodayTooltipVisible] = useState(false);
  const [todayTooltipPosition, setTodayTooltipPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);

  function syncTodayTooltipPosition() {
    const rect = todayButtonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setTodayTooltipPosition({
      top: rect.top,
      left: rect.left + rect.width / 2,
    });
  }

  function showTodayTooltip() {
    if (!showTodayHint || !moveToTodayLabel) return;
    syncTodayTooltipPosition();
    setTodayTooltipVisible(true);
  }

  function hideTodayTooltip() {
    setTodayTooltipVisible(false);
  }

  useEffect(() => {
    if (!todayTooltipVisible) {
      setTodayTooltipPosition(null);
      return;
    }

    function updatePosition() {
      syncTodayTooltipPosition();
    }

    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [todayTooltipVisible]);

  return (
    <>
      <div
        className="relative"
        onMouseEnter={showTodayTooltip}
        onMouseLeave={hideTodayTooltip}
      >
        <button
          ref={todayButtonRef}
          type="button"
          onClick={onToday}
          aria-describedby={showTodayHint ? todayTooltipId : undefined}
          className={CALENDAR_PERIOD_NAV_TODAY_BUTTON_CLASS}
        >
          Today
        </button>
      </div>
      {todayTooltipVisible &&
      todayTooltipPosition &&
      moveToTodayLabel &&
      typeof document !== "undefined"
        ? createPortal(
            <span
              id={todayTooltipId}
              role="tooltip"
              className={CALENDAR_PERIOD_TODAY_TOOLTIP_PORTAL_CLASS}
              style={{
                top: todayTooltipPosition.top - 6,
                left: todayTooltipPosition.left,
                transform: "translate(-50%, -100%)",
              }}
            >
              {moveToTodayLabel}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}

function CalendarPeriodNavigationCenter({
  centerLabel,
  isViewingToday = true,
  onToday,
  todayDate = null,
}: {
  centerLabel?: string;
  isViewingToday?: boolean;
  onToday?: () => void;
  todayDate?: Date | null;
}) {
  const [showTodayPopover, setShowTodayPopover] = useState(false);
  const [popoverPosition, setPopoverPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const hideTimeoutRef = useRef<number | null>(null);
  const showTodayHint = Boolean(!isViewingToday && onToday && todayDate);
  const moveToTodayLabel =
    showTodayHint && todayDate ? formatMoveToTodayLabel(todayDate) : null;

  function clearHideTimeout() {
    if (hideTimeoutRef.current !== null) {
      window.clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
  }

  function openPopover() {
    if (!centerLabel || !showTodayHint) return;
    clearHideTimeout();
    setShowTodayPopover(true);
  }

  function scheduleClosePopover() {
    clearHideTimeout();
    hideTimeoutRef.current = window.setTimeout(() => {
      setShowTodayPopover(false);
    }, 120);
  }

  useEffect(() => {
    if (!showTodayPopover || !anchorRef.current) {
      setPopoverPosition(null);
      return;
    }

    function updatePosition() {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPopoverPosition({
        top: rect.bottom + 8,
        left: rect.left + rect.width / 2,
      });
    }

    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [showTodayPopover, centerLabel]);

  useEffect(() => {
    return () => clearHideTimeout();
  }, []);

  if (centerLabel) {
    return (
      <>
        <div
          ref={anchorRef}
          className="relative"
          onMouseEnter={openPopover}
          onMouseLeave={scheduleClosePopover}
        >
          <span className="block min-w-0 truncate rounded-full px-[4px] py-1.5 text-[14px] text-gray-700 dark:text-zinc-200 cursor-pointer">
            {centerLabel}
          </span>
        </div>
        {centerLabel &&
        showTodayHint &&
        showTodayPopover &&
        popoverPosition &&
        typeof document !== "undefined"
          ? createPortal(
              <div
                className="fixed z-[120] -translate-x-1/2"
                style={{
                  top: popoverPosition.top,
                  left: popoverPosition.left,
                }}
                onMouseEnter={openPopover}
                onMouseLeave={scheduleClosePopover}
              >
                <div className="border rounded-full border-zinc-200 bg-[#fcfcfc]/90 px-2 pb-[4px] pt-[3px] shadow-lg dark:border-zinc-700 dark:bg-zinc-900/80">
           
                  <button
                    type="button"
                    onClick={() => {
                      onToday?.();
                      setShowTodayPopover(false);
                    }}
                    className="cursor-pointer rounded-full px-2 py-[2px] text-[11px] text-[#797979] transition-colors hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    {moveToTodayLabel ?? "Go to today"}
                  </button>
                </div>
              </div>,
              document.body,
            )
          : null}
      </>
    );
  }

  return (
    <CalendarPeriodTodayNavButton
      onToday={onToday}
      showTodayHint={showTodayHint}
      moveToTodayLabel={moveToTodayLabel}
    />
  );
}

export function CalendarPeriodNavigation({
  onPrevious,
  onNext,
  onToday,
  centerLabel,
  isViewingToday,
  todayDate = null,
  previousLabel = "Previous period",
  nextLabel = "Next period",
  className = "",
  enableArrowKeyNavigation = false,
}: CalendarPeriodNavigationProps) {
  useEffect(() => {
    if (!enableArrowKeyNavigation) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (isTypingTarget(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
        return;
      }

      event.preventDefault();
      if (event.key === "ArrowLeft") {
        onPrevious();
      } else {
        onNext();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enableArrowKeyNavigation, onNext, onPrevious]);

  return (
    <div
      className={`calendar-period-navigation inline-flex h-9 items-center gap-0.5 overflow-visible rounded-full z-[10]! bg-slate-100/60 px-0.5 py-px dark:bg-zinc-800/70 ${className}`.trim()}
    >
      <button
        type="button"
        aria-label={previousLabel}
        onClick={onPrevious}
        className={CALENDAR_PERIOD_NAV_ARROW_BUTTON_CLASS}
      >
        <BiChevronLeft className="size-5" />
      </button>
      <CalendarPeriodNavigationCenter
        centerLabel={centerLabel}
        isViewingToday={isViewingToday}
        onToday={onToday}
        todayDate={todayDate}
      />
      <button
        type="button"
        aria-label={nextLabel}
        onClick={onNext}
        className={CALENDAR_PERIOD_NAV_ARROW_BUTTON_CLASS}
      >
        <BiChevronRight className="size-5" />
      </button>
    </div>
  );
}
