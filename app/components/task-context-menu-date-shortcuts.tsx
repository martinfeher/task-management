"use client";

import { useId, type MouseEvent, type ReactNode } from "react";
import { CalendarPlus, Sofa, Sun, Sunrise, type LucideIcon } from "lucide-react";
import {
  TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS,
  TASK_CONTEXT_MENU_DATE_SHORTCUT_RESOLVED,
  type TaskContextMenuDateShortcutId,
} from "@/lib/task-context-menu-date-shortcut-tokens";
import { LuCalendarX2 } from "react-icons/lu";
import {
  getNextWeekendSaturdayDateKey,
  getTodayDateKey,
  getTomorrowDateKey,
} from "@/lib/task-due-date";
import {
  APP_HOVER_TOOLTIP_ABOVE_CENTER,
  APP_HOVER_TOOLTIP_ABOVE_END,
  APP_HOVER_TOOLTIP_ABOVE_START,
} from "@/lib/app-hover-tooltip-classes";
import {
  TASK_CONTEXT_MENU_COLORS,
  taskContextMenuTextColor,
} from "@/lib/task-context-menu-colors";

export type TaskContextMenuDateShortcutVariant = "full" | "compact";

type TaskContextMenuDateShortcutsProps = {
  hasDueDate?: boolean;
  variant?: TaskContextMenuDateShortcutVariant;
  onSelectDate: (dateValue: string) => void;
  onOpenCustomDatePicker: () => void;
  onClearDate?: () => void;
};

function TaskContextMenuDateShortcutIcon({
  shortcutId,
  Icon,
}: {
  shortcutId: TaskContextMenuDateShortcutId;
  Icon: LucideIcon;
}) {
  const { colorStyle, slotSizePx, iconSizePx, strokeWidth, iconClassName } =
    TASK_CONTEXT_MENU_DATE_SHORTCUT_RESOLVED[shortcutId];

  return (
    <span
      className="flex shrink-0 items-center justify-center [&_svg]:block"
      style={{ width: slotSizePx, height: slotSizePx }}
    >
      <Icon
        className={["shrink-0", iconClassName].filter(Boolean).join(" ")}
        style={{
          ...colorStyle,
          width: iconSizePx,
          height: iconSizePx,
        }}
        strokeWidth={strokeWidth}
        aria-hidden="true"
      />
    </span>
  );
}

function DateShortcutButton({
  label,
  tooltipId,
  tooltipAlign = "center",
  slotSizePx = TASK_CONTEXT_MENU_DATE_SHORTCUT_DEFAULTS.slotSizePx,
  onClick,
  children,
}: {
  label: string;
  tooltipId: string;
  tooltipAlign?: "start" | "center" | "end";
  slotSizePx?: number;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
}) {
  const tooltipPositionClass =
    tooltipAlign === "start"
      ? `${APP_HOVER_TOOLTIP_ABOVE_START} left-0 task-context-menu-tooltip-start`
      : tooltipAlign === "end"
        ? `${APP_HOVER_TOOLTIP_ABOVE_END} right-0 left-auto task-context-menu-tooltip-end`
        : APP_HOVER_TOOLTIP_ABOVE_CENTER;

  return (
    <div className="group/date-option relative cursor-pointer mx-1">
      <button
        type="button"
        aria-label={label}
        aria-describedby={tooltipId}
        className="tcm-context-menu-icon-hit flex cursor-pointer items-center justify-center rounded-full transition-colors"
        onClick={onClick}
      >
        <span
          className="flex shrink-0 items-center justify-center"
          style={{ width: slotSizePx, height: slotSizePx }}
        >
          {children}
        </span>
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`add-task-date-tooltip pointer-events-none absolute bottom-[calc(100%+6px)] z-50 whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium ${tooltipPositionClass}`}
      >
        {label}
      </span>
    </div>
  );
}

