"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  bindCalendarTaskDrag,
  CALENDAR_TASK_DRAG_TYPOGRAPHY_CLASS,
  CALENDAR_TASK_POST_DROP_HOVER_FONT_CLASS,
  getCalendarTaskDisplayDateKey,
  isCalendarTaskDragOccurrence,
  type CalendarTaskDragEndPayload,
  type CalendarTaskDragState,
} from "@/lib/calendar-task-drag";
import {
  tryPromptRecurringDueTimeChange,
  type CalendarRecurringScheduleChangeRequest,
} from "@/lib/calendar-recurring-schedule-change";
import type { CalendarDropSlot } from "@/lib/calendar-time-grid";
import {
  CALENDAR_HOUR_START,
  CALENDAR_TIME_SLOT_MINUTES,
  formatCalendarSlotTimeLabel,
  getMinutesFromCalendarGridY,
  getTopForCalendarMinutes,
} from "@/lib/calendar-time-grid";
import type { CalendarTimedTaskOverlapLayoutEntry } from "@/lib/calendar-timed-task-overlap-layout";
import {
  normalizeDueTimeMinutes,
  normalizeDueTimeZone,
  type TaskDueTime,
} from "@/lib/task-due-time";
import { calendarTaskItemClassName, calendarTaskTimeRangeClassName, CALENDAR_OVERLAP_SHORTER_TASK_BACKGROUND_OPACITY, CALENDAR_TASK_FONT_CLASS, CALENDAR_TASK_TIMED_COLUMN_INSET_CLASS, getCalendarTaskItemStyle, getCalendarTaskPastStyleOptions } from "@/lib/calendar-layout";
import { useCalendarTaskDefaultColor } from "@/lib/calendar-task-default-color-settings";
import { parseRecurrenceRule } from "@/lib/task-recurrence";
import { useCalendarRecurringScheduleChange } from "./calendar-recurring-schedule-change-context";
import {
  getTaskPreviewDescriptionLines,
  useCalendarTaskDragPreview,
  useCalendarTaskHoverPreview,
  useCalendarTaskInlinePreviewDetails,
  useHideCalendarTaskHoverPreview,
} from "./calendar-task-hover-preview";
import { useRecordCalendarTaskMove } from "./calendar-task-move-undo";
import {
  CALENDAR_TASK_ID_DATA_ATTR,
  useCalendarTaskColorMenu,
} from "./calendar-task-color-menu";
import { BiRevision } from "react-icons/bi";
import { CalendarTaskPriorityFlag } from "./calendar-task-title";
import {
  CalendarTaskImageThumbs,
  getCalendarTimedTaskImageThumbLayout,
} from "./calendar-task-image-thumbs";
import { TaskCompletionCheckbox } from "./task-completion-checkbox";
import type { TaskListItem } from "./todo-app";
import { formatDueTimeRangeForDisplay } from "@/lib/display-time-format";
import type { TimeFormatPreference } from "@/lib/time-format-preference";
import { useTimeFormatPreference } from "@/lib/time-format-settings";
import { taskDetailsHasContent } from "@/lib/task-details-content";

export const CALENDAR_MIN_DURATION_MINUTES = 15;
export const CALENDAR_TASK_CONTENT_PADDING_PX = 5;
export const CALENDAR_DAY_VIEW_CONTENT_PADDING_PX = 12;
export const CALENDAR_DAY_VIEW_CONTENT_PADDING_LEFT_PX =
  CALENDAR_DAY_VIEW_CONTENT_PADDING_PX + 5;
/** Day view: timed blocks at or below this duration use 12px left inset. */
export const CALENDAR_DAY_VIEW_SHORT_TASK_MAX_DURATION_MINUTES = 45;
export const CALENDAR_TASK_HORIZONTAL_PADDING_START_PX = 7;
export const CALENDAR_TASK_HORIZONTAL_PADDING_END_PX = 6;
export const CALENDAR_TASK_GRID_EXTRA_PADDING_START_PX = 4;
export const CALENDAR_TASK_CONTENT_PADDING_LEFT = `var(--calendar-task-content-padding-start, ${CALENDAR_TASK_HORIZONTAL_PADDING_START_PX}px)`;
export const CALENDAR_TASK_INNER_RADIUS_PX = 10;
export const CALENDAR_DAY_VIEW_TASK_INNER_RADIUS_PX = 22;
export const CALENDAR_DAY_VIEW_BLOCK_RADIUS_SHORT_PX = 10;
export const CALENDAR_DAY_VIEW_BLOCK_RADIUS_MEDIUM_PX = 14;
export const CALENDAR_TASK_OUTER_RADIUS_PX = 10;
export const CALENDAR_TASK_DRAG_RADIUS_INCREASE_PX = 2;
export const CALENDAR_TASK_OUTER_RADIUS_DRAG_PX =
  CALENDAR_TASK_OUTER_RADIUS_PX + CALENDAR_TASK_DRAG_RADIUS_INCREASE_PX;
export const CALENDAR_TASK_TIME_ROW_HEIGHT_PX = 14;
export const CALENDAR_TASK_TITLE_LINE_HEIGHT_PX = 16;
export const CALENDAR_TASK_MIN_HEIGHT_FOR_TIME_PX = 27;
export const CALENDAR_TASK_TWO_LINE_MIN_HEIGHT_PX =
  CALENDAR_TASK_TITLE_LINE_HEIGHT_PX + CALENDAR_TASK_TIME_ROW_HEIGHT_PX;
const RESIZE_HANDLE_PX = CALENDAR_TASK_CONTENT_PADDING_PX;
const CALENDAR_DAY_VIEW_DETAILS_MAX_LINES = 2;
const CALENDAR_DAY_VIEW_THUMB_ROW_GAP_PX = 6;

/** Minimum block height before day view uses its larger inset padding. */
export function getCalendarDayViewMinHeightForFullPaddingPx() {
  return (
    CALENDAR_DAY_VIEW_CONTENT_PADDING_PX * 2 +
    CALENDAR_TASK_TITLE_LINE_HEIGHT_PX
  );
}

/** Day view: timed block corner radius from scheduled duration (minutes). */
export function getCalendarDayViewTaskBlockRadiusPx(durationMinutes: number) {
  if (durationMinutes <= 30) {
    return CALENDAR_DAY_VIEW_BLOCK_RADIUS_SHORT_PX;
  }
  if (durationMinutes <= 60) {
    return CALENDAR_DAY_VIEW_BLOCK_RADIUS_MEDIUM_PX;
  }
  return CALENDAR_DAY_VIEW_TASK_INNER_RADIUS_PX;
}

export function getCalendarDayViewTaskBlockRadiusStyle(
  durationMinutes: number,
): CSSProperties {
  const blockRadius = getCalendarDayViewTaskBlockRadiusPx(durationMinutes);
  const blockRadiusDrag = blockRadius + CALENDAR_TASK_DRAG_RADIUS_INCREASE_PX;
  return {
    ["--calendar-task-block-radius" as string]: `${blockRadius}px`,
    ["--calendar-task-block-radius-drag" as string]: `${blockRadiusDrag}px`,
    ["--calendar-task-block-inner-radius" as string]: `${blockRadius}px`,
    ["--calendar-task-block-inner-radius-drag" as string]: `${blockRadiusDrag}px`,
  };
}

/** Short day-view blocks use week-view padding so the title still fits. */
export function getCalendarDayViewContentPaddingPx(blockHeight: number) {
  return blockHeight >= getCalendarDayViewMinHeightForFullPaddingPx()
    ? CALENDAR_DAY_VIEW_CONTENT_PADDING_PX
    : CALENDAR_TASK_CONTENT_PADDING_PX;
}

