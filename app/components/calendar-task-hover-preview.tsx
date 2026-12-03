"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { FROSTED_POPOVER_SURFACE_CLASS } from "@/lib/frosted-popover-surface";
import { BiRevision } from "react-icons/bi";
import { LuList } from "react-icons/lu";
import { parseRecurrenceRule } from "@/lib/task-recurrence";
import type { CalendarDropSlot } from "@/lib/calendar-time-grid";
import { fetchTaskById } from "@/lib/task-details-api";
import {
  taskDetailsHasContent,
  taskDetailsToPlainText,
} from "@/lib/task-details-content";
import {
  getLabelColor,
  getLabelPillClassName,
  getLabelPillStyle,
} from "@/lib/label-colors";
import {
  CALENDAR_TASK_ID_DATA_ATTR,
  useCalendarTaskColorMenu,
  useCalendarTaskColorMenuActions,
} from "./calendar-task-color-menu";
import {
  normalizeDueDurationMinutes,
  normalizeDueTimeMinutes,
} from "@/lib/task-due-time";
import { useTimeFormatPreference } from "@/lib/time-format-settings";
import type { TaskListItem } from "./todo-app";
import {
  formatCalendarTaskTimeRange,
  getDefaultTaskDurationMinutes,
} from "./calendar-timed-task-block";
import { CalendarTaskImageThumbs } from "./calendar-task-image-thumbs";

export const CALENDAR_TASK_HOVER_PREVIEW_WIDTH_PX = 300;
const PREVIEW_WIDTH = CALENDAR_TASK_HOVER_PREVIEW_WIDTH_PX;
const PREVIEW_ESTIMATED_HEIGHT = 252;
const PREVIEW_TITLE_CLASS =
  "line-clamp-2 text-[15px] font-semibold leading-5 text-[#111111]";
const PREVIEW_TIME_CLASS =
  "shrink-0 pt-px text-[11px] font-medium tabular-nums leading-5 text-[#9e9eae]";
const PREVIEW_SUBTITLE_CLASS =
  "text-[13.5px] leading-[16px] text-[#78789f] dark:text-[#78789f]";
/** Horizontal space between task block edge and hover preview. */
const TASK_GAP = 2;
const TASK_EDGE_PREVIEW_UPWARD_OFFSET_PX = 10;
const CURSOR_OFFSET_PX = 50;
const POST_DRAG_HOVER_SUPPRESS_MS = 300;

type PreviewPositionMode = "task-edge" | "cursor";

type PreviewPositionOptions = {
  mode: PreviewPositionMode;
  cursorOffsetPx?: number;
};

type PreviewScheduleOverride = {
  dueTimeMinutes: number | null;
  dueDate?: string;
};

type PreviewState = {
  task: TaskListItem;
  x: number;
  y: number;
  scheduleOverride?: PreviewScheduleOverride | null;
  dragPreview?: boolean;
};

type CalendarTaskHoverPreviewContextValue = {
  /** Task currently hovered in the calendar grid (drives sidebar row highlight). */
  hoveredTaskId: string | null;
  show: (
    task: TaskListItem,
    element: HTMLElement,
    clientX: number,
    clientY: number,
  ) => void;
  move: (clientX: number, clientY: number) => void;
  hide: () => void;
  startDragPreview: (
    task: TaskListItem,
    clientX: number,
    clientY: number,
  ) => void;
  updateDragPreview: (
    clientX: number,
    clientY: number,
    slot: CalendarDropSlot | null,
  ) => void;
  endDragPreview: () => void;
  beginTaskDrag: () => void;
  isDragPreviewActive: () => boolean;
};

const CalendarTaskHoverPreviewContext =
  createContext<CalendarTaskHoverPreviewContextValue | null>(null);

function getTaskEdgePreviewMaxLeft(anchor: HTMLElement | null) {
  if (typeof window === "undefined") {
    return Number.POSITIVE_INFINITY;
  }

  const viewportPadding = 8;
  const gridView = anchor?.closest("[data-calendar-grid-view]");
  const rightEdge = gridView
    ? gridView.getBoundingClientRect().right
    : window.innerWidth;

  return rightEdge - viewportPadding - PREVIEW_WIDTH;
}