export function TaskContextMenuDateShortcuts({
  hasDueDate = false,
  variant = "full",
  onSelectDate,
  onOpenCustomDatePicker,
  onClearDate,
}: TaskContextMenuDateShortcutsProps) {
  const tooltipBaseId = useId();

  const customSlotSizePx =
    TASK_CONTEXT_MENU_DATE_SHORTCUT_RESOLVED.custom.slotSizePx;

  const todayButton = (
    <DateShortcutButton
      label="Today"
      tooltipId={`${tooltipBaseId}-today`}
      tooltipAlign="start"
      onClick={(event) => {
        event.stopPropagation();
        onSelectDate(getTodayDateKey());
      }}
    >
      <TaskContextMenuDateShortcutIcon shortcutId="today" Icon={Sun} />
    </DateShortcutButton>
  );

  const tomorrowButton = (
    <DateShortcutButton
      label="Tomorrow"
      tooltipId={`${tooltipBaseId}-tomorrow`}
      onClick={(event) => {
        event.stopPropagation();
        onSelectDate(getTomorrowDateKey());
      }}
    >
      <TaskContextMenuDateShortcutIcon shortcutId="tomorrow" Icon={Sunrise} />
    </DateShortcutButton>
  );

  const nextWeekendButton = (
    <DateShortcutButton
      label="Weekend"
      tooltipId={`${tooltipBaseId}-next-weekend`}
      onClick={(event) => {
        event.stopPropagation();
        onSelectDate(getNextWeekendSaturdayDateKey());
      }}
    >
      <TaskContextMenuDateShortcutIcon shortcutId="weekend" Icon={Sofa} />
    </DateShortcutButton>
  );

  const customDateButton = (
    <DateShortcutButton
      label="Custom date"
      tooltipId={`${tooltipBaseId}-custom-date`}
      tooltipAlign="end"
      slotSizePx={customSlotSizePx}
      onClick={(event) => {
        event.stopPropagation();
        onOpenCustomDatePicker();
      }}
    >
      <TaskContextMenuDateShortcutIcon shortcutId="custom" Icon={CalendarPlus} />
    </DateShortcutButton>
  );

  return (
    <div className="overflow-visible px-3 pt-[6px]">
      <div className="flex items-center justify-between">
        <div
          className="text-[11px] mt-[2px] font-medium dark:text-zinc-500"
          style={taskContextMenuTextColor("icon350")}
        >
          Due date
        </div>
        {hasDueDate ? (
          <div className="group relative cursor-pointer">
            <button
              type="button"
              aria-label="Clear date"
              aria-describedby={`${tooltipBaseId}-clear-date`}
              className="tcm-clear-date flex gap-1 pr-[6px] cursor-pointer text-[11px] font-medium transition-colors dark:hover:text-zinc-300"
              style={{
                color: TASK_CONTEXT_MENU_COLORS.clearDate,
                ["--tcm-clear-date" as string]: TASK_CONTEXT_MENU_COLORS.clearDate,
                ["--tcm-clear-date-hover" as string]:
                  TASK_CONTEXT_MENU_COLORS.icon500,
              }}
              onClick={(event) => {
                event.stopPropagation();
                onClearDate?.();
              }}
            >
              Clear{" "}
              <LuCalendarX2
                className="tcm-icon mt-[3px] size-[10px]"
                style={{ color: "inherit" }}
              />
            </button>
            <span
              id={`${tooltipBaseId}-clear-date`}
              role="tooltip"
              className={`add-task-date-tooltip ${APP_HOVER_TOOLTIP_ABOVE_END} pointer-events-none absolute bottom-[calc(100%+6px)] right-0 left-auto z-50 whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium task-context-menu-tooltip-end`}
            >
              Clear date
            </span>
          </div>
        ) : null}
      </div>
      <div className="flex min-h-8 items-center justify-between overflow-visible">
        {variant === "full" ? (
          <>
            {todayButton}
            {tomorrowButton}
            {nextWeekendButton}
            {customDateButton}
          </>
        ) : (
          <>
            {customDateButton}
            {todayButton}
            {tomorrowButton}
          </>
        )}
      </div>
    </div>
  );
}