export function getCalendarDayViewContentPaddingLeftPx(
  blockHeight: number,
  durationMinutes?: number,
) {
  if (
    durationMinutes !== undefined &&
    durationMinutes <= CALENDAR_DAY_VIEW_SHORT_TASK_MAX_DURATION_MINUTES
  ) {
    return CALENDAR_DAY_VIEW_CONTENT_PADDING_PX;
  }
  return getCalendarDayViewContentPaddingPx(blockHeight) ===
    CALENDAR_DAY_VIEW_CONTENT_PADDING_PX
    ? CALENDAR_DAY_VIEW_CONTENT_PADDING_LEFT_PX
    : CALENDAR_TASK_HORIZONTAL_PADDING_START_PX;
}

export function getCalendarTimedTaskBlockContentPadding({
  height,
  showInlineDetailsPreview = false,
  canResize = true,
  durationMinutes,
}: {
  height: number;
  showInlineDetailsPreview?: boolean;
  canResize?: boolean;
  durationMinutes?: number;
}) {
  const dayViewContentPadding = showInlineDetailsPreview
    ? getCalendarDayViewContentPaddingPx(height)
    : null;
  const resizeHandleHeightPx = dayViewContentPadding ?? RESIZE_HANDLE_PX;
  const contentPaddingTop = canResize
    ? resizeHandleHeightPx
    : dayViewContentPadding ?? CALENDAR_TASK_CONTENT_PADDING_PX;
  const contentPaddingBottom = canResize
    ? resizeHandleHeightPx
    : dayViewContentPadding ?? CALENDAR_TASK_CONTENT_PADDING_PX;
  const contentPaddingLeft:
    | number
    | typeof CALENDAR_TASK_CONTENT_PADDING_LEFT =
    dayViewContentPadding !== null
      ? getCalendarDayViewContentPaddingLeftPx(height, durationMinutes)
      : CALENDAR_TASK_CONTENT_PADDING_LEFT;
  const contentPaddingRight =
    dayViewContentPadding ?? CALENDAR_TASK_HORIZONTAL_PADDING_END_PX;

  if (
    showInlineDetailsPreview &&
    durationMinutes !== undefined &&
    durationMinutes >= 30 &&
    canResize
  ) {
    const cappedHandlePx = Math.min(
      resizeHandleHeightPx,
      Math.max(3, Math.floor(height * 0.15)),
    );
    return {
      contentPaddingTop: cappedHandlePx,
      contentPaddingBottom: cappedHandlePx,
      contentPaddingLeft,
      contentPaddingRight,
    };
  }

  return {
    contentPaddingTop,
    contentPaddingBottom,
    contentPaddingLeft,
    contentPaddingRight,
  };
}

export function getCalendarTaskContentLayout(availableHeight: number) {
  const lineCapacity = Math.max(
    0,
    Math.floor(availableHeight / CALENDAR_TASK_TITLE_LINE_HEIGHT_PX),
  );
  const showTime = lineCapacity >= 2;
  const expandedLayout = lineCapacity > 3;

  let titleMaxLines = 1;
  if (expandedLayout) {
    titleMaxLines = showTime ? lineCapacity - 1 : lineCapacity;
  } else if (showTime) {
    titleMaxLines = lineCapacity - 1;
  } else {
    titleMaxLines = Math.min(2, Math.max(1, lineCapacity));
  }

  return {
    lineCapacity,
    showTime,
    expandedLayout,
    titleMaxLines: Math.max(1, titleMaxLines),
  };
}

/** Day view: reserve vertical space for details text inside the task block. */
export function getCalendarDayViewTaskContentLayout(
  availableHeight: number,
  thumbRowLineCost = 0,
) {
  const base = getCalendarTaskContentLayout(availableHeight);
  const timeLines = base.showTime ? 1 : 0;
  const titleMaxLines = 1;
  const detailsMaxLines = Math.min(
    CALENDAR_DAY_VIEW_DETAILS_MAX_LINES,
    Math.max(
      0,
      base.lineCapacity - titleMaxLines - timeLines - thumbRowLineCost,
    ),
  );

  return {
    ...base,
    titleMaxLines,
    detailsMaxLines,
  };
}

export function getCalendarDayViewThumbRowLineCost(thumbReservedPx: number) {
  return Math.ceil(thumbReservedPx / CALENDAR_TASK_TITLE_LINE_HEIGHT_PX);
}

export function isCalendarTimedTaskCompactSingleLine(
  availableHeight: number,
) {
  const { showTime, titleMaxLines } = getCalendarTaskContentLayout(availableHeight);
  return !showTime && titleMaxLines === 1;
}

export function getCalendarTaskDragPreviewTop({
  baseTop,
  isDraggingTask,
  sourceTimeMinutes,
  dropDateKey,
  dropTimeMinutes,
  dayDateKey,
  hourStart,
  hourHeightPx,
  gridTopOffsetPx = 0,
}: {
  baseTop: number;
  isDraggingTask: boolean;
  sourceTimeMinutes: number | null;
  dropDateKey: string | null | undefined;
  dropTimeMinutes: number | null | undefined;
  dayDateKey: string;
  hourStart: number;
  hourHeightPx: number;
  gridTopOffsetPx?: number;
}) {
  if (
    !isDraggingTask ||
    dropDateKey !== dayDateKey ||
    dropTimeMinutes == null
  ) {
    return baseTop;
  }

  if (sourceTimeMinutes !== null && dropTimeMinutes === sourceTimeMinutes) {
    return baseTop;
  }

  return getTopForCalendarMinutes(
    dropTimeMinutes,
    hourStart,
    hourHeightPx,
    gridTopOffsetPx,
  );
}

function getCalendarTaskTitleClampStyle(titleMaxLines: number): CSSProperties {
  return {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: titleMaxLines,
    overflow: "hidden",
    textOverflow: "ellipsis",
    wordBreak: "break-word",
  };
}

function getCalendarTaskTitleClassName(
  titleMaxLines: number,
  reserveInlineTimeSpace = false,
  compactSingleLine = false,
) {
  const isSingleLine = titleMaxLines === 1;
  return `calendar-task-title min-w-0 font-medium${
    isSingleLine ? " leading-none" : " leading-tight"
  }${
    isSingleLine
      ? reserveInlineTimeSpace
        ? " calendar-task-title--single-line block min-w-0 flex-1 truncate"
        : compactSingleLine
          ? " calendar-task-title--single-line calendar-task-title--compact block min-w-0 whitespace-nowrap"
          : " calendar-task-title--single-line block w-full truncate"
      : ""
  }`;
}

