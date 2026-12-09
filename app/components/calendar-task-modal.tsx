"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { getCalendarSidebarBackdropClipStyle } from "@/lib/calendar-sidebar-backdrop-clip";
import {
  CALENDAR_TASK_MODAL_HOVER_BACKDROP_CLASS,
  CALENDAR_TASK_MODAL_PINNED_BACKDROP_CLASS,
} from "@/lib/calendar-task-modal-backdrop";
import { playCalendarTaskCloseDisperse } from "@/lib/calendar-task-close-disperse";
import { createPortal } from "react-dom";
import {
  TaskDetailsPanel,
  type TaskDetailsSaveController,
} from "./task-details-panel";
import {
  parseRecurrenceRule,
  type TaskRecurrenceRule,
} from "@/lib/task-recurrence";
import {
  isCalendarNewTaskModalDraft,
  peekCalendarTaskEditorSession,
} from "@/lib/calendar-task-editor-context";
import {
  CALENDAR_TASK_MODAL_CONTENT_SWITCH_MS,
  CALENDAR_TASK_MODAL_CLOSE_TRANSITION_EASING,
  CALENDAR_TASK_MODAL_CLOSE_TRANSITION_MS,
  CALENDAR_TASK_MODAL_IMAGE_PREVIEW_MINIMIZE_EASING,
  CALENDAR_TASK_MODAL_IMAGE_PREVIEW_MINIMIZE_MS,
  CALENDAR_TASK_MODAL_IMAGE_PREVIEW_RESTORE_EASING,
  CALENDAR_TASK_MODAL_IMAGE_PREVIEW_RESTORE_MS,
  CALENDAR_TASK_MODAL_MIN_HEIGHT_PX,
  getCalendarTaskModalHeightPx,
  getCalendarTaskModalWidthPx,
  CALENDAR_TASK_MODAL_OPEN_TRANSITION_EASING,
  CALENDAR_TASK_MODAL_OPEN_TRANSITION_MS,
  CALENDAR_TASK_MODAL_VIEWPORT_PADDING_PX,
  CALENDAR_RECURRING_TASK_POPUP_HEIGHT_PX,
  CALENDAR_RECURRING_TASK_POPUP_WIDTH_PX,
  computeCalendarRecurringTaskPopupStyle,
  findCalendarTaskCloseTarget,
  peekCalendarTaskOpenOrigin,
  resolveCalendarGridContentBounds,
  type CalendarTaskModalAnchorRect,
} from "@/lib/calendar-task-modal-position";
import {
  useCalendarTaskModalActions,
  useCalendarTaskModalTask,
} from "./calendar-task-modal-actions";
import {
  CALENDAR_SIDEBAR_HOVER_PREVIEW_CLEAR_MS,
  CALENDAR_SIDEBAR_HOVER_PREVIEW_TRANSITION_MS,
} from "@/lib/calendar-sidebar-hover-preview";
import { CalendarModalNavigationTaskPreview } from "./calendar-modal-navigation-task-preview";
import type { TaskListItem } from "./todo-app";

export {
  getCalendarTaskClickAnchorRect,
  type CalendarTaskModalAnchorRect,
} from "@/lib/calendar-task-modal-position";

/** Target width of the modal chip while an image preview overlay is open (+15%). */
const CALENDAR_TASK_MODAL_MINIMIZED_WIDTH_PX = Math.round(100 * 1.15);
const CALENDAR_TASK_MODAL_MINIMIZED_MARGIN_PX = 20;

export type CalendarTaskSnapshot = {
  name: string;
  completed: boolean;
  isNote?: boolean;
  dueDate: string | null;
  dueTimeMinutes: number | null;
  dueDurationMinutes: number | null;
  dueTimeZone: string;
  recurrenceRule?: string | null;
};

export type CalendarTaskEditorCallbacks = {
  onDetailsSaved: (taskId: string, details: string) => void;
  onTaskHasDetailsKnown?: (taskId: string, hasDetails: boolean) => void;
  onTaskRenamed: (taskId: string, name: string) => void;
  onDueDateUpdated: (
    taskId: string,
    dueDate: string | null,
    dueTime?: {
      dueTimeMinutes: number | null;
      dueDurationMinutes: number | null;
      dueTimeZone: string;
    },
  ) => void;
  onRecurrenceUpdated?: (taskId: string, recurrenceRule: string | null) => void;
  onSaveTaskRecurrence?: (
    taskId: string,
    rule: TaskRecurrenceRule | null,
  ) => Promise<void>;
  onToggleTask?: (taskId: string) => void;
};

type CalendarTaskModalProps = {
  taskId: string;
  taskSnapshot?: CalendarTaskSnapshot | null;
  anchorRect?: CalendarTaskModalAnchorRect | null;
  isNewTaskDraft?: boolean;
  /** Sidebar hover: centered modal without blocking the rest of the calendar. */
  isHoverPreview?: boolean;
  hoverPreviewVisible?: boolean;
  /** When false, no dimming overlay (e.g. calendar sidebar task list). */
  showBackdrop?: boolean;
  /** Clip the dimming layer so an open task sidebar stays undimmed. */
  sidebarBackdropClip?: {
    enabled: boolean;
    sidebarRef: RefObject<HTMLElement | null>;
    sidebarPosition: "left" | "right";
  };
  onHoverPreviewPointerEnter?: () => void;
  onHoverPreviewPointerLeave?: () => void;
  /** Schedule order (e.g. sidebar upcoming list) for header prev/next controls. */
  navigableTaskIds?: string[];
  onNavigateTask?: (taskId: string) => void;
  onNewTaskDraftComplete?: () => void;
  onClose: () => void;
  /** Leave modal and show this task in the list + details panel layout. */
  onExpandToTaskPanel?: (taskId: string) => void | Promise<void>;
  /**
   * Use full-size task modal (not the compact recurring popup beside a grid block).
   * Set when opening from the calendar task sidebar / right panel.
   */
  preferStandardTaskModalLayout?: boolean;
} & CalendarTaskEditorCallbacks;