function getPreviewPosition(
  rect: DOMRect,
  clientX: number,
  options: PreviewPositionOptions = { mode: "task-edge" },
  anchor: HTMLElement | null = null,
) {
  let left =
    options.mode === "cursor"
      ? clientX + (options.cursorOffsetPx ?? CURSOR_OFFSET_PX)
      : Math.max(rect.right, clientX) + TASK_GAP;
  let top = rect.top;
  if (options.mode === "task-edge") {
    top -= TASK_EDGE_PREVIEW_UPWARD_OFFSET_PX;
  }

  if (typeof window !== "undefined") {
    const viewportPadding = 8;
    const minTop = viewportPadding;
    const maxTop = window.innerHeight - PREVIEW_ESTIMATED_HEIGHT - viewportPadding;
    const maxLeft = window.innerWidth - PREVIEW_WIDTH - viewportPadding;

    if (options.mode === "task-edge") {
      const preferredLeft = left;
      const maxLeftBesideTask = getTaskEdgePreviewMaxLeft(anchor);
      if (preferredLeft > maxLeftBesideTask) {
        left = rect.left - PREVIEW_WIDTH - TASK_GAP;
      }
    }

    left = Math.max(viewportPadding, Math.min(left, maxLeft));
    top = Math.max(minTop, Math.min(top, maxTop));
  }

  return { left, top };
}

export const TASK_PREVIEW_CONTENT_LINE_COUNT = 3;

/** Tasks in calendar views often ship without `details` HTML; cache lazy loads on hover. */
const calendarPreviewDetailsCache = new Map<string, string>();

function normalizePreviewLine(line: string) {
  return line.trim().toLowerCase();
}

function taskWithResolvedDetails(task: TaskListItem): TaskListItem {
  if (taskDetailsHasContent(task.details)) return task;

  const cached = calendarPreviewDetailsCache.get(task.id);
  if (cached === undefined) return task;

  return { ...task, details: cached };
}

export async function resolveCalendarTaskPreviewTask(
  task: TaskListItem,
): Promise<TaskListItem> {
  const initial = taskWithResolvedDetails(task);
  if (taskDetailsHasContent(initial.details) || !initial.hasDetails) {
    return initial;
  }
  const details = await loadTaskDetailsForPreview(task);
  return { ...initial, details };
}

async function loadTaskDetailsForPreview(task: TaskListItem): Promise<string> {
  if (taskDetailsHasContent(task.details)) return task.details;

  if (calendarPreviewDetailsCache.has(task.id)) {
    return calendarPreviewDetailsCache.get(task.id) ?? "";
  }

  if (!task.hasDetails) {
    calendarPreviewDetailsCache.set(task.id, "");
    return "";
  }

  const loaded = await fetchTaskById(task.id);
  const details = loaded?.details ?? "";
  calendarPreviewDetailsCache.set(task.id, details);
  return details;
}

function getCalendarHoverPreviewTimeLabel(
  task: TaskListItem,
  preference?: import("@/lib/time-format-preference").TimeFormatPreference,
) {
  const start = normalizeDueTimeMinutes(task.dueTimeMinutes);
  if (start === null) return null;

  const duration =
    normalizeDueDurationMinutes(task.dueDurationMinutes) ??
    getDefaultTaskDurationMinutes(task);
  return formatCalendarTaskTimeRange(start, duration, preference);
}

export function getTaskPreviewDescriptionLines(
  details: string,
  taskName: string,
  maxLines = TASK_PREVIEW_CONTENT_LINE_COUNT,
) {
  if (!taskDetailsHasContent(details)) return [];

  let lines = taskDetailsToPlainText(details)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const normalizedTitle = normalizePreviewLine(taskName);
  if (lines.length > 0 && normalizePreviewLine(lines[0]) === normalizedTitle) {
    lines = lines.slice(1);
  }

  return lines.slice(0, maxLines);
}

function openPreview(
  task: TaskListItem,
  element: HTMLElement,
  clientX: number,
  clientY: number,
  setPreview: (preview: PreviewState) => void,
  refs: {
    activeTaskIdRef: { current: string | null };
    activeElementRef: { current: HTMLElement | null };
    cursorRef: { current: { x: number; y: number } };
  },
  positionOptions: PreviewPositionOptions,
) {
  refs.activeTaskIdRef.current = task.id;
  refs.activeElementRef.current = element;
  refs.cursorRef.current = { x: clientX, y: clientY };

  const { left, top } = getPreviewPosition(
    element.getBoundingClientRect(),
    clientX,
    positionOptions,
    element,
  );

  setPreview({
    task,
    x: left,
    y: top,
  });
}

function PreviewMetaRow({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex h-[26px] min-w-0 items-center gap-2.5 text-[11px] leading-none">
      <span className="flex size-[14px] shrink-0 items-center justify-center text-zinc-400 dark:text-zinc-500">
        {icon}
      </span>
      <span className="min-w-0 truncate text-[#7f7f7f] dark:text-[#7f7f7f]">
        {children}
      </span>
    </div>
  );
}