function CalendarTaskTimedTitleSection({
  title,
  timeLabel,
  timeClassName,
  titleMaxLines,
  showTimeBelow,
  priority = null,
  recurrenceRule = null,
  compactSingleLine = false,
  detailsLines = [],
  stabilizeTimeLayout = false,
  isDayView = false,
  disallowInlineTaskTime = false,
}: {
  title: string;
  timeLabel: string;
  timeClassName: string;
  titleMaxLines: number;
  showTimeBelow: boolean;
  priority?: number | null;
  recurrenceRule?: string | null;
  compactSingleLine?: boolean;
  detailsLines?: string[];
  stabilizeTimeLayout?: boolean;
  isDayView?: boolean;
  /** Week / weeks grid: never show time beside the title; use the line below only. */
  disallowInlineTaskTime?: boolean;
}) {
  const repeats = Boolean(parseRecurrenceRule(recurrenceRule));
  const rowRef = useRef<HTMLSpanElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [showInlineTime, setShowInlineTime] = useState(false);
  const hasDetails = detailsLines.length > 0;
  const pinTimeBelow = showTimeBelow || hasDetails;
  const canTryInlineTime = !pinTimeBelow && timeLabel.length > 0;
  const forceInlineTime =
    !disallowInlineTaskTime && compactSingleLine && canTryInlineTime;

  const updateInlineTimeVisibility = useCallback(() => {
    if (disallowInlineTaskTime || stabilizeTimeLayout) {
      return;
    }

    if (!canTryInlineTime) {
      setShowInlineTime(false);
      return;
    }

    const row = rowRef.current;
    const measure = measureRef.current;
    if (!row || !measure) return;

    setShowInlineTime(measure.offsetWidth <= row.clientWidth);
  }, [
    canTryInlineTime,
    disallowInlineTaskTime,
    repeats,
    stabilizeTimeLayout,
    title,
    timeLabel,
    priority,
  ]);

  useLayoutEffect(() => {
    if (disallowInlineTaskTime || stabilizeTimeLayout) {
      return;
    }

    updateInlineTimeVisibility();

    const row = rowRef.current;
    if (!row) return;

    const observer = new ResizeObserver(() => {
      updateInlineTimeVisibility();
    });
    observer.observe(row);
    return () => observer.disconnect();
  }, [disallowInlineTaskTime, stabilizeTimeLayout, updateInlineTimeVisibility]);

  const inlineTimeVisible =
    !disallowInlineTaskTime &&
    (forceInlineTime ||
      (canTryInlineTime &&
        (stabilizeTimeLayout && compactSingleLine ? true : showInlineTime)));
  const isSingleLineRow =
    !pinTimeBelow && (titleMaxLines === 1 || compactSingleLine);

  return (
    <div
      className={`flex min-w-0 flex-1 mr-[2px] flex-col justify-start overflow-hidden${
        isSingleLineRow ? "" : " mb-px"
      }`}
    >
      <span
        ref={rowRef}
        className={`relative flex min-w-0 gap-0.5 ${
          isSingleLineRow || inlineTimeVisible ? "items-center" : "items-start"
        }`}
      >
        <span
          className={`${getCalendarTaskTitleClassName(
            titleMaxLines,
            inlineTimeVisible,
            compactSingleLine,
          )}${titleMaxLines > 1 || inlineTimeVisible ? " min-w-0 flex-1" : compactSingleLine ? " min-w-0 flex-1" : ""}`}
          style={getCalendarTaskTitleStyle(titleMaxLines)}
        >
          {title}
        </span>
        {repeats ? (
          <BiRevision
            className="ml-[20px] size-3 shrink-0 text-[#b3b3c5]"
            aria-label="Repeats"
          />
        ) : null}
        {inlineTimeVisible ? (
          <span className={`ml-1 max-w-[46%] truncate ${timeClassName}`}>
            {timeLabel}
          </span>
        ) : null}
        <CalendarTaskPriorityFlag priority={priority} />
        {canTryInlineTime ? (
          <span
            ref={measureRef}
            className={`pointer-events-none absolute top-0 left-0 flex max-w-none items-center gap-0.5 whitespace-nowrap opacity-0 ${CALENDAR_TASK_FONT_CLASS}`}
            aria-hidden
          >
            <span className="calendar-task-title font-medium leading-tight">
              {title}
            </span>
            {repeats ? (
              <BiRevision
                className="ml-[30px] size-3 shrink-0 text-[#b3b3c5]"
                aria-hidden="true"
              />
            ) : null}
            <span className={`ml-0.5 ${timeClassName}`}>{timeLabel}</span>
            <CalendarTaskPriorityFlag priority={priority} />
          </span>
        ) : null}
      </span>
      {pinTimeBelow && timeLabel.length > 0 ? (
        <span
          className={`${isDayView ? "mt-[4px]" : "mt-[2px]"} truncate ${timeClassName}`}
        > 
          {timeLabel}
        </span>
      ) : null}
      {detailsLines.length > 0 ? (
        <div className="mt-1.5 ml-2 flex min-h-0 flex-col gap-0.5 overflow-hidden">
          {detailsLines.map((line, index) => (
            <p
              key={`${index}-${line.slice(0, 24)}`}
              className="calendar-task-block-details line-clamp-1 shrink overflow-hidden text-[13px] leading-4 text-[#899EB9 121 131)]!"
            >
              {line}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function getCalendarTaskTitleStyle(
  titleMaxLines: number,
): CSSProperties | undefined {
  if (titleMaxLines === 1) return undefined;
  return getCalendarTaskTitleClampStyle(titleMaxLines);
}

export function CalendarTaskDropPreview({
  top,
  height,
  taskName,
  startMinutes,
  durationMinutes,
  priority = null,
  calendarColor = null,
  completed = false,
  taskId = "calendar-task-preview",
  variant = "drop",
  imageSrcs = null,
  showInlineDetailsPreview = false,
  isNote = false,
  disallowInlineTaskTime = false,
}: {
  top: number;
  height: number;
  taskName: string;
  startMinutes?: number;
  durationMinutes?: number;
  priority?: number | null;
  calendarColor?: string | null;
  completed?: boolean;
  taskId?: string;
  variant?: "drop" | "source";
  imageSrcs?: string[] | null;
  showInlineDetailsPreview?: boolean;
  isNote?: boolean;
  disallowInlineTaskTime?: boolean;
}) {
  const { defaultColor: calendarTaskDefaultColor } =
    useCalendarTaskDefaultColor();
  const { timeFormatPreference } = useTimeFormatPreference();
  const [dragSizeExpanded, setDragSizeExpanded] = useState(false);
  const {
    contentPaddingTop,
    contentPaddingBottom,
    contentPaddingLeft,
    contentPaddingRight,
  } = getCalendarTimedTaskBlockContentPadding({
    height,
    showInlineDetailsPreview,
    canResize: false,
    durationMinutes,
  });
  const availableHeight = height - contentPaddingTop - contentPaddingBottom;
  const { showTime, titleMaxLines } =
    getCalendarTaskContentLayout(availableHeight);
  const timeLabelForPreview =
    startMinutes !== undefined && durationMinutes !== undefined
      ? formatCalendarTaskTimeRange(
          startMinutes,
          durationMinutes,
          timeFormatPreference,
        )
      : "";
  const showTimeBelow = showTime && timeLabelForPreview.length > 0;
  const isSingleLineOnly = isCalendarTimedTaskCompactSingleLine(availableHeight);
  const imageThumbLayout =
    imageSrcs && imageSrcs.length > 0
      ? getCalendarTimedTaskImageThumbLayout(availableHeight)
      : null;
  const thumbReservedPx = imageThumbLayout
    ? imageThumbLayout.thumbSizePx + CALENDAR_DAY_VIEW_THUMB_ROW_GAP_PX
    : 0;
  const titleMaxLinesAdjusted =
    imageThumbLayout && titleMaxLines > 1
      ? Math.max(1, titleMaxLines - 1)
      : titleMaxLines;
  const previewClassName =
    variant === "source"
      ? "calendar-task-drag-source-placeholder"
      : "calendar-task-drop-preview";
  const horizontalInsetClass = CALENDAR_TASK_TIMED_COLUMN_INSET_CLASS;
  const taskItemStyle = getCalendarTaskItemStyle(
    priority,
    calendarColor,
    calendarTaskDefaultColor,
  );
  const dayViewRadiusStyle =
    showInlineDetailsPreview && durationMinutes !== undefined
      ? getCalendarDayViewTaskBlockRadiusStyle(durationMinutes)
      : null;

  useLayoutEffect(() => {
    setDragSizeExpanded(false);
    const frame = requestAnimationFrame(() => {
      setDragSizeExpanded(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      aria-hidden="true"
      style={{
        ["--calendar-task-block-top" as string]: `${top}px`,
        ["--calendar-task-block-height" as string]: `${height}px`,
        ...taskItemStyle,
        ...dayViewRadiusStyle,
        ...(variant === "source" ? { backgroundColor: "transparent" } : null),
      }}
      className={`${previewClassName} pointer-events-none absolute ${horizontalInsetClass} rounded-[12px] select-none ${calendarTaskItemClassName()} ${
        dragSizeExpanded ? "calendar-task-drag-size-expanded" : ""
      }`}
    >
      <div
        className={`flex h-full flex-col overflow-hidden rounded-[inherit] ${
          isSingleLineOnly ? "justify-center" : "justify-start"
        } text-left leading-tight ${CALENDAR_TASK_FONT_CLASS}`}
        style={{
          paddingTop: contentPaddingTop,
          paddingBottom: contentPaddingBottom,
          paddingLeft: contentPaddingLeft,
          paddingRight: contentPaddingRight,
        }}
      >
        <div
          className={`relative flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden ${
            isSingleLineOnly ? "shrink-0" : ""
          }`}
        >
          <div
            className={`flex min-h-0 w-full shrink-0 gap-1 ${
              isSingleLineOnly
                ? "calendar-task-row--single-line items-center"
                : "min-w-0 items-start"
            }`}
            style={
              imageThumbLayout ? { paddingBottom: thumbReservedPx } : undefined
            }
          >
            <CalendarTaskTimedTitleSection
              title={taskName}
              timeLabel={timeLabelForPreview}
              timeClassName={calendarTaskTimeRangeClassName()}
              titleMaxLines={titleMaxLinesAdjusted}
              showTimeBelow={showTimeBelow}
              priority={priority}
              compactSingleLine={isSingleLineOnly}
              stabilizeTimeLayout={!disallowInlineTaskTime}
              isDayView={showInlineDetailsPreview}
              disallowInlineTaskTime={disallowInlineTaskTime}
            />
            {!isNote ? (
              <div className="pointer-events-none shrink-0" aria-hidden>
                <TaskCompletionCheckbox
                  variant="box"
                  checkKey={taskId}
                  checked={completed}
                  className={
                    isSingleLineOnly
                      ? "calendar-task-checkbox"
                      : "calendar-task-checkbox mt-px"
                  }
                  onChange={() => {}}
                  aria-label={`Mark ${taskName} complete`}
                />
              </div>
            ) : null}
          </div>
          {imageThumbLayout ? (
            <CalendarTaskImageThumbs
              srcs={imageSrcs ?? []}
              thumbSizePx={imageThumbLayout.thumbSizePx}
              maxVisible={imageThumbLayout.maxVisible}
              className="absolute bottom-0 left-0 min-w-0"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function CalendarTaskDragSourcePlaceholder({
  top,
  height,
  taskName,
  startMinutes,
  durationMinutes,
  priority = null,
  calendarColor = null,
  completed = false,
  taskId,
  imageSrcs = null,
  showInlineDetailsPreview = false,
  isNote = false,
  disallowInlineTaskTime = false,
}: {
  top: number;
  height: number;
  taskName: string;
  startMinutes: number;
  durationMinutes: number;
  priority?: number | null;
  calendarColor?: string | null;
  completed?: boolean;
  taskId?: string;
  imageSrcs?: string[] | null;
  showInlineDetailsPreview?: boolean;
  isNote?: boolean;
  disallowInlineTaskTime?: boolean;
}) {
  return (
    <CalendarTaskDropPreview
      variant="source"
      top={top}
      height={height}
      taskName={taskName}
      startMinutes={startMinutes}
      durationMinutes={durationMinutes}
      priority={priority}
      calendarColor={calendarColor}
      completed={completed}
      taskId={taskId}
      imageSrcs={imageSrcs}
      showInlineDetailsPreview={showInlineDetailsPreview}
      isNote={isNote}
      disallowInlineTaskTime={disallowInlineTaskTime}
    />
  );
}

export function CalendarTaskCompletionCheckbox({
  task,
  onToggleTask,
  onRequestCalendarTaskComplete,
  occurrenceDateKey,
  isCompleting = false,
  isCheckAnimating = false,
  className = "calendar-task-checkbox mt-px",
}: {
  task: TaskListItem;
  onToggleTask?: (taskId: string) => void;
  onRequestCalendarTaskComplete?: import("@/lib/calendar-recurring-occurrence-action").CalendarRecurringOccurrenceActionRequest;
  occurrenceDateKey?: string;
  isCompleting?: boolean;
  isCheckAnimating?: boolean;
  className?: string;
}) {
  const hideHoverPreview = useHideCalendarTaskHoverPreview();
  const checkboxAnchorRef = useRef<HTMLDivElement>(null);

  if (!onToggleTask || task.isNote) return null;

  return (
    <div
      ref={checkboxAnchorRef}
      className="shrink-0"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <TaskCompletionCheckbox
        variant="box"
        checkKey={task.id}
        animateCheck={isCheckAnimating}
        checked={task.completed || isCheckAnimating || isCompleting}
        className={className}
        onChange={
          isCompleting
            ? () => {}
            : () => {
                if (!task.completed) {
                  hideHoverPreview?.();
                }
                if (
                  !task.completed &&
                  onRequestCalendarTaskComplete &&
                  occurrenceDateKey &&
                  parseRecurrenceRule(task.recurrenceRule)
                ) {
                  const anchor = checkboxAnchorRef.current;
                  if (anchor) {
                    onRequestCalendarTaskComplete(
                      task,
                      occurrenceDateKey,
                      anchor,
                    );
                    return;
                  }
                }
                onToggleTask(task.id);
              }
        }
        onClick={(event) => event.stopPropagation()}
        aria-label={
          isCompleting
            ? `${task.name} completed`
            : `Mark ${task.name} complete`
        }
      />
    </div>
  );
}

type CalendarTimedTaskContentProps = {
  task: TaskListItem;
  startMinutes: number;
  durationMinutes: number;
  height: number;
  contentPaddingTop: number;
  contentPaddingBottom: number;
  onToggleTask?: (taskId: string) => void;
  onRequestCalendarTaskComplete?: import("@/lib/calendar-recurring-occurrence-action").CalendarRecurringOccurrenceActionRequest;
  occurrenceDateKey?: string;
  isCompleting?: boolean;
  isCheckAnimating?: boolean;
  hideImageThumbs?: boolean;
  showInlineDetailsPreview?: boolean;
  stabilizeTimeLayout?: boolean;
  disallowInlineTaskTime?: boolean;
};

export function CalendarTimedTaskContent({
  task,
  startMinutes,
  durationMinutes,
  height,
  contentPaddingTop,
  contentPaddingBottom,
  onToggleTask,
  onRequestCalendarTaskComplete,
  occurrenceDateKey,
  isCompleting = false,
  isCheckAnimating = false,
  hideImageThumbs = false,
  showInlineDetailsPreview = false,
  stabilizeTimeLayout = false,
  disallowInlineTaskTime = false,
}: CalendarTimedTaskContentProps) {
  const { timeFormatPreference } = useTimeFormatPreference();
  const availableHeight = height - contentPaddingTop - contentPaddingBottom;
  const isSingleLineOnly = isCalendarTimedTaskCompactSingleLine(availableHeight);
  const timeLabel = formatCalendarTaskTimeRange(
    startMinutes,
    durationMinutes,
    timeFormatPreference,
  );
  const isRecurring = Boolean(parseRecurrenceRule(task.recurrenceRule));
  const timeClassName = calendarTaskTimeRangeClassName(
    isRecurring ? "calendar-task-time-text--recurring" : "",
  );
  const imageThumbLayout =
    !hideImageThumbs && task.imageSrcs && task.imageSrcs.length > 0
      ? getCalendarTimedTaskImageThumbLayout(availableHeight)
      : null;
  const thumbReservedPx = imageThumbLayout
    ? imageThumbLayout.thumbSizePx + CALENDAR_DAY_VIEW_THUMB_ROW_GAP_PX
    : 0;
  const thumbRowLineCost =
    showInlineDetailsPreview && imageThumbLayout
      ? getCalendarDayViewThumbRowLineCost(thumbReservedPx)
      : 0;
  const textLayoutHeight = availableHeight;
  const defaultLayout = getCalendarTaskContentLayout(textLayoutHeight);
  const dayViewLayout = showInlineDetailsPreview
    ? getCalendarDayViewTaskContentLayout(textLayoutHeight, thumbRowLineCost)
    : null;
  const showTime = dayViewLayout?.showTime ?? defaultLayout.showTime;
  const titleMaxLines =
    dayViewLayout?.titleMaxLines ?? defaultLayout.titleMaxLines;
  const detailsMaxLines = Math.min(
    CALENDAR_DAY_VIEW_DETAILS_MAX_LINES,
    dayViewLayout?.detailsMaxLines ?? 0,
  );
  const resolvedDetails = useCalendarTaskInlinePreviewDetails(
    task,
    showInlineDetailsPreview && detailsMaxLines > 0,
  );
  const descriptionLines =
    detailsMaxLines > 0 && taskDetailsHasContent(resolvedDetails)
      ? getTaskPreviewDescriptionLines(
          resolvedDetails,
          task.name,
          detailsMaxLines,
        )
      : [];
  const titleMaxLinesAdjusted =
    imageThumbLayout && titleMaxLines > 1
      ? Math.max(1, titleMaxLines - 1)
      : titleMaxLines;
  const showTimeBelow =
    showTime &&
    (!showInlineDetailsPreview ||
      detailsMaxLines > 0 ||
      descriptionLines.length > 0);

  return (
    <div
      className={`relative flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden ${
        isSingleLineOnly ? "shrink-0" : ""
      }`}
    >
      <div
        className={`flex min-h-0 w-full shrink-0 gap-1 ${
          isSingleLineOnly
            ? "calendar-task-row--single-line items-center"
            : "min-w-0 items-start"
        }`}
        style={
          imageThumbLayout && showInlineDetailsPreview
            ? { paddingBottom: thumbReservedPx }
            : undefined
        }
      >
        <CalendarTaskTimedTitleSection
          title={task.name}
          timeLabel={timeLabel}
          timeClassName={timeClassName}
          titleMaxLines={titleMaxLinesAdjusted}
          showTimeBelow={showTimeBelow}
          priority={task.priority}
          recurrenceRule={task.recurrenceRule}
          compactSingleLine={isSingleLineOnly}
          stabilizeTimeLayout={stabilizeTimeLayout}
          detailsLines={
            showInlineDetailsPreview ? descriptionLines : []
          }
          isDayView={showInlineDetailsPreview}
          disallowInlineTaskTime={disallowInlineTaskTime}
        />
        <CalendarTaskCompletionCheckbox
          task={task}
          onToggleTask={onToggleTask}
          onRequestCalendarTaskComplete={onRequestCalendarTaskComplete}
          occurrenceDateKey={occurrenceDateKey}
          isCompleting={isCompleting}
          isCheckAnimating={isCheckAnimating}
          className={
            isSingleLineOnly
              ? "calendar-task-checkbox"
              : "calendar-task-checkbox mt-px"
          }
        />
      </div>
      {imageThumbLayout ? (
        <CalendarTaskImageThumbs
          srcs={task.imageSrcs ?? []}
          thumbSizePx={imageThumbLayout.thumbSizePx}
          maxVisible={imageThumbLayout.maxVisible}
          className="absolute bottom-0 left-0 min-w-0"
        />
      ) : null}
    </div>
  );
}

export type CalendarTaskResizePreview = {
  taskId: string;
  /** Recurring tasks: only this occurrence picks up the resize preview. */
  sourceDateKey?: string;
  dueTimeMinutes: number;
  dueDurationMinutes: number;
};

export function getDefaultTaskDurationMinutes(task: TaskListItem) {
  return task.dueDurationMinutes && task.dueDurationMinutes > 0
    ? task.dueDurationMinutes
    : 60;
}

export function getTaskTiming(
  task: TaskListItem,
  resizePreview: CalendarTaskResizePreview | null,
) {
  if (resizePreview?.taskId === task.id) {
    const previewDateKey = resizePreview.sourceDateKey;
    if (
      previewDateKey == null ||
      getCalendarTaskDisplayDateKey(task) === previewDateKey
    ) {
      return {
        dueTimeMinutes: resizePreview.dueTimeMinutes,
        dueDurationMinutes: resizePreview.dueDurationMinutes,
      };
    }
  }

  return {
    dueTimeMinutes: normalizeDueTimeMinutes(task.dueTimeMinutes) ?? 0,
    dueDurationMinutes: getDefaultTaskDurationMinutes(task),
  };
}

/** Pending recurring drag: show target slot time on the block before the user confirms scope. */
export function getTaskTimingWithPendingScheduleChange(
  task: TaskListItem,
  dateKey: string,
  resizePreview: CalendarTaskResizePreview | null,
  dropSettle: import("@/lib/calendar-task-drag").CalendarTaskDropSettleState | null,
  options?: {
    /** False while the repeating-task scope dialog is open (overlap stays committed). */
    applyDropSettlePreview?: boolean;
  },
) {
  const base = getTaskTiming(task, resizePreview);
  if (options?.applyDropSettlePreview === false) {
    return base;
  }
  if (!dropSettle || dropSettle.taskId !== task.id) {
    return base;
  }

  const occurrenceKey = getCalendarTaskDisplayDateKey(task);
  if (occurrenceKey !== dropSettle.sourceDateKey) {
    return base;
  }

  if (
    dateKey === dropSettle.targetDateKey &&
    dropSettle.targetTimeMinutes !== null
  ) {
    return {
      dueTimeMinutes: dropSettle.targetTimeMinutes,
      dueDurationMinutes: base.dueDurationMinutes,
    };
  }

  return base;
}

/** Committed slots only — dragged occurrence stays at source for overlap until save/confirm. */
export function getTaskTimingForCalendarOverlapLayout(
  task: TaskListItem,
  resizePreview: CalendarTaskResizePreview | null,
  dragPreview: import("@/lib/calendar-task-drag").CalendarTaskDragPreviewState | null,
) {
  if (dragPreview && isCalendarTaskDragOccurrence(task, dragPreview)) {
    return getTaskTiming(task, null);
  }

  return getTaskTiming(task, resizePreview);
}

export function formatCalendarTaskTimeRange(
  startMinutes: number,
  durationMinutes: number,
  preference?: TimeFormatPreference,
) {
  return (
    formatDueTimeRangeForDisplay(startMinutes, durationMinutes, preference) ?? ""
  );
}

function snapDuration(minutes: number) {
  return Math.max(
    CALENDAR_MIN_DURATION_MINUTES,
    Math.round(minutes / CALENDAR_TIME_SLOT_MINUTES) *
      CALENDAR_TIME_SLOT_MINUTES,
  );
}

function getMinutesFromPointerOnGrid(clientY: number, grid: HTMLElement) {
  const hourStart = Number(
    grid.getAttribute("data-hour-start") ?? String(CALENDAR_HOUR_START),
  );
  const hourHeightPx = Number(grid.getAttribute("data-hour-height") ?? "52");
  const gridTopOffsetPx = Number(
    grid.getAttribute("data-grid-top-offset") ?? String(hourHeightPx),
  );
  const rect = grid.getBoundingClientRect();
  const y = clientY - rect.top;
  return getMinutesFromCalendarGridY(
    y,
    hourStart,
    hourHeightPx,
    CALENDAR_TIME_SLOT_MINUTES,
    gridTopOffsetPx,
  );
}

function findTimeGrid(element: HTMLElement) {
  return element.closest("[data-calendar-time-grid]");
}

const CALENDAR_TASK_RESIZING_CLASS = "calendar-task-resizing";
const CALENDAR_TASK_RESIZE_SETTLING_CLASS = "calendar-task-resize-settling";
const CALENDAR_TASK_RESIZE_SETTLE_MS = 60;

function beginCalendarTaskResize(block: HTMLElement) {
  block.classList.remove(CALENDAR_TASK_RESIZE_SETTLING_CLASS);
  block.classList.add(CALENDAR_TASK_RESIZING_CLASS);
}

function endCalendarTaskResize(block: HTMLElement) {
  block.classList.remove(CALENDAR_TASK_RESIZING_CLASS);
  block.classList.add(CALENDAR_TASK_RESIZE_SETTLING_CLASS);
  window.setTimeout(() => {
    block.classList.remove(CALENDAR_TASK_RESIZE_SETTLING_CLASS);
  }, CALENDAR_TASK_RESIZE_SETTLE_MS);
}

type ResizeOptions = {
  task: TaskListItem;
  sourceDateKey: string;
  onSetTaskDueTime?: (taskId: string, dueTime: TaskDueTime) => void;
  onRecurringScheduleChange?: (
    request: CalendarRecurringScheduleChangeRequest,
  ) => boolean;
  setResizePreview: (preview: CalendarTaskResizePreview | null) => void;
  suppressTaskClickRef: MutableRefObject<boolean>;
  resizingTaskIdRef: MutableRefObject<string | null>;
  onResizeStart?: (taskId: string) => void;
  onResizeEnd?: () => void;
};

function commitTimedTaskDueTimeChange(
  options: ResizeOptions & {
    block: HTMLElement;
    nextDueTime: TaskDueTime;
  },
): boolean {
  const {
    task,
    nextDueTime,
    block,
    onSetTaskDueTime,
    onRecurringScheduleChange,
    sourceDateKey,
    setResizePreview,
  } = options;
  if (!onSetTaskDueTime) return false;

  const deferred = tryPromptRecurringDueTimeChange({
    task,
    sourceDateKey,
    nextDueTime,
    anchorElement: block,
    onRecurringScheduleChange,
  });
  if (deferred) {
    return true;
  }

  onSetTaskDueTime(task.id, nextDueTime);
  return false;
}

function getCalendarTaskBlock(element: HTMLElement) {
  return element.closest<HTMLElement>("[data-calendar-timed-task-block]");
}

function capturePointer(target: HTMLElement, pointerId: number) {
  try {
    target.setPointerCapture(pointerId);
  } catch {
    // Pointer capture is optional; document listeners still handle the resize.
  }
}

function releasePointerCapture(target: HTMLElement, pointerId: number) {
  if (target.hasPointerCapture(pointerId)) {
    try {
      target.releasePointerCapture(pointerId);
    } catch {
      // Ignore if the element was already released or disconnected.
    }
  }
}

function bindCalendarTaskResizeBottom(
  event: ReactPointerEvent<HTMLElement>,
  {
    task,
    sourceDateKey,
    onSetTaskDueTime,
    onRecurringScheduleChange,
    setResizePreview,
    suppressTaskClickRef,
    resizingTaskIdRef,
    onResizeStart,
    onResizeEnd,
  }: ResizeOptions,
) {
  event.stopPropagation();
  event.preventDefault();
  if (event.button !== 0 || !onSetTaskDueTime) return;

  const timeGrid = findTimeGrid(event.currentTarget);
  if (!(timeGrid instanceof HTMLElement)) return;

  const block = getCalendarTaskBlock(event.currentTarget);
  if (!block) return;
  const captureTarget = block;
  const anchorBlock = block;

  const startMinutes = normalizeDueTimeMinutes(task.dueTimeMinutes);
  if (startMinutes === null || !onSetTaskDueTime) return;

  const grid = timeGrid;
  const dueStart = startMinutes;
  const initialDuration = getDefaultTaskDurationMinutes(task);
  const pointerId = event.pointerId;

  beginCalendarTaskResize(anchorBlock);
  resizingTaskIdRef.current = task.id;
  onResizeStart?.(task.id);
  setResizePreview({
    taskId: task.id,
    sourceDateKey,
    dueTimeMinutes: dueStart,
    dueDurationMinutes: initialDuration,
  });

  function finish(clientY: number) {
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    releasePointerCapture(captureTarget, pointerId);
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerUp);

    const duration = snapDuration(
      getMinutesFromPointerOnGrid(clientY, grid) - dueStart,
    );

    let deferredRecurringPrompt = false;
    if (duration !== initialDuration) {
      deferredRecurringPrompt = commitTimedTaskDueTimeChange({
        task,
        sourceDateKey,
        onSetTaskDueTime,
        onRecurringScheduleChange,
        setResizePreview,
        suppressTaskClickRef,
        resizingTaskIdRef,
        block: anchorBlock,
        nextDueTime: {
          dueTimeMinutes: dueStart,
          dueDurationMinutes: duration,
          dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
        },
      });
    }

    resizingTaskIdRef.current = null;
    suppressTaskClickRef.current = true;
    onResizeEnd?.();
    endCalendarTaskResize(anchorBlock);

    if (!deferredRecurringPrompt) {
      requestAnimationFrame(() => {
        setResizePreview(null);
      });
    }
  }

  function onPointerMove(moveEvent: PointerEvent) {
    if (moveEvent.pointerId !== pointerId) return;
    const duration = snapDuration(
      getMinutesFromPointerOnGrid(moveEvent.clientY, grid) - dueStart,
    );
    setResizePreview({
      taskId: task.id,
      sourceDateKey,
      dueTimeMinutes: dueStart,
      dueDurationMinutes: duration,
    });
  }

  function onPointerUp(upEvent: PointerEvent) {
    if (upEvent.pointerId !== pointerId) return;
    upEvent.preventDefault();
    finish(upEvent.clientY);
  }

  capturePointer(captureTarget, pointerId);
  document.body.style.cursor = "ns-resize";
  document.body.style.userSelect = "none";
  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerUp);
}

function bindCalendarTaskResizeTop(
  event: ReactPointerEvent<HTMLElement>,
  {
    task,
    sourceDateKey,
    onSetTaskDueTime,
    onRecurringScheduleChange,
    setResizePreview,
    suppressTaskClickRef,
    resizingTaskIdRef,
    onResizeStart,
    onResizeEnd,
  }: ResizeOptions,
) {
  event.stopPropagation();
  event.preventDefault();
  if (event.button !== 0 || !onSetTaskDueTime) return;

  const timeGrid = findTimeGrid(event.currentTarget);
  if (!(timeGrid instanceof HTMLElement)) return;

  const block = getCalendarTaskBlock(event.currentTarget);
  if (!block) return;
  const captureTarget = block;
  const anchorBlock = block;

  const startMinutes = normalizeDueTimeMinutes(task.dueTimeMinutes);
  if (startMinutes === null || !onSetTaskDueTime) return;

  const grid = timeGrid;
  const dueStart = startMinutes;
  const initialDuration = getDefaultTaskDurationMinutes(task);
  const endMinutes = dueStart + initialDuration;
  const pointerId = event.pointerId;

  beginCalendarTaskResize(anchorBlock);
  resizingTaskIdRef.current = task.id;
  onResizeStart?.(task.id);
  setResizePreview({
    taskId: task.id,
    sourceDateKey,
    dueTimeMinutes: dueStart,
    dueDurationMinutes: initialDuration,
  });

  function finish(clientY: number) {
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    releasePointerCapture(captureTarget, pointerId);
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerUp);

    const rawStart = getMinutesFromPointerOnGrid(clientY, grid);
    const clampedStart = Math.min(
      rawStart,
      endMinutes - CALENDAR_MIN_DURATION_MINUTES,
    );
    const newDuration = snapDuration(endMinutes - clampedStart);

    let deferredRecurringPrompt = false;
    if (clampedStart !== dueStart || newDuration !== initialDuration) {
      deferredRecurringPrompt = commitTimedTaskDueTimeChange({
        task,
        sourceDateKey,
        onSetTaskDueTime,
        onRecurringScheduleChange,
        setResizePreview,
        suppressTaskClickRef,
        resizingTaskIdRef,
        block: anchorBlock,
        nextDueTime: {
          dueTimeMinutes: clampedStart,
          dueDurationMinutes: newDuration,
          dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
        },
      });
    }

    resizingTaskIdRef.current = null;
    suppressTaskClickRef.current = true;
    onResizeEnd?.();
    endCalendarTaskResize(anchorBlock);

    if (!deferredRecurringPrompt) {
      requestAnimationFrame(() => {
        setResizePreview(null);
      });
    }
  }

  function onPointerMove(moveEvent: PointerEvent) {
    if (moveEvent.pointerId !== pointerId) return;
    const rawStart = getMinutesFromPointerOnGrid(moveEvent.clientY, grid);
    const clampedStart = Math.min(
      rawStart,
      endMinutes - CALENDAR_MIN_DURATION_MINUTES,
    );
    setResizePreview({
      taskId: task.id,
      sourceDateKey,
      dueTimeMinutes: clampedStart,
      dueDurationMinutes: snapDuration(endMinutes - clampedStart),
    });
  }

  function onPointerUp(upEvent: PointerEvent) {
    if (upEvent.pointerId !== pointerId) return;
    upEvent.preventDefault();
    finish(upEvent.clientY);
  }

  capturePointer(captureTarget, pointerId);
  document.body.style.cursor = "ns-resize";
  document.body.style.userSelect = "none";
  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerUp);
}

type CalendarTimedTaskBlockProps = {
  task: TaskListItem;
  day: Date;
  top: number;
  height: number;
  startMinutes: number;
  durationMinutes: number;
  hourStart: number;
  hourHeightPx: number;
  selected: boolean;
  canInteract: boolean;
  onTaskClick: (
    event: React.MouseEvent<HTMLDivElement>,
    task: TaskListItem,
  ) => void;
  onSetTaskDueDate?: (taskId: string, dateValue: string | null) => void;
  onSetTaskDueTime?: (taskId: string, dueTime: TaskDueTime) => void;
  onSetTaskDueDateAndTime?: (
    taskId: string,
    dateValue: string | null,
    dueTime: TaskDueTime,
  ) => void;
  onRecurringScheduleChange?: (
    request: CalendarRecurringScheduleChangeRequest,
  ) => boolean;
  dragStateRef: MutableRefObject<CalendarTaskDragState | null>;
  suppressTaskClickRef: MutableRefObject<boolean>;
  setDropTargetSlot: (slot: CalendarDropSlot | null) => void;
  setResizePreview: (preview: CalendarTaskResizePreview | null) => void;
  resizingTaskIdRef: MutableRefObject<string | null>;
  onResizeStart?: (taskId: string) => void;
  onResizeEnd?: () => void;
  onDragStart?: () => void;
  onDragComplete?: (
    didMove: boolean,
    payload: CalendarTaskDragEndPayload | null,
    options?: import("@/lib/calendar-task-drag").CalendarTaskDragEndOptions,
  ) => void;
  onDropped?: (taskId: string) => void;
  onToggleTask?: (taskId: string) => void;
  onRequestCalendarTaskComplete?: import("@/lib/calendar-recurring-occurrence-action").CalendarRecurringOccurrenceActionRequest;
  isCompleting?: boolean;
  isCheckAnimating?: boolean;
  isPast?: boolean;
  toDateKey: (date: Date) => string;
  hideImageThumbs?: boolean;
  showInlineDetailsPreview?: boolean;
  /** Shorter task overlapping a longer one (day view legacy narrow band). */
  overlapNarrow?: boolean;
  overlapLayout?: CalendarTimedTaskOverlapLayoutEntry;
  isDragging?: boolean;
  /** Parent-owned: keep +0.5px title/time after drop (survives remount). */
  keepHoverFont?: boolean;
  onClearKeepHoverFont?: () => void;
  /** Week / weeks views: time on its own line when the block is tall enough. */
  disallowInlineTaskTime?: boolean;
};

export function CalendarTimedTaskBlock({
  task,
  day,
  top,
  height,
  startMinutes,
  durationMinutes,
  hourStart,
  hourHeightPx,
  selected,
  canInteract,
  onTaskClick,
  onSetTaskDueDate,
  onSetTaskDueTime,
  onSetTaskDueDateAndTime,
  onRecurringScheduleChange: onRecurringScheduleChangeProp,
  dragStateRef,
  suppressTaskClickRef,
  setDropTargetSlot,
  setResizePreview,
  resizingTaskIdRef,
  onResizeStart,
  onResizeEnd,
  onDragStart,
  onDragComplete,
  onDropped,
  onToggleTask,
  onRequestCalendarTaskComplete,
  isCompleting = false,
  isCheckAnimating = false,
  isPast = false,
  toDateKey,
  hideImageThumbs = false,
  showInlineDetailsPreview = false,
  overlapNarrow = false,
  overlapLayout,
  isDragging = false,
  keepHoverFont = false,
  onClearKeepHoverFont,
  disallowInlineTaskTime = false,
}: CalendarTimedTaskBlockProps) {
  const recurringScheduleChangeFromContext =
    useCalendarRecurringScheduleChange();
  const onRecurringScheduleChange =
    onRecurringScheduleChangeProp ?? recurringScheduleChangeFromContext ?? undefined;
  const canResize = canInteract && Boolean(onSetTaskDueTime);
  const occurrenceDateKey = getCalendarTaskDisplayDateKey(task) ?? toDateKey(day);
  const {
    contentPaddingTop,
    contentPaddingBottom,
    contentPaddingLeft,
    contentPaddingRight,
  } = getCalendarTimedTaskBlockContentPadding({
    height,
    showInlineDetailsPreview,
    canResize,
    durationMinutes,
  });
  const dayViewContentPadding = showInlineDetailsPreview
    ? getCalendarDayViewContentPaddingPx(height)
    : null;
  const resizeHandleHeightPx = dayViewContentPadding ?? RESIZE_HANDLE_PX;
  const availableContentHeight = height - contentPaddingTop - contentPaddingBottom;
  const centerContentVertically =
    isCalendarTimedTaskCompactSingleLine(availableContentHeight);
  const { defaultColor: calendarTaskDefaultColor } =
    useCalendarTaskDefaultColor();
  const hoverHandlers = useCalendarTaskHoverPreview(task);
  const colorMenuHandlers = useCalendarTaskColorMenu(task, {
    onBeforeOpen: () => hoverHandlers.onMouseLeave?.(),
  });
  const { beginTaskDrag, endDragPreview } = useCalendarTaskDragPreview();
  const recordCalendarTaskMove = useRecordCalendarTaskMove();

  function handleBlockMouseLeave() {
    onClearKeepHoverFont?.();
    hoverHandlers.onMouseLeave?.();
  }

  const resolvedOverlapLayout =
    overlapLayout ??
    (overlapNarrow
      ? ({ variant: "narrow" } satisfies CalendarTimedTaskOverlapLayoutEntry)
      : ({ variant: "default" } satisfies CalendarTimedTaskOverlapLayoutEntry));
  const overlapLayoutClassName =
    resolvedOverlapLayout.variant === "narrow"
      ? "calendar-timed-task-block--overlap-narrow"
      : resolvedOverlapLayout.variant === "sideColumn"
        ? "calendar-timed-task-block--overlap-column"
        : resolvedOverlapLayout.variant === "stackedShort"
          ? "calendar-timed-task-block--overlap-stacked"
          : resolvedOverlapLayout.variant === "stackedLong"
            ? "calendar-timed-task-block--overlap-longer"
            : "";
  const shorterOverlapBackgroundOpacity =
    resolvedOverlapLayout.variant === "narrow" ||
    resolvedOverlapLayout.variant === "stackedShort"
      ? CALENDAR_OVERLAP_SHORTER_TASK_BACKGROUND_OPACITY
      : undefined;
  const dayViewRadiusStyle = showInlineDetailsPreview
    ? getCalendarDayViewTaskBlockRadiusStyle(durationMinutes)
    : null;
  const dayViewInnerRadiusPx = showInlineDetailsPreview
    ? getCalendarDayViewTaskBlockRadiusPx(durationMinutes)
    : null;

  return (
    <div
      {...(showInlineDetailsPreview
        ? { onMouseLeave: handleBlockMouseLeave }
        : {
            ...hoverHandlers,
            onMouseLeave: handleBlockMouseLeave,
          })}
      data-calendar-timed-task-block="true"
      {...{ [CALENDAR_TASK_ID_DATA_ATTR]: task.id }}
      className={`calendar-timed-task-block absolute ${CALENDAR_TASK_TIMED_COLUMN_INSET_CLASS} z-10 rounded-[10px] ${overlapLayoutClassName} ${isDragging ? CALENDAR_TASK_DRAG_TYPOGRAPHY_CLASS : ""} ${keepHoverFont ? CALENDAR_TASK_POST_DROP_HOVER_FONT_CLASS : ""} ${calendarTaskItemClassName(selected, task.recurrenceRule, isPast)}`}
      style={{
        ["--calendar-task-block-top" as string]: `${top}px`,
        ["--calendar-task-block-height" as string]: `${height}px`,
        ...(resolvedOverlapLayout.variant === "sideColumn" &&
        resolvedOverlapLayout.columnCount != null &&
        resolvedOverlapLayout.columnIndex != null
          ? {
              ["--overlap-column-index" as string]: String(
                resolvedOverlapLayout.columnIndex,
              ),
              ["--overlap-column-count" as string]: String(
                resolvedOverlapLayout.columnCount,
              ),
            }
          : null),
        ...getCalendarTaskItemStyle(
          task.priority,
          task.calendarColor,
          calendarTaskDefaultColor,
          {
            ...getCalendarTaskPastStyleOptions(task, isPast),
            ...(shorterOverlapBackgroundOpacity != null
              ? { backgroundOpacity: shorterOverlapBackgroundOpacity }
              : {}),
          },
        ),
        ...dayViewRadiusStyle,
      }}
      onContextMenu={colorMenuHandlers.onContextMenu}
    >
      {canResize ? (
        <div
          aria-hidden="true"
          data-calendar-resize-handle="top"
          className="absolute inset-x-0 top-0 z-20 cursor-ns-resize touch-none"
          style={{ height: resizeHandleHeightPx }}
          onPointerDown={(event) =>
            bindCalendarTaskResizeTop(event, {
              task,
              sourceDateKey: occurrenceDateKey,
              onSetTaskDueTime,
              onRecurringScheduleChange,
              setResizePreview,
              suppressTaskClickRef,
              resizingTaskIdRef,
              onResizeStart,
              onResizeEnd,
            })
          }
        />
      ) : null}

      <div
        className="relative h-full overflow-hidden"
        style={{
          borderRadius:
            dayViewInnerRadiusPx ?? CALENDAR_TASK_INNER_RADIUS_PX,
        }}
      >
        <div
          role="button"
          tabIndex={0}
          onContextMenu={colorMenuHandlers.onContextMenu}
          onClick={(event) => {
            event.stopPropagation();
            onTaskClick(event, task);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onTaskClick(
                event as unknown as React.MouseEvent<HTMLDivElement>,
                task,
              );
            }
          }}
          onPointerDown={(event) => {
            if (!canInteract || resizingTaskIdRef.current) return;
            bindCalendarTaskDrag(
              event as unknown as ReactPointerEvent<HTMLElement>,
              {
                task,
                sourceDateKey: occurrenceDateKey,
                hourStart,
                hourHeightPx,
                onSetTaskDueDate,
                onSetTaskDueTime,
                onSetTaskDueDateAndTime,
                onRecurringScheduleChange,
                dragStateRef,
                suppressTaskClickRef,
                setDropTargetSlot,
                resizingTaskIdRef,
                onDragStart: () => {
                  onClearKeepHoverFont?.();
                  onDragStart?.();
                  // Suppress the floating hover card while dragging — the
                  // in-grid drop preview is the only ghost, so it stays put.
                  beginTaskDrag?.();
                },
                onDragEnd: (didMove, payload, options) => {
                  endDragPreview?.();
                  if (didMove && payload && !options?.deferRecurringSchedulePrompt) {
                    onDropped?.(payload.dragState.taskId);
                  }
                  onDragComplete?.(didMove, payload, options);
                },
                onCalendarTaskMoved: recordCalendarTaskMove ?? undefined,
                onTaskTap: (target) => {
                  onTaskClick(
                    {
                      stopPropagation: () => {},
                      currentTarget: target,
                    } as React.MouseEvent<HTMLDivElement>,
                    task,
                  );
                },
              },
            );
          }}
          className={`flex h-full flex-col ${
            centerContentVertically ? "justify-center" : "justify-start"
          } overflow-hidden text-left leading-tight ${CALENDAR_TASK_FONT_CLASS} ${
            showInlineDetailsPreview ? "" : "pt-0.5 pb-8 pr-4"
          } ${canInteract ? "cursor-pointer touch-none" : "cursor-pointer"}`}
          style={{
            paddingTop: contentPaddingTop,
            paddingBottom: contentPaddingBottom,
            paddingLeft: contentPaddingLeft,
            paddingRight: contentPaddingRight,
          }}
        >
          <CalendarTimedTaskContent
            task={task}
            startMinutes={startMinutes}
            durationMinutes={durationMinutes}
            height={height}
            contentPaddingTop={contentPaddingTop}
            contentPaddingBottom={contentPaddingBottom}
            onToggleTask={onToggleTask}
            onRequestCalendarTaskComplete={onRequestCalendarTaskComplete}
            occurrenceDateKey={occurrenceDateKey}
            isCompleting={isCompleting}
            isCheckAnimating={isCheckAnimating}
            hideImageThumbs={hideImageThumbs}
            showInlineDetailsPreview={showInlineDetailsPreview}
            stabilizeTimeLayout={isDragging && !disallowInlineTaskTime}
            disallowInlineTaskTime={disallowInlineTaskTime}
          />
        </div>
      </div>

      {canResize ? (
        <div
          aria-hidden="true"
          data-calendar-resize-handle="bottom"
          className="absolute inset-x-0 bottom-0 z-20 cursor-ns-resize touch-none"
          style={{ height: resizeHandleHeightPx }}
          onPointerDown={(event) =>
            bindCalendarTaskResizeBottom(event, {
              task,
              sourceDateKey: occurrenceDateKey,
              onSetTaskDueTime,
              onRecurringScheduleChange,
              setResizePreview,
              suppressTaskClickRef,
              resizingTaskIdRef,
              onResizeStart,
              onResizeEnd,
            })
          }
        />
      ) : null}
    </div>
  );
}