export function CalendarTaskModal({
  taskId,
  taskSnapshot = null,
  anchorRect: _anchorRect = null,
  isNewTaskDraft: isNewTaskDraftProp = false,
  isHoverPreview = false,
  hoverPreviewVisible = true,
  showBackdrop = true,
  sidebarBackdropClip,
  onHoverPreviewPointerEnter,
  onHoverPreviewPointerLeave,
  navigableTaskIds,
  onNavigateTask,
  onNewTaskDraftComplete,
  onClose,
  onExpandToTaskPanel,
  preferStandardTaskModalLayout = false,
  onDetailsSaved,
  onTaskHasDetailsKnown,
  onTaskRenamed,
  onDueDateUpdated,
  onRecurrenceUpdated,
  onSaveTaskRecurrence,
  onToggleTask,
}: CalendarTaskModalProps) {
  const [focusNoteAtEndRequest, setFocusNoteAtEndRequest] = useState(0);
  const [isImagePreviewOpen, setIsImagePreviewOpen] = useState(false);
  const [imagePreviewCloseRequest, setImagePreviewCloseRequest] = useState(0);
  const [minimizedTransform, setMinimizedTransform] = useState<string | null>(
    null,
  );
  const [isRestoringFromImagePreview, setIsRestoringFromImagePreview] =
    useState(false);
  const wasMinimizedForImagePreviewRef = useRef(false);
  const imagePreviewMinimizedTransformRef = useRef<string | null>(null);
  const detailsSaveControllerRef = useRef<TaskDetailsSaveController | null>(null);
  const pendingEmptyNewTaskDraftIdRef = useRef<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  const [isClosing, setIsClosing] = useState(false);
  const skipTaskContentSwitchAnimationRef = useRef(true);
  const pendingContentSwitchTaskIdRef = useRef<string | null>(null);
  const contentSwitchStartedAtRef = useRef(0);
  const modalActions = useCalendarTaskModalActions();
  const [displayedTaskId, setDisplayedTaskId] = useState(taskId);
  const [contentSwitchPhase, setContentSwitchPhase] = useState<
    "idle" | "out" | "in"
  >("idle");
  const modalTask = useCalendarTaskModalTask(displayedTaskId);
  const isNewTaskDraft = useMemo(
    () =>
      isNewTaskDraftProp ||
      (!isHoverPreview &&
        isCalendarNewTaskModalDraft(
          taskId,
          modalTask?.name ?? taskSnapshot?.name,
          null,
        )),
    [
      isHoverPreview,
      isNewTaskDraftProp,
      modalTask?.name,
      taskId,
      taskSnapshot?.name,
    ],
  );
  const shouldAnimateTaskContentSwitch = !isHoverPreview && !isNewTaskDraft;
  const hasRecurrenceRule = useMemo(
    () =>
      Boolean(
        parseRecurrenceRule(
          modalTask?.recurrenceRule ?? taskSnapshot?.recurrenceRule,
        ),
      ),
    [modalTask?.recurrenceRule, taskSnapshot?.recurrenceRule],
  );
  const isRecurringCalendarModal = useMemo(
    () =>
      Boolean(hasRecurrenceRule && !isHoverPreview && !isNewTaskDraft),
    [hasRecurrenceRule, isHoverPreview, isNewTaskDraft],
  );
  const useCompactRecurringModalLayout =
    isRecurringCalendarModal && !preferStandardTaskModalLayout;
  const [viewportSize, setViewportSize] = useState(() => ({
    height:
      typeof window !== "undefined" ? window.innerHeight : 900,
    width: typeof window !== "undefined" ? window.innerWidth : 1200,
  }));

  useEffect(() => {
    function syncViewportSize() {
      setViewportSize({
        height: window.innerHeight,
        width: window.innerWidth,
      });
    }

    syncViewportSize();
    window.addEventListener("resize", syncViewportSize);
    return () => window.removeEventListener("resize", syncViewportSize);
  }, []);

  const gridCreateAnchorRect = useMemo(() => {
    if (
      !isNewTaskDraft ||
      isHoverPreview ||
      preferStandardTaskModalLayout
    ) {
      return null;
    }

    return (
      peekCalendarTaskEditorSession(displayedTaskId)?.anchorRect ?? null
    );
  }, [
    displayedTaskId,
    isHoverPreview,
    isNewTaskDraft,
    preferStandardTaskModalLayout,
  ]);
  const isNewTaskGridPopup = Boolean(gridCreateAnchorRect);
  const useCompactPopupModalLayout =
    useCompactRecurringModalLayout || isNewTaskGridPopup;
  const calendarTaskModalWidthPx = useCompactPopupModalLayout
    ? CALENDAR_RECURRING_TASK_POPUP_WIDTH_PX
    : getCalendarTaskModalWidthPx(viewportSize.height, viewportSize.width);
  const calendarTaskModalHeightPx = useCompactPopupModalLayout
    ? CALENDAR_RECURRING_TASK_POPUP_HEIGHT_PX
    : getCalendarTaskModalHeightPx(viewportSize.height);
  const [recurringPopupStyle, setRecurringPopupStyle] =
    useState<CSSProperties | null>(null);
  const [recurrenceOccurrenceDateKey, setRecurrenceOccurrenceDateKey] = useState<
    string | null
  >(null);
  const recurringSideAnchorRect = useMemo(() => {
    if (isHoverPreview || isNewTaskDraft || !hasRecurrenceRule) {
      return null;
    }

    const session = peekCalendarTaskEditorSession(displayedTaskId);
    const occurrenceKey =
      session?.occurrenceDateKey ?? recurrenceOccurrenceDateKey;
    const liveTarget = findCalendarTaskCloseTarget(
      displayedTaskId,
      occurrenceKey,
    );
    return liveTarget?.rect ?? session?.anchorRect ?? null;
  }, [
    displayedTaskId,
    hasRecurrenceRule,
    isHoverPreview,
    isNewTaskDraft,
    recurrenceOccurrenceDateKey,
  ]);
  const isRecurringSidePopup = Boolean(
    hasRecurrenceRule &&
      !isHoverPreview &&
      !isNewTaskDraft &&
      recurringSideAnchorRect &&
      !preferStandardTaskModalLayout,
  );
  const isCalendarAnchoredPopup = isRecurringSidePopup || isNewTaskGridPopup;
  const anchoredPopupAnchorRect = isRecurringSidePopup
    ? recurringSideAnchorRect
    : gridCreateAnchorRect;
  const showPinnedModalBackdrop =
    showBackdrop && !isCalendarAnchoredPopup;
  const navPreviewClearTimerRef = useRef<number | null>(null);
  const [navigationPreview, setNavigationPreview] = useState<{
    task: TaskListItem;
    anchorRect: DOMRect;
  } | null>(null);
  const displayedTaskSnapshot = useMemo(() => {
    const fromTasks = getCalendarTaskSnapshot(
      displayedTaskId,
      modalActions?.tasks ?? [],
    );
    if (fromTasks) return fromTasks;
    if (displayedTaskId === taskId) return taskSnapshot;
    return taskSnapshot;
  }, [displayedTaskId, modalActions?.tasks, taskId, taskSnapshot]);

  useEffect(() => {
    const session = peekCalendarTaskEditorSession(displayedTaskId);
    if (session?.occurrenceDateKey) {
      setRecurrenceOccurrenceDateKey(session.occurrenceDateKey);
      return;
    }

    const dueDate =
      modalTask?.dueDate ?? displayedTaskSnapshot?.dueDate ?? null;
    setRecurrenceOccurrenceDateKey(dueDate ? dueDate.slice(0, 10) : null);
  }, [
    displayedTaskId,
    displayedTaskSnapshot?.dueDate,
    modalTask?.dueDate,
  ]);

  const isTaskContentSwitching = contentSwitchPhase !== "idle";

  const registerDetailsSaveController = useCallback(
    (controller: TaskDetailsSaveController | null) => {
      detailsSaveControllerRef.current = controller;
    },
    [],
  );

  useEffect(() => {
    if (isNewTaskDraft) {
      pendingEmptyNewTaskDraftIdRef.current = taskId;
    }
  }, [isNewTaskDraft, taskId]);

  const onDeleteTaskRef = useRef(modalActions?.onDeleteTask);
  const onNewTaskDraftCompleteRef = useRef(onNewTaskDraftComplete);
  useEffect(() => {
    onDeleteTaskRef.current = modalActions?.onDeleteTask;
    onNewTaskDraftCompleteRef.current = onNewTaskDraftComplete;
  });

  useEffect(() => {
    return () => {
      const draftId = pendingEmptyNewTaskDraftIdRef.current;
      if (!draftId) return;

      const saveController = detailsSaveControllerRef.current;
      if (saveController?.hasCreateTitle?.() === true) {
        pendingEmptyNewTaskDraftIdRef.current = null;
        void saveController.flushSave();
        return;
      }

      pendingEmptyNewTaskDraftIdRef.current = null;
      void onDeleteTaskRef.current?.(draftId);
      onNewTaskDraftCompleteRef.current?.();
    };
  }, []);

  const deleteEmptyNewTaskDraft = useCallback(async (): Promise<boolean> => {
    if (!isNewTaskDraft) return false;
    if (detailsSaveControllerRef.current?.hasCreateTitle?.() === true) {
      return false;
    }
    pendingEmptyNewTaskDraftIdRef.current = null;
    await modalActions?.onDeleteTask?.(taskId);
    onNewTaskDraftComplete?.();
    return true;
  }, [
    isNewTaskDraft,
    modalActions,
    onNewTaskDraftComplete,
    taskId,
  ]);

  const handleClose = useCallback(async () => {
    if (await deleteEmptyNewTaskDraft()) {
      onClose();
      return;
    }
    pendingEmptyNewTaskDraftIdRef.current = null;
    await detailsSaveControllerRef.current?.flushSave();
    onClose();
  }, [deleteEmptyNewTaskDraft, onClose]);

  // Modal -> calendar item: a ghost in the modal's color shrinks into the
  // related calendar item while the modal and backdrop fade out. Falls back to
  // a plain close when there is no visible item to shrink into.
  const handleCloseAnimated = useCallback(async () => {
    if (isClosing) return;
    if (isCalendarAnchoredPopup) {
      await handleClose();
      return;
    }

    const dialog = dialogRef.current;
    const container = dialog?.parentElement;
    const canAnimate =
      !isHoverPreview &&
      !isNewTaskDraft &&
      showPinnedModalBackdrop &&
      !isImagePreviewOpen &&
      dialog &&
      container &&
      typeof dialog.animate === "function" &&
      !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const target = canAnimate
      ? findCalendarTaskCloseTarget(displayedTaskId)
      : null;

    if (!canAnimate || !dialog || !container || !target) {
      await handleClose();
      return;
    }

    const source = dialog.getBoundingClientRect();
    if (source.width <= 0 || source.height <= 0) {
      await handleClose();
      return;
    }

    setIsClosing(true);

    const surface =
      dialog.querySelector<HTMLElement>(".task-details-panel-background") ??
      dialog;
    const sourceBackground = window.getComputedStyle(surface).backgroundColor;
    const sourceRadius = window.getComputedStyle(dialog).borderTopLeftRadius;

    const ghost = document.createElement("div");
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, {
      position: "fixed",
      zIndex: "5",
      pointerEvents: "none",
      left: `${source.left}px`,
      top: `${source.top}px`,
      width: `${source.width}px`,
      height: `${source.height}px`,
      backgroundColor: sourceBackground,
      borderRadius: sourceRadius,
    });
    container.insertBefore(ghost, dialog);

    const timing = {
      duration: CALENDAR_TASK_MODAL_CLOSE_TRANSITION_MS,
      easing: CALENDAR_TASK_MODAL_CLOSE_TRANSITION_EASING,
      fill: "forwards" as const,
    };

    const ghostAnimation = ghost.animate(
      [
        {
          left: `${source.left}px`,
          top: `${source.top}px`,
          width: `${source.width}px`,
          height: `${source.height}px`,
          backgroundColor: sourceBackground,
          borderRadius: sourceRadius,
          boxShadow: "0 10px 23px rgba(0, 0, 0, 0.09)",
        },
        {
          left: `${target.rect.left}px`,
          top: `${target.rect.top}px`,
          width: `${target.rect.width}px`,
          height: `${target.rect.height}px`,
          backgroundColor: target.backgroundColor,
          borderRadius: target.borderRadius,
          boxShadow: "0 0 0 rgba(0, 0, 0, 0)",
        },
      ],
      timing,
    );

    playCalendarTaskCloseDisperse({
      source,
      target: target.rect,
      sourceColor: sourceBackground,
      targetColor: target.backgroundColor,
      shrinkDurationMs: CALENDAR_TASK_MODAL_CLOSE_TRANSITION_MS,
    });

    // Real modal content fades out early so the ghost reads as the shrinking shape.
    dialog.animate(
      [{ opacity: 1 }, { opacity: 0, offset: 0.6 }, { opacity: 0 }],
      { ...timing, easing: "linear" },
    );
    backdropRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], {
      ...timing,
      easing: "ease-out",
    });

    const animationFinished = ghostAnimation.finished.catch(() => undefined);
    const saved = detailsSaveControllerRef.current?.flushSave();
    await Promise.all([animationFinished, saved]);
    onClose();
  }, [
    displayedTaskId,
    handleClose,
    isClosing,
    isHoverPreview,
    isImagePreviewOpen,
    isCalendarAnchoredPopup,
    isNewTaskDraft,
    onClose,
    showPinnedModalBackdrop,
  ]);

  const handleMarkTaskComplete = useCallback(
    async (toggleTaskId: string) => {
      if (
        isNewTaskDraft &&
        detailsSaveControllerRef.current?.hasCreateTitle?.() === false
      ) {
        await deleteEmptyNewTaskDraft();
        onClose();
        return;
      }
      await detailsSaveControllerRef.current?.flushSave();
      onToggleTask?.(toggleTaskId);
      onClose();
    },
    [deleteEmptyNewTaskDraft, isNewTaskDraft, onClose, onToggleTask],
  );

  const handleCreateNewTask = useCallback(async () => {
    if (detailsSaveControllerRef.current?.hasCreateTitle?.() === false) {
      return;
    }
    await detailsSaveControllerRef.current?.flushSave();
    pendingEmptyNewTaskDraftIdRef.current = null;
    onNewTaskDraftComplete?.();
    onClose();
  }, [onClose, onNewTaskDraftComplete]);

  const modalCreateAction = useMemo(
    () =>
      isNewTaskDraft
        ? {
            label: "Create",
            onClick: handleCreateNewTask,
          }
        : null,
    [handleCreateNewTask, isNewTaskDraft],
  );

  const navigableIndex =
    navigableTaskIds?.indexOf(taskId) ?? -1;

  const handleNavigateToTask = useCallback(
    async (targetTaskId: string) => {
      setNavigationPreview(null);
      if (
        shouldAnimateTaskContentSwitch &&
        targetTaskId !== displayedTaskId &&
        contentSwitchPhase === "idle"
      ) {
        pendingContentSwitchTaskIdRef.current = targetTaskId;
        contentSwitchStartedAtRef.current = performance.now();
        setContentSwitchPhase("out");
      }
      await detailsSaveControllerRef.current?.flushSave();
      onNavigateTask?.(targetTaskId);
    },
    [
      contentSwitchPhase,
      displayedTaskId,
      onNavigateTask,
      shouldAnimateTaskContentSwitch,
    ],
  );

  const cancelNavigationPreviewClear = useCallback(() => {
    if (navPreviewClearTimerRef.current !== null) {
      window.clearTimeout(navPreviewClearTimerRef.current);
      navPreviewClearTimerRef.current = null;
    }
  }, []);

  const handleNavigationPreviewChange = useCallback(
    (previewTaskId: string | null, anchor?: DOMRect) => {
      cancelNavigationPreviewClear();
      if (previewTaskId && anchor) {
        const task =
          modalActions?.tasks.find((item) => item.id === previewTaskId) ??
          null;
        if (!task) {
          setNavigationPreview(null);
          return;
        }
        setNavigationPreview({
          task,
          anchorRect: DOMRect.fromRect(anchor),
        });
        return;
      }

      navPreviewClearTimerRef.current = window.setTimeout(() => {
        setNavigationPreview(null);
        navPreviewClearTimerRef.current = null;
      }, CALENDAR_SIDEBAR_HOVER_PREVIEW_CLEAR_MS);
    },
    [cancelNavigationPreviewClear, modalActions?.tasks],
  );

  const handleNavigationPreviewPointerEnter = useCallback(() => {
    cancelNavigationPreviewClear();
  }, [cancelNavigationPreviewClear]);

  const handleNavigationPreviewPointerLeave = useCallback(() => {
    handleNavigationPreviewChange(null);
  }, [handleNavigationPreviewChange]);

  const handleNavigationPreviewOpen = useCallback(
    (targetTaskId: string) => {
      cancelNavigationPreviewClear();
      setNavigationPreview(null);
      void handleNavigateToTask(targetTaskId);
    },
    [cancelNavigationPreviewClear, handleNavigateToTask],
  );

  useEffect(() => {
    return () => {
      cancelNavigationPreviewClear();
    };
  }, [cancelNavigationPreviewClear]);

  useEffect(() => {
    setNavigationPreview(null);
  }, [taskId]);

  const handleExpandToTaskPanel = useCallback(() => {
    if (!onExpandToTaskPanel || isNewTaskDraft || isHoverPreview) return;
    void onExpandToTaskPanel(displayedTaskId);
  }, [
    displayedTaskId,
    isHoverPreview,
    isNewTaskDraft,
    onExpandToTaskPanel,
  ]);

  const modalTaskNavigation = useMemo(() => {
    if (
      isNewTaskDraft ||
      !navigableTaskIds?.length ||
      navigableIndex < 0 ||
      !onNavigateTask
    ) {
      return null;
    }

    const canGoPrevious = navigableIndex > 0;
    const canGoNext = navigableIndex < navigableTaskIds.length - 1;
    const taskById = new Map(
      modalActions?.tasks.map((task) => [task.id, task] as const) ?? [],
    );
    const previousTaskId = canGoPrevious
      ? navigableTaskIds[navigableIndex - 1]
      : null;
    const nextTaskId = canGoNext
      ? navigableTaskIds[navigableIndex + 1]
      : null;
    const previousTask = previousTaskId
      ? (taskById.get(previousTaskId) ?? null)
      : null;
    const nextTask = nextTaskId ? (taskById.get(nextTaskId) ?? null) : null;

    return {
      canGoPrevious,
      canGoNext,
      previousTaskId,
      nextTaskId,
      previousTaskTitle: previousTask?.name ?? null,
      nextTaskTitle: nextTask?.name ?? null,
      previousTask,
      nextTask,
      onNavigationPreviewChange: handleNavigationPreviewChange,
      onPrevious:
        canGoPrevious && !isTaskContentSwitching
          ? () => void handleNavigateToTask(navigableTaskIds[navigableIndex - 1])
          : undefined,
      onNext:
        canGoNext && !isTaskContentSwitching
          ? () => void handleNavigateToTask(navigableTaskIds[navigableIndex + 1])
          : undefined,
    };
  }, [
    handleNavigateToTask,
    handleNavigationPreviewChange,
    isNewTaskDraft,
    isTaskContentSwitching,
    modalActions?.tasks,
    navigableIndex,
    navigableTaskIds,
    onNavigateTask,
  ]);

  const modalFooterConfig = useMemo(
    () =>
      modalActions
        ? {
            listId: modalTask?.listId ?? null,
            priority: modalTask?.priority ?? null,
            assignedLabelIds: modalTask?.labels.map((label) => label.id) ?? [],
            lists: modalActions.lists,
            labels: modalActions.labels,
            onSetTaskPriority: modalActions.onSetTaskPriority,
            onToggleTaskLabel: modalActions.onToggleTaskLabel,
            onLabelsChanged: modalActions.onLabelsChanged,
            onMoveTaskToList: modalActions.onMoveTaskToList,
            onDeleteTask: modalActions.onDeleteTask
              ? async (deletedTaskId: string) => {
                  await modalActions.onDeleteTask?.(deletedTaskId);
                  await handleClose();
                }
              : undefined,
            onDeleteRecurringOccurrence:
              hasRecurrenceRule &&
              recurrenceOccurrenceDateKey &&
              modalActions.onDeleteRecurringOccurrence
                ? async (deletedTaskId: string, occurrenceDateKey: string) => {
                    await modalActions.onDeleteRecurringOccurrence?.(
                      deletedTaskId,
                      occurrenceDateKey,
                    );
                    await handleClose();
                  }
                : undefined,
            recurrenceOccurrenceDateKey:
              hasRecurrenceRule && recurrenceOccurrenceDateKey
                ? recurrenceOccurrenceDateKey
                : null,
            showLabelsAfterCopyLink: true,
            openMenusOnHover: true,
            fixCopyLinkAtTwoThirds: true,
            hideDelete: isNewTaskDraft,
            deleteButtonVariant: "icon" as const,
          }
        : null,
    [
      handleClose,
      hasRecurrenceRule,
      isNewTaskDraft,
      modalActions,
      modalTask,
      recurrenceOccurrenceDateKey,
    ],
  );

  useEffect(() => {
    if (skipTaskContentSwitchAnimationRef.current) {
      skipTaskContentSwitchAnimationRef.current = false;
      setDisplayedTaskId(taskId);
      setContentSwitchPhase("idle");
      pendingContentSwitchTaskIdRef.current = null;
      return;
    }

    if (!shouldAnimateTaskContentSwitch) {
      setDisplayedTaskId(taskId);
      setContentSwitchPhase("idle");
      pendingContentSwitchTaskIdRef.current = null;
      return;
    }

    if (taskId === displayedTaskId) return;

    if (contentSwitchPhase === "idle") {
      pendingContentSwitchTaskIdRef.current = taskId;
      contentSwitchStartedAtRef.current = performance.now();
      setContentSwitchPhase("out");
    }
  }, [
    contentSwitchPhase,
    displayedTaskId,
    shouldAnimateTaskContentSwitch,
    taskId,
  ]);

  useEffect(() => {
    if (contentSwitchPhase !== "out") return;

    const pendingTaskId = pendingContentSwitchTaskIdRef.current;
    if (!pendingTaskId || taskId !== pendingTaskId) return;

    const elapsed = performance.now() - contentSwitchStartedAtRef.current;
    const remaining = Math.max(
      0,
      CALENDAR_TASK_MODAL_CONTENT_SWITCH_MS - elapsed,
    );

    const timer = window.setTimeout(() => {
      setDisplayedTaskId(taskId);
      setContentSwitchPhase("in");
    }, remaining);

    return () => window.clearTimeout(timer);
  }, [contentSwitchPhase, taskId]);

  useEffect(() => {
    if (contentSwitchPhase !== "in") return;

    const timer = window.setTimeout(() => {
      setContentSwitchPhase("idle");
      pendingContentSwitchTaskIdRef.current = null;
    }, CALENDAR_TASK_MODAL_CONTENT_SWITCH_MS);

    return () => window.clearTimeout(timer);
  }, [contentSwitchPhase]);

  useEffect(() => {
    if (isHoverPreview || !isNewTaskDraft) return;

    const frame = window.requestAnimationFrame(() => {
      setContentSwitchPhase("in");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isHoverPreview, isNewTaskDraft, taskId]);

  useEffect(() => {
    if (isHoverPreview) return;
    setFocusNoteAtEndRequest((current) => current + 1);
  }, [displayedTaskId, isHoverPreview]);

  useLayoutEffect(() => {
    if (!isCalendarAnchoredPopup || !anchoredPopupAnchorRect) {
      setRecurringPopupStyle(null);
      return;
    }

    const fallbackAnchorRect = anchoredPopupAnchorRect;

    function resolveCalendarBounds(): { left: number; right: number } | undefined {
      const gridBounds = resolveCalendarGridContentBounds();
      let left = gridBounds?.left;
      let right = gridBounds?.right;

      const sidebar = sidebarBackdropClip?.sidebarRef.current;
      if (sidebarBackdropClip?.enabled && sidebar) {
        const sidebarRect = sidebar.getBoundingClientRect();
        if (sidebarBackdropClip.sidebarPosition === "right") {
          right =
            right === undefined
              ? sidebarRect.left
              : Math.min(right, sidebarRect.left);
        } else {
          left =
            left === undefined
              ? sidebarRect.right
              : Math.max(left, sidebarRect.right);
        }
      }

      if (left === undefined || right === undefined) {
        return gridBounds;
      }

      return { left, right };
    }

    function resolveAnchorRect(): CalendarTaskModalAnchorRect {
      if (isNewTaskGridPopup) {
        return (
          peekCalendarTaskEditorSession(displayedTaskId)?.anchorRect ??
          fallbackAnchorRect
        );
      }

      const session = peekCalendarTaskEditorSession(displayedTaskId);
      const occurrenceKey =
        session?.occurrenceDateKey ?? recurrenceOccurrenceDateKey;
      const liveTarget = findCalendarTaskCloseTarget(
        displayedTaskId,
        occurrenceKey,
      );
      return liveTarget?.rect ?? fallbackAnchorRect;
    }

    function updatePosition() {
      setRecurringPopupStyle(
        computeCalendarRecurringTaskPopupStyle(
          resolveAnchorRect(),
          resolveCalendarBounds(),
        ),
      );
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [
    anchoredPopupAnchorRect,
    displayedTaskId,
    isCalendarAnchoredPopup,
    isNewTaskGridPopup,
    recurrenceOccurrenceDateKey,
    sidebarBackdropClip?.enabled,
    sidebarBackdropClip?.sidebarPosition,
    sidebarBackdropClip?.sidebarRef,
  ]);

  useEffect(() => {
    if (isHoverPreview || !showPinnedModalBackdrop) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      void handleCloseAnimated();
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleCloseAnimated, isHoverPreview, showPinnedModalBackdrop]);

  const clipSidebarBackdrop =
    showPinnedModalBackdrop &&
    !isHoverPreview &&
    sidebarBackdropClip?.enabled === true;

  const [backdropClipStyle, setBackdropClipStyle] =
    useState<CSSProperties | null>(null);

  const allowBackgroundInteraction = isHoverPreview || !showPinnedModalBackdrop;
  const leaveSidebarInteractive =
    clipSidebarBackdrop && !allowBackgroundInteraction;

  const dialogClassName = isHoverPreview
    ? "calendar-task-modal relative z-10 flex h-auto min-h-0 max-h-[calc(100vh-48px)] flex-col overflow-hidden bg-[var(--panel-text-task-modal-chrome-background)] dark:bg-zinc-950"
    : "calendar-task-modal relative z-10 flex h-[min(var(--calendar-task-modal-height),calc(100vh-48px))] min-h-0 flex-col overflow-hidden bg-[var(--panel-text-task-modal-chrome-background)] dark:bg-zinc-950";

  useLayoutEffect(() => {
    dialogRef.current?.scrollTo({ top: 0 });
  }, [taskId]);

  // Calendar item -> modal: a ghost in the item's color grows from the clicked
  // item's rectangle to the modal's rectangle while the modal fades in on top.
  useLayoutEffect(() => {
    if (isHoverPreview || isNewTaskDraft || !showPinnedModalBackdrop) return;

    const dialog = dialogRef.current;
    const container = dialog?.parentElement;
    if (!dialog || !container || typeof dialog.animate !== "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const origin = peekCalendarTaskOpenOrigin();
    if (!origin) return;

    const target = dialog.getBoundingClientRect();
    if (target.width <= 0 || target.height <= 0) return;

    const surface =
      dialog.querySelector<HTMLElement>(".task-details-panel-background") ??
      dialog;
    const targetBackground = window.getComputedStyle(surface).backgroundColor;
    const targetRadius = window.getComputedStyle(dialog).borderTopLeftRadius;

    const ghost = document.createElement("div");
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, {
      position: "fixed",
      zIndex: "5",
      pointerEvents: "none",
      left: `${origin.rect.left}px`,
      top: `${origin.rect.top}px`,
      width: `${origin.rect.width}px`,
      height: `${origin.rect.height}px`,
      backgroundColor: origin.backgroundColor,
      borderRadius: origin.borderRadius,
    });
    container.insertBefore(ghost, dialog);

    const ghostAnimation = ghost.animate(
      [
        {
          left: `${origin.rect.left}px`,
          top: `${origin.rect.top}px`,
          width: `${origin.rect.width}px`,
          height: `${origin.rect.height}px`,
          backgroundColor: origin.backgroundColor,
          borderRadius: origin.borderRadius,
          boxShadow: "0 0 0 rgba(0, 0, 0, 0)",
        },
        {
          left: `${target.left}px`,
          top: `${target.top}px`,
          width: `${target.width}px`,
          height: `${target.height}px`,
          backgroundColor: targetBackground,
          borderRadius: targetRadius,
          boxShadow: "0 10px 23px rgba(0, 0, 0, 0.09)",
        },
      ],
      {
        duration: CALENDAR_TASK_MODAL_OPEN_TRANSITION_MS,
        easing: CALENDAR_TASK_MODAL_OPEN_TRANSITION_EASING,
        fill: "forwards",
      },
    );
    ghostAnimation.onfinish = () => ghost.remove();

    // Hold the real modal back until the ghost is nearly full size, then fade in.
    const dialogAnimation = dialog.animate(
      [{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }],
      {
        duration: CALENDAR_TASK_MODAL_OPEN_TRANSITION_MS,
        easing: "linear",
        fill: "backwards",
      },
    );

    return () => {
      ghostAnimation.cancel();
      dialogAnimation.cancel();
      ghost.remove();
    };
  }, [isHoverPreview, isNewTaskDraft, showPinnedModalBackdrop]);

  /** While an image preview covers the modal, shrink it to a small clickable chip bottom-right. */
  const isMinimizedForImagePreview = isImagePreviewOpen && !isHoverPreview;
  const isImagePreviewModalAnimating =
    isMinimizedForImagePreview || isRestoringFromImagePreview;
  const imagePreviewModalTransformMs = isRestoringFromImagePreview
    ? CALENDAR_TASK_MODAL_IMAGE_PREVIEW_RESTORE_MS
    : CALENDAR_TASK_MODAL_IMAGE_PREVIEW_MINIMIZE_MS;
  const imagePreviewModalTransformEasing = isRestoringFromImagePreview
    ? CALENDAR_TASK_MODAL_IMAGE_PREVIEW_RESTORE_EASING
    : CALENDAR_TASK_MODAL_IMAGE_PREVIEW_MINIMIZE_EASING;
  const imagePreviewChipBoxShadow = "0 12px 36px rgba(0, 0, 0, 0.35)";

  useEffect(() => {
    if (isMinimizedForImagePreview) {
      wasMinimizedForImagePreviewRef.current = true;
      setIsRestoringFromImagePreview(false);
      return;
    }

    if (wasMinimizedForImagePreviewRef.current) {
      wasMinimizedForImagePreviewRef.current = false;
      setIsRestoringFromImagePreview(true);
    }
  }, [isMinimizedForImagePreview]);

  useEffect(() => {
    if (!isRestoringFromImagePreview) return;

    const timer = window.setTimeout(
      () => setIsRestoringFromImagePreview(false),
      CALENDAR_TASK_MODAL_IMAGE_PREVIEW_RESTORE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [isRestoringFromImagePreview]);

  useLayoutEffect(() => {
    if (!isMinimizedForImagePreview) {
      const chipTransform = imagePreviewMinimizedTransformRef.current;
      if (chipTransform) {
        setMinimizedTransform(chipTransform);

        let releaseFrame: number | undefined;
        const holdFrame = window.requestAnimationFrame(() => {
          releaseFrame = window.requestAnimationFrame(() => {
            setMinimizedTransform(null);
            imagePreviewMinimizedTransformRef.current = null;
          });
        });

        return () => {
          window.cancelAnimationFrame(holdFrame);
          if (releaseFrame !== undefined) {
            window.cancelAnimationFrame(releaseFrame);
          }
        };
      }

      setMinimizedTransform(null);
      return;
    }

    function updateMinimizedTransform() {
      const dialog = dialogRef.current;
      if (!dialog) return;

      const width = dialog.offsetWidth;
      const height = dialog.offsetHeight;
      if (width === 0 || height === 0) return;

      const scale = CALENDAR_TASK_MODAL_MINIMIZED_WIDTH_PX / width;
      const scaledHeight = height * scale;
      // The dialog is centered in the viewport (symmetric padding), so offsets are
      // measured from the viewport center to the target chip center.
      const targetCenterX =
        window.innerWidth -
        CALENDAR_TASK_MODAL_MINIMIZED_MARGIN_PX -
        CALENDAR_TASK_MODAL_MINIMIZED_WIDTH_PX / 2;
      const targetCenterY =
        window.innerHeight -
        CALENDAR_TASK_MODAL_MINIMIZED_MARGIN_PX -
        scaledHeight / 2;
      const dx = targetCenterX - window.innerWidth / 2;
      const dy = targetCenterY - window.innerHeight / 2;

      const next = `translate(${dx}px, ${dy}px) scale(${scale})`;
      imagePreviewMinimizedTransformRef.current = next;
      setMinimizedTransform(next);
    }

    updateMinimizedTransform();
    window.addEventListener("resize", updateMinimizedTransform);
    return () => window.removeEventListener("resize", updateMinimizedTransform);
  }, [isMinimizedForImagePreview]);

  const handleRestoreFromImagePreview = useCallback(() => {
    setImagePreviewCloseRequest((current) => current + 1);
  }, []);

  useLayoutEffect(() => {
    const clipConfig = sidebarBackdropClip;
    if (!clipSidebarBackdrop || !clipConfig) {
      setBackdropClipStyle(null);
      return;
    }

    const { sidebarRef, sidebarPosition } = clipConfig;

    function updateBackdropClip() {
      setBackdropClipStyle(
        getCalendarSidebarBackdropClipStyle(
          sidebarRef.current,
          sidebarPosition,
        ),
      );
    }

    updateBackdropClip();

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => updateBackdropClip())
        : null;
    if (observer && sidebarRef.current) {
      observer.observe(sidebarRef.current);
    }

    window.addEventListener("resize", updateBackdropClip);
    window.addEventListener("scroll", updateBackdropClip, true);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateBackdropClip);
      window.removeEventListener("scroll", updateBackdropClip, true);
    };
  }, [clipSidebarBackdrop, sidebarBackdropClip]);

  return createPortal(
    <div
      className={`fixed inset-0 ${
        isCalendarAnchoredPopup ? "" : "flex items-center justify-center"
      } ${isImagePreviewModalAnimating ? "z-[10080]" : "z-[10050]"} ${
        isCalendarAnchoredPopup ||
        allowBackgroundInteraction ||
        leaveSidebarInteractive ||
        isMinimizedForImagePreview ||
        isClosing
          ? "pointer-events-none"
          : ""
      }`}
      style={
        isCalendarAnchoredPopup
          ? undefined
          : { padding: CALENDAR_TASK_MODAL_VIEWPORT_PADDING_PX }
      }
    >
      {showPinnedModalBackdrop ? (
        isHoverPreview ? (
          <div
            className={`pointer-events-none fixed inset-0 ${CALENDAR_TASK_MODAL_HOVER_BACKDROP_CLASS}`}
            aria-hidden
          />
        ) : (
          <button
            ref={backdropRef}
            type="button"
            aria-label="Close task editor"
            className={`calendar-task-modal-backdrop-fade-in fixed ${CALENDAR_TASK_MODAL_PINNED_BACKDROP_CLASS} ${
              isMinimizedForImagePreview
                ? "pointer-events-none invisible"
                : leaveSidebarInteractive
                  ? "pointer-events-auto"
                  : ""
            } ${backdropClipStyle ? "" : "inset-0"}`}
            tabIndex={isMinimizedForImagePreview ? -1 : undefined}
            style={backdropClipStyle ?? undefined}
            onClick={() => void handleCloseAnimated()}
          />
        )
      ) : null}

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal={allowBackgroundInteraction ? undefined : true}
        aria-label={isHoverPreview ? "Task preview" : "Edit task"}
        className={`${dialogClassName} ${
          isCalendarAnchoredPopup ? "calendar-task-modal--recurring-popup" : ""
        } ${
          useCompactRecurringModalLayout && !isCalendarAnchoredPopup
            ? "calendar-task-modal--recurring"
            : ""
        } ${
          isHoverPreview
            ? `${hoverPreviewVisible ? "pointer-events-auto" : "pointer-events-none"} shadow-[0_10px_23px_rgba(0,0,0,0.09)] ring-1 ring-zinc-200/80 transition-[opacity,transform] ease-[cubic-bezier(0.22,1,0.36,1)] dark:ring-zinc-800 ${
                hoverPreviewVisible
                  ? "scale-100 opacity-100"
                  : "scale-[0.985] opacity-0"
              }`
            : isCalendarAnchoredPopup
              ? "pointer-events-auto shadow-[0_10px_23px_rgba(0,0,0,0.09)] ring-1 ring-zinc-200/80 dark:ring-zinc-800"
              : `transition-[transform,box-shadow] motion-reduce:transition-none ${
                  leaveSidebarInteractive ||
                  isMinimizedForImagePreview ||
                  isRestoringFromImagePreview ||
                  isCalendarAnchoredPopup
                    ? "pointer-events-auto"
                    : ""
                }`
        }`}
        style={{
          width: calendarTaskModalWidthPx,
          ...(useCompactPopupModalLayout
            ? {
                ["--calendar-task-modal-height" as string]: `${calendarTaskModalHeightPx}px`,
              }
            : null),
          ...(isCalendarAnchoredPopup ? (recurringPopupStyle ?? {}) : null),
          ...(isHoverPreview
            ? {
                minHeight: CALENDAR_TASK_MODAL_MIN_HEIGHT_PX,
                transitionDuration: `${CALENDAR_SIDEBAR_HOVER_PREVIEW_TRANSITION_MS}ms`,
              }
            : isCalendarAnchoredPopup
              ? null
              : {
                  ["--calendar-task-modal-height" as string]: `${calendarTaskModalHeightPx}px`,
                  transform: minimizedTransform ?? "none",
                  transformOrigin: "center center",
                  transitionDuration: `${imagePreviewModalTransformMs}ms`,
                  transitionTimingFunction: imagePreviewModalTransformEasing,
                  ...(isImagePreviewModalAnimating
                    ? { willChange: "transform" }
                    : null),
                  ...(isMinimizedForImagePreview || isRestoringFromImagePreview
                    ? { boxShadow: imagePreviewChipBoxShadow }
                    : null),
                }),
        }}
        onMouseDown={(event) => event.stopPropagation()}
        onMouseEnter={isHoverPreview ? onHoverPreviewPointerEnter : undefined}
        onMouseLeave={isHoverPreview ? onHoverPreviewPointerLeave : undefined}
      >
        {isMinimizedForImagePreview ? (
          <button
            type="button"
            aria-label="Restore task editor"
            title="Back to task"
            onClick={handleRestoreFromImagePreview}
            className="absolute inset-0 z-[60] cursor-pointer rounded-[inherit] border-0 bg-transparent p-0 transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400/70"
          />
        ) : null}
        <div
          inert={isMinimizedForImagePreview}
          className={`flex h-full min-h-0 flex-1 flex-col ${
            contentSwitchPhase === "out"
              ? "calendar-task-modal-content-transition--out"
              : contentSwitchPhase === "in"
                ? "calendar-task-modal-content-transition--in"
                : ""
          }`}
        >
          <TaskDetailsPanel
            taskId={displayedTaskId}
            taskSnapshot={displayedTaskSnapshot}
            layout="modal"
            focusNoteAtEndRequest={focusNoteAtEndRequest}
            registerSaveController={registerDetailsSaveController}
            onDetailsSaved={onDetailsSaved}
            onTaskHasDetailsKnown={onTaskHasDetailsKnown}
            onTaskRenamed={onTaskRenamed}
            onDueDateUpdated={onDueDateUpdated}
            onRecurrenceUpdated={onRecurrenceUpdated}
            onSaveTaskRecurrence={onSaveTaskRecurrence}
            onToggleTask={onToggleTask}
            onMarkTaskComplete={
              onToggleTask ? handleMarkTaskComplete : undefined
            }
            recurrenceOccurrenceDateKey={
              hasRecurrenceRule ? recurrenceOccurrenceDateKey : null
            }
            onCompleteRecurringOccurrence={
              hasRecurrenceRule &&
              recurrenceOccurrenceDateKey &&
              modalActions?.onCompleteRecurringOccurrence
                ? async (completedTaskId, occurrenceDateKey) => {
                    await modalActions.onCompleteRecurringOccurrence?.(
                      completedTaskId,
                      occurrenceDateKey,
                    );
                    await handleClose();
                  }
                : undefined
            }
            onClose={() => void handleCloseAnimated()}
            onExpandFromModal={
              onExpandToTaskPanel && !isNewTaskDraft && !isHoverPreview
                ? handleExpandToTaskPanel
                : undefined
            }
            modalFooterConfig={modalFooterConfig}
            modalCreateAction={modalCreateAction}
            modalTaskNavigation={modalTaskNavigation}
            hideModalFormatToggle
            hideModalHeaderInlineFormatting={isCalendarAnchoredPopup}
            isRecurringCalendarModal={useCompactRecurringModalLayout}
            onImagePreviewOpenChange={setIsImagePreviewOpen}
            imagePreviewCloseRequest={imagePreviewCloseRequest}
          />
        </div>
      </div>

      {navigationPreview ? (
        <CalendarModalNavigationTaskPreview
          task={navigationPreview.task}
          anchorRect={navigationPreview.anchorRect}
          onPointerEnter={handleNavigationPreviewPointerEnter}
          onPointerLeave={handleNavigationPreviewPointerLeave}
          onOpenTask={handleNavigationPreviewOpen}
        />
      ) : null}
    </div>,
    document.body,
  );
}

export function getCalendarTaskSnapshot(
  taskId: string,
  tasks: Array<{
    id: string;
    name: string;
    completed: boolean;
    isNote?: boolean;
    dueDate: string | null;
    dueTimeMinutes: number | null;
    dueDurationMinutes: number | null;
    dueTimeZone: string;
  }>,
): CalendarTaskSnapshot | null {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return null;

  return {
    name: task.name,
    completed: task.completed,
    isNote: task.isNote,
    dueDate: task.dueDate,
    dueTimeMinutes: task.dueTimeMinutes,
    dueDurationMinutes: task.dueDurationMinutes,
    dueTimeZone: task.dueTimeZone,
    recurrenceRule:
      "recurrenceRule" in task
        ? ((task as { recurrenceRule?: string | null }).recurrenceRule ?? null)
        : null,
  };
}