export function CalendarTaskHoverPreviewCard({ task }: { task: TaskListItem }) {
  const { timeFormatPreference } = useTimeFormatPreference();
  const timeLabel = getCalendarHoverPreviewTimeLabel(
    task,
    timeFormatPreference,
  );
  const descriptionLines = getTaskPreviewDescriptionLines(
    task.details,
    task.name,
  );
  const repeats = Boolean(parseRecurrenceRule(task.recurrenceRule));
  const hasImages = Boolean(task.imageSrcs && task.imageSrcs.length > 0);
  const showListAndImagesRow = Boolean(task.listName) || hasImages;
  const hasDescription = descriptionLines.length > 0;

  return (
    <div
      className={`flex flex-col gap-2.5  ${
        hasDescription ? "py-[13px] px-[15px]" : "py-[10px] px-[12px]"
      }`}
    >
      <div className="flex flex-col gap-1">
        <div className="flex min-w-0 items-start gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <p className={`${PREVIEW_TITLE_CLASS} min-w-0`}>{task.name}</p>
          </div>
          {timeLabel ? (
            <span className="flex shrink-0 items-center gap-1 pt-px">
              <span className={PREVIEW_TIME_CLASS}>{timeLabel}</span>
              {repeats ? (
                <BiRevision
                  className="size-[11px] shrink-0 text-[#b3b3c5]"
                  aria-label="Repeats"
                />
              ) : null}
            </span>
          ) : null}
        </div>

        {descriptionLines.length > 0 ? (
          <div className="flex flex-col gap-0.5">
            {descriptionLines.map((line, index) => (
              <p
                key={`${index}-${line}`}
                className={`calendar-task-hover-preview-description line-clamp-1 ${PREVIEW_SUBTITLE_CLASS}`}
              >
                {line}
              </p>
            ))}
          </div>
        ) : null}
      </div>

      {showListAndImagesRow ? (
        <div
          className={`flex min-h-[26px] min-w-0 items-center gap-2 ${
            descriptionLines.length === 0 ? "-mt-[7px]" : ""
          }`}
        >
          {task.listName ? (
            <div className="flex min-w-0 flex-1 items-center overflow-hidden">
              <PreviewMetaRow icon={<LuList className="h-[14px] w-[14px]" />}>
                {task.listName}
              </PreviewMetaRow>
            </div>
          ) : (
            <span className="min-w-0 flex-1" aria-hidden />
          )}
          {hasImages && task.imageSrcs ? (
            <div className="flex shrink-0 items-center self-center">
              <CalendarTaskImageThumbs
                srcs={task.imageSrcs}
                thumbSizePx={26}
                maxVisible={4}
                gapPx={4}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {task.labels.length > 0 ? (
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {task.labels.map((item) => {
            const palette = getLabelColor(item);

            return (
              <span
                key={item.id}
                className={`${getLabelPillClassName(palette)} inline-block max-w-full truncate`}
                style={getLabelPillStyle(palette)}
                title={item.label}
              >
                {item.label}
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function useCalendarTaskInlinePreviewDetails(
  task: TaskListItem,
  enabled: boolean,
) {
  const [details, setDetails] = useState(task.details);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    setDetails(task.details);
  }, [enabled, task.details, task.id]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    if (!task.hasDetails && !taskDetailsHasContent(task.details)) {
      return;
    }

    let cancelled = false;
    void resolveCalendarTaskPreviewTask(task).then((resolved) => {
      if (!cancelled) {
        setDetails(resolved.details);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, task]);

  return enabled ? details : task.details;
}

export function CalendarTaskHoverPreviewProvider({
  children,
  positionFromCursor = false,
  cursorOffsetPx = CURSOR_OFFSET_PX,
  enabled = true,
}: {
  children: ReactNode;
  positionFromCursor?: boolean;
  cursorOffsetPx?: number;
  enabled?: boolean;
}) {
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const activeTaskIdRef = useRef<string | null>(null);
  const activeElementRef = useRef<HTMLElement | null>(null);
  const cursorRef = useRef({ x: 0, y: 0 });
  const dragPreviewActiveRef = useRef(false);
  const draggingTaskRef = useRef<TaskListItem | null>(null);
  const suppressHoverUntilRef = useRef(0);
  const suppressHoverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (suppressHoverTimerRef.current !== null) {
        window.clearTimeout(suppressHoverTimerRef.current);
      }
    };
  }, []);

  const positionOptions = useMemo<PreviewPositionOptions>(
    () =>
      positionFromCursor
        ? { mode: "cursor", cursorOffsetPx }
        : { mode: "task-edge" },
    [cursorOffsetPx, positionFromCursor],
  );

  const refs = useMemo(
    () => ({
      activeTaskIdRef,
      activeElementRef,
      cursorRef,
    }),
    [],
  );

  const repositionPreview = useCallback(
    (element: HTMLElement) => {
      const { x } = cursorRef.current;
      const { left, top } = getPreviewPosition(
        element.getBoundingClientRect(),
        x,
        positionOptions,
        element,
      );
      setPreview((previous) =>
        previous ? { ...previous, x: left, y: top } : null,
      );
    },
    [positionOptions],
  );

  const hide = useCallback(() => {
    dragPreviewActiveRef.current = false;
    draggingTaskRef.current = null;
    activeTaskIdRef.current = null;
    activeElementRef.current = null;
    setPreview(null);
  }, []);

  const dragPreviewPositionOptions = useMemo<PreviewPositionOptions>(
    () => ({ mode: "cursor", cursorOffsetPx }),
    [cursorOffsetPx],
  );

  const openDragPreview = useCallback(
    (
      task: TaskListItem,
      clientX: number,
      clientY: number,
      slot: CalendarDropSlot | null,
    ) => {
      const taskForPreview = taskWithResolvedDetails(task);
      const anchorRect = DOMRect.fromRect({
        x: clientX,
        y: clientY,
        width: 0,
        height: 0,
      });
      const { left, top } = getPreviewPosition(
        anchorRect,
        clientX,
        dragPreviewPositionOptions,
        null,
      );

      setPreview({
        task: taskForPreview,
        x: left,
        y: top,
        dragPreview: true,
        scheduleOverride: slot
          ? {
              dueTimeMinutes: slot.dueTimeMinutes,
              dueDate: slot.dateKey,
            }
          : null,
      });

      if (
        !taskDetailsHasContent(taskForPreview.details) &&
        task.hasDetails
      ) {
        void loadTaskDetailsForPreview(task).then((details) => {
          if (draggingTaskRef.current?.id !== task.id) return;

          setPreview((previous) =>
            previous?.dragPreview && previous.task.id === task.id
              ? { ...previous, task: { ...previous.task, details } }
              : previous,
          );
        });
      }
    },
    [dragPreviewPositionOptions],
  );

  const colorMenuActions = useCalendarTaskColorMenuActions();

  useEffect(() => {
    if (colorMenuActions?.isOpen) {
      hide();
    }
  }, [colorMenuActions?.isOpen, hide]);

  const beginTaskDrag = useCallback(() => {
    dragPreviewActiveRef.current = true;
    activeTaskIdRef.current = null;
    activeElementRef.current = null;
    setPreview(null);
  }, []);

  const endTaskDrag = useCallback(() => {
    hide();

    // Releasing pointer capture after a drag can make the browser emit a
    // synthetic hover event for whatever is now under the cursor, which
    // would otherwise pop the hover preview open right after the drop.
    suppressHoverUntilRef.current = Date.now() + POST_DRAG_HOVER_SUPPRESS_MS;
    if (suppressHoverTimerRef.current !== null) {
      window.clearTimeout(suppressHoverTimerRef.current);
    }
    suppressHoverTimerRef.current = window.setTimeout(() => {
      suppressHoverTimerRef.current = null;
    }, POST_DRAG_HOVER_SUPPRESS_MS);
  }, [hide]);

  const startDragPreview = useCallback(
    (task: TaskListItem, clientX: number, clientY: number) => {
      if (!enabled) {
        beginTaskDrag();
        return;
      }

      dragPreviewActiveRef.current = true;
      draggingTaskRef.current = task;
      activeTaskIdRef.current = null;
      activeElementRef.current = null;
      openDragPreview(task, clientX, clientY, null);
    },
    [beginTaskDrag, enabled, openDragPreview],
  );

  const updateDragPreview = useCallback(
    (clientX: number, clientY: number, slot: CalendarDropSlot | null) => {
      if (!dragPreviewActiveRef.current) return;

      const task = draggingTaskRef.current;
      if (!task) return;

      if (!enabled) return;

      openDragPreview(task, clientX, clientY, slot);
    },
    [enabled, openDragPreview],
  );

  const endDragPreview = endTaskDrag;

  const show = useCallback(
    (
      task: TaskListItem,
      element: HTMLElement,
      clientX: number,
      clientY: number,
    ) => {
      if (!enabled) return;
      if (dragPreviewActiveRef.current) return;
      if (Date.now() < suppressHoverUntilRef.current) return;

      const taskForPreview = taskWithResolvedDetails(task);

      openPreview(
        taskForPreview,
        element,
        clientX,
        clientY,
        setPreview,
        refs,
        positionOptions,
      );

      if (
        !taskDetailsHasContent(taskForPreview.details) &&
        task.hasDetails
      ) {
        void loadTaskDetailsForPreview(task).then((details) => {
          if (activeTaskIdRef.current !== task.id) return;

          setPreview((previous) =>
            previous?.task.id === task.id
              ? { ...previous, task: { ...previous.task, details } }
              : previous,
          );
        });
      }
    },
    [enabled, positionOptions, refs],
  );

  const move = useCallback((_clientX: number, clientY: number) => {
    if (dragPreviewActiveRef.current) return;
    cursorRef.current = { x: cursorRef.current.x, y: clientY };
  }, []);

  useEffect(() => {
    if (!preview || preview.dragPreview) return;

    function handleReposition() {
      const element = activeElementRef.current;
      if (element) {
        repositionPreview(element);
      }
    }

    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);

    return () => {
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [preview, repositionPreview]);

  const hoveredTaskId = preview?.task.id ?? null;

  const contextValue = useMemo(
    () => ({
      hoveredTaskId,
      show,
      move,
      hide,
      startDragPreview,
      updateDragPreview,
      endDragPreview,
      beginTaskDrag,
      isDragPreviewActive: () => dragPreviewActiveRef.current,
    }),
    [
      hoveredTaskId,
      show,
      move,
      hide,
      startDragPreview,
      updateDragPreview,
      endDragPreview,
      beginTaskDrag,
    ],
  );

  return (
    <CalendarTaskHoverPreviewContext.Provider value={contextValue}>
      {children}
      {preview && typeof document !== "undefined"
        ? createPortal(
            <div
              className={`calendar-task-hover-preview pointer-events-none fixed z-[4100] overflow-hidden ${FROSTED_POPOVER_SURFACE_CLASS}`}
              style={{
                width: PREVIEW_WIDTH,
                left: preview.x,
                top: preview.y,
              }}
              role="tooltip"
              aria-label={preview.task.name}
            >
              <CalendarTaskHoverPreviewCard
                task={
                  preview.scheduleOverride?.dueTimeMinutes !== undefined
                    ? {
                        ...preview.task,
                        dueTimeMinutes: preview.scheduleOverride.dueTimeMinutes,
                      }
                    : preview.task
                }
              />
            </div>,
            document.body,
          )
        : null}
    </CalendarTaskHoverPreviewContext.Provider>
  );
}

export function useCalendarHoveredTaskId() {
  const context = useContext(CalendarTaskHoverPreviewContext);
  return context?.hoveredTaskId ?? null;
}

export function useHideCalendarTaskHoverPreview() {
  const context = useContext(CalendarTaskHoverPreviewContext);
  return context?.hide;
}

export function useCalendarTaskHoverPreview(task: TaskListItem) {
  const context = useContext(CalendarTaskHoverPreviewContext);

  return useMemo(() => {
    if (!context) {
      return {
        onMouseEnter: undefined,
        onMouseLeave: undefined,
        onMouseMove: undefined,
      };
    }

    return {
      onMouseEnter: (event: MouseEvent<HTMLElement>) => {
        context.show(task, event.currentTarget, event.clientX, event.clientY);
      },
      onMouseLeave: () => {
        if (!context.isDragPreviewActive()) {
          context.hide();
        }
      },
    };
  }, [context, task]);
}

export function useCalendarTaskDragPreview() {
  const context = useContext(CalendarTaskHoverPreviewContext);

  return useMemo(() => {
    if (!context) {
    return {
      startDragPreview: undefined,
      updateDragPreview: undefined,
      endDragPreview: undefined,
      beginTaskDrag: undefined,
    };
  }

  return {
    startDragPreview: context.startDragPreview,
    updateDragPreview: context.updateDragPreview,
    endDragPreview: context.endDragPreview,
    beginTaskDrag: context.beginTaskDrag,
  };
  }, [context]);
}

export function CalendarTaskHoverButton({
  task,
  onContextMenu,
  ...props
}: { task: TaskListItem } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const hoverHandlers = useCalendarTaskHoverPreview(task);
  const colorMenuHandlers = useCalendarTaskColorMenu(task, {
    onBeforeOpen: () => hoverHandlers.onMouseLeave?.(),
  });

  return (
    <button
      type="button"
      {...{ [CALENDAR_TASK_ID_DATA_ATTR]: task.id }}
      {...props}
      {...hoverHandlers}
      onContextMenu={(event) => {
        colorMenuHandlers.onContextMenu?.(event);
        onContextMenu?.(event);
      }}
    />
  );
}
