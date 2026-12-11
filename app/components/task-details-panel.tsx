"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  BiLink,
  BiLeftArrowAlt,
  BiRedo,
  BiRevision,
  BiUndo,
} from "react-icons/bi";
import { MdKeyboardArrowUp, MdOutlineKeyboardArrowDown } from "react-icons/md";
import { TaskMarkCompleteAnimatedIcon } from "./task-mark-complete-icon";
import {
  LuCode,
  LuHeading1,
  LuHeading2,
  LuHeading3,
  LuHistory,
  LuPilcrow,
  LuRemoveFormatting,
  LuType,
  LuX,
} from "react-icons/lu";
import { RxEnterFullScreen, RxExitFullScreen } from "react-icons/rx";
import { HiItalic, HiOutlineNumberedList } from "react-icons/hi2";
import { VscChecklist } from "react-icons/vsc";
import {
  renameTask,
  updateTaskDueDate,
  updateTaskDueDateAndTime,
  updateTaskDueTime,
  updateTaskRecurrence,
} from "@/app/actions/todo";
import type { TaskRecurrenceRule } from "@/lib/task-recurrence";
import type { TaskListItem, TodoList } from "./todo-app";
import type { Label } from "./task-label-selector";
import {
  TaskRowContextMenu,
  type TaskRowContextMenuView,
} from "./task-row-context-menu";
import { PiDotsThreeBold, PiListBulletsThin } from "react-icons/pi";
import {
  parseRecurrenceRule,
  serializeRecurrenceRule,
} from "@/lib/task-recurrence";
import {
  TASK_SCHEDULE_UNDO_LABEL,
  taskScheduleSnapshotsEqual,
  type TaskScheduleSnapshot,
} from "@/lib/task-schedule-undo";
import type { TaskReminderOptionId } from "@/lib/task-reminder";
import {
  type ToggleTaskOptions,
  undoAnchorRectFromElement,
} from "@/lib/toggle-task-options";
import {
  fetchTaskById,
  invalidateTaskDetailsFetchCache,
  saveTaskDetails,
  saveTaskDetailsKeepalive,
  saveTaskNameKeepalive,
} from "@/lib/task-details-api";
import {
  noteDetailsWithoutRedundantTitle,
  resolveTaskDetailsForSave,
  taskDetailsHasContent,
} from "@/lib/task-details-content";
import { formatClockTimeFromDate } from "@/lib/display-time-format";
import { formatShortDayMonthYear } from "@/lib/date-format";
import {
  formatDueTimeLabel,
  formatDueTimeRange,
  formatDurationLabel,
  implicitDueDateKeyWhenSchedulingTime,
  normalizeDueTimeZone,
  type TaskDueTime,
} from "@/lib/task-due-time";
import {
  getDefaultDetailFontSizePx,
  getDefaultDetailLineHeight,
  useTaskEditorDefaults,
} from "@/lib/task-editor-defaults-settings";
import { useTimeFormatPreference } from "@/lib/time-format-settings";
import { TASK_DETAIL_SELECTION_SETTINGS_CHANGE_EVENT } from "@/lib/task-detail-selection-settings";
import {
  getAverageForegroundColorInRange,
  getSelectionHighlightBaseColor,
  getSelectionTextBrightnessCoefficient,
  resolveSelectionHighlightBackground,
} from "@/lib/task-details-selection-highlight";
import {
  applyBlockTypeToSelection,
  getBlockLinesContentsRange,
  buildEditorHtmlFromTask,
  isHeadingBlockType,
  isTextLinesRangeFullySelected,
  ensureBlockLines,
  ensureTitleLine,
  getActiveLineElement,
  DETAIL_LINE_CLASS,
  getActiveTextBlockType,
  getDropIndex,
  getLineElementAtPoint,
  getLineById,
  getLineElements,
  getImageGapCaretWrapper,
  getLineImageWrappers,
  getLineIndex,
  placeCaretBelowWrapper,
  placeCaretAfterImageWrapper,
  tryPlaceCaretAsideFloatedImageAtPoint,
  tryPlaceCaretAboveAttachmentAtPoint,
  isPointerInEditorSurroundDeadZone,
  shouldAllowNativeTextSelectionBesideFloatedImage,
  shouldPreferNativeTextSelectionAtPoint,
  selectDetailImageWrapper,
  getSelectedListBlockLines,
  getSelectedBlockLinesInRange,
  indentListLines,
  indentTextBlockLines,
  getSelectedBlockIndentableLines,
  getTextBlockIndentStart,
  getTextBlockIndentEnd,
  getLineSelectionRange,
  isBlockIndentableLine,
  handleClickBelowLastLine,
  insertImagesIntoEditor,
  refreshAnimatedDetailImages,
  isAnimatedDetailImage,
  toggleDetailGifPlayback,
  insertTypedLineBelowLine,
  prepareDetailEditorHtmlForPersistence,
  prepareEditorHtmlForPersistence,
  stripDetailTableLines,
  stripDetailTableLinesFromHtml,
  repairPastedEditorStructure,
  insertHtmlAtSelection,
  insertLineBeforeBodyPlaceholder,
  insertLineBelow,
  insertPlainTextAtSelection,
  insertPlainTextBelowImageWrapper,
  insertTitleLinePaste,
  captureEditorSelectionRange,
  renumberNumberedLines,
  serializeEditorSelectionForClipboard,
  shouldPreferPlainTextPaste,
  isChecklistLine,
  shouldToggleChecklistLine,
  isCodeLine,
  isListBlockLine,
  isDetailLineEmpty,
  isBodyPlaceholderLine,
  isTextBodyPlaceholderLine,
  isEmptyEditableBodyLine,
  isCaretAtStartOfLine,
  getDetailLineFromNode,
  isTitleLine,
  type LineBlockType,
  placeCaretInLine,
  ensureSelectionInDetailLine,
  placeCaretAtEndOfLine,
  selectWholeDetailLine,
  shouldPlaceCaretAtLineEnd,
  focusNoteAtEnd,
  focusTaskTitle,
  focusDetailLine,
  selectAllDetailEditorContent,
  removeImageWrapper,
  reorderLine,
  reorderLineBlock,
  getEditorTitle,
  splitEditorContent,
  splitBlockLinesOnBreaks,
  splitLineAtCursor,
  enterFromTitleLine,
  removeEmptyLineAboveOnBackspace,
  removeLeadingEmptyBodyLineOnBackspace,
  removeEmptyEditableBodyLineOnCut,
  removeFullySelectedListLinesOnDelete,
  editorRangeSelectsOnlyListLineBlocks,
  getListLineMarkerBandSelectionAnchor,
  isPointerInListLineMarkerBand,
  selectionIncludesListLineMarker,
  editorSelectionHasTextForNativeDeletion,
  getImageWrappersForBackspaceDelete,
  getImageWrappersForDeleteKeyDelete,
  tryPlaceCaretAfterImageFromLineBelowOnBackspace,
  syncEditorBodyPlaceholderVisibility,
  flattenNestedDetailLines,
  stripTrailingBreakFromNonEmptyLine,
  syncLineEmptyState,
  syncListLineMarkerMetrics,
  toggleChecklistLine,
  insertPdfAttachmentsIntoEditor,
  repairPdfAttachmentPreviews,
  getDetailImageWrapperAtClientPoint,
  getDetailDraggableWrapperAtClientPoint,
  isDetailPdfPreviewWrapper,
  getDetailImageWrappersInRange,
  rangeIntersectsDetailImageContent,
  rangeIsAttachmentOnlySelection,
  getDetailImageSelectionFocusPoint,
  getDetailImageDragAnchorFromPointer,
} from "./detail-lines";
import {
  collapseDetailImageControlsExpanded,
  dispatchDetailImageControlFromEventTarget,
  isDetailImageControlPointerTarget,
  setDetailImageControlDispatch,
  syncDetailImageControlLayout,
  toggleDetailImageControlsExpanded,
  type DetailImageControlAction,
} from "./detail-image-control-layout";
import { fetchUserCanStoreAdditionalBytes } from "@/app/actions/storage-quota";
import { DETAIL_LINES_FLIP_END_EVENT } from "./detail-line-flip";
import {
  beginEditorEnterDebugSession,
  logEditorEnterDebug,
} from "./detail-enter-debug";
import {
  deleteUploadedTaskImage,
  extractTaskImageFilename,
  getClipboardImageFiles,
  getImageFilesFromDataTransfer,
  hasImageFilesInDataTransfer,
  uploadEmbeddedImagesInHtml,
  uploadImageFile,
  uploadImageFiles,
} from "./detail-images";
import {
  editorDropOverlayMessage,
  getEditorDropFileKind,
  getPdfFilesFromDataTransfer,
  type EditorDropFileKind,
  deleteUploadedTaskFile,
  extractTaskFileFilename,
  uploadPdfFile,
  uploadPdfFiles,
} from "./detail-files";
import {
  DETAIL_IMAGE_DRAG_THRESHOLD_PX,
  getImageDragTarget,
  startImagePointerInteraction,
} from "./detail-image-drag";
import { syncEditorAttachmentCanvasLineBounds } from "./detail-image-canvas";
import {
  getImageResizeHandle,
  startImageResize,
} from "./detail-image-resize";
import {
  isPdfPreviewResizeHandle,
  startPdfPreviewResize,
} from "./detail-pdf-preview-resize";
import { TaskDetailImageLightbox } from "./task-detail-image-lightbox";
import { TaskDetailPdfPreviewModal } from "./task-detail-pdf-preview-modal";
import {
  readLightboxOriginRect,
  type LightboxOriginRect,
} from "./task-detail-image-lightbox-transition";
import { TaskDetailImageCropModal } from "./task-detail-image-crop-modal";
import { TaskDetailImageExtractReviewPopup } from "./task-detail-image-extract-review-popup";
import { TaskDetailImageAnnotateModal } from "./task-detail-image-annotate-modal";
import { ConfirmModal } from "./confirm-modal";
import { CalendarRecurrenceScopePopover } from "./calendar-recurrence-scope-popover";
import { UndoButton } from "./undo-button";
import { isCroppableImageSrc, type RenderedCrop } from "@/lib/image-crop";
import {
  isAnnotatableImageSrc,
  type RenderedAnnotation,
} from "@/lib/image-annotate";
import type { RenderedAnnotatedPdf } from "@/lib/pdf-annotate";
import { isOcrExtractableImageSrc } from "@/lib/image-ocr";
import {
  applyLinkToSelection,
  findDetailLinkFromTarget,
  getLinkEditorState,
  getLinkFromSelection,
  normalizeLinks,
  openDetailLinkInNewTab,
  removeLinkFromSelection,
} from "./detail-links";
import {
  applyDetailLineHeight,
  getDetailSelectionLineHeight,
  isDefaultDetailLineHeight,
  normalizeDetailLineHeight,
  type DetailLineHeightOption,
} from "./detail-line-height";
import { DetailLineHeightToolbarControl } from "./detail-line-height-control";
import {
  applyDetailBackgroundColor,
  applyDetailFontFamily,
  applyDetailFontSize,
  applyDetailFontSizeLivePreview,
  applyDetailTextColor,
  getAppFontFamilyId,
  getDefaultDetailFontSizeOption,
  getDetailFontFamilyValue,
  getDetailSelectionFontState,
  isDefaultAppFont,
  isDefaultDetailFontSize,
  pastedHtmlHasFormatting,
  removeDetailBackgroundColor,
  removeDetailTextColor,
  sanitizePastedHtml,
  reconcileAllStrikethroughTextColorsInEditor,
  reconcileStrikethroughTextColorsInRange,
  stripDefaultAppFontFamiliesInEditor,
  stripFormattingInSelection,
  type DetailFontFamilyId,
  type DetailFontSizeOption,
} from "./detail-fonts";
import { APP_FONT_CHANGE_EVENT } from "@/lib/app-font";
import {
  clampPastePlainText,
  isDetailLinesClipboardHtml,
  pastedClipboardHtmlHasTextColor,
  pastedHtmlHasExternalRichContent,
} from "./detail-paste";
import { logEditorPasteDebug } from "./detail-paste-debug";
import { DetailFontFamilyControl } from "./detail-font-family-control";
import {
  DetailFormatHighlightColorDropdown,
  DetailFormatTextColorDropdown,
  isFormatNativeColorPickerOpen,
  DetailFormatFontFamilyDropdown,
  DetailFormatTypographyDropdown,
  type DetailTypographyPreset,
  DetailFormatLineHeightDropdown,
  DetailFormatListDropdown,
  DetailFormatIndentButtons,
  DetailFormatOverflowMenu,
  FormatToolbarAnchorPlacementProvider,
  FormatToolbarTooltipWrap,
  getFormatToolbarShortcut,
  getFormatToolbarModAltShortcut,
  getFormatToolbarModShiftShortcut,
  FORMAT_TOOLBAR_ICON_COLOR,
  FORMAT_TOOLBAR_UTILITY_ICON_COLOR,
  FORMAT_TOOLBAR_ICON_SIZE_CLASS,
  type FormatToolbarDropdown,
  type RecentFormatColor,
} from "./detail-format-toolbar-menus";

type HeaderFormatDropdown = "family" | "typography" | "lineHeight";
import {
  TaskDatePicker,
  blurTaskDatePickerDateInput,
  computeTaskDatePickerMenuPosition,
} from "./task-date-picker";
import { TaskDatePickerMenuTransition } from "./task-date-picker-menu-transition";
import {
  armTaskDatePickerHoverDismiss,
  disarmTaskDatePickerHoverDismiss,
} from "@/lib/task-date-picker-hover-zone";
import { TaskVersionHistoryOffcanvas } from "./task-version-history-offcanvas";
import {
  APP_HOVER_TOOLTIP_ABOVE_CENTER,
  APP_HOVER_TOOLTIP_BELOW_START,
  APP_HOVER_TOOLTIP_SHOWN,
} from "@/lib/app-hover-tooltip-classes";
import { LayoutThreeColumnsIcon } from "./layout-three-columns-icon";
import {
  TASK_DETAILS_HEADER_BAR_HEIGHT_CLASS,
  TASK_DETAILS_HEADER_DIVIDER_CLASS,
  TASK_DETAILS_HEADER_FORMAT_GLYPH_CLASS,
  TASK_DETAILS_HEADER_FORMAT_ICON_CLASS,
  TASK_DETAILS_HEADER_FORMAT_ITALIC_ICON_CLASS,
  TASK_DETAILS_HEADER_FORMAT_ROW_CLASS,
  TASK_DETAILS_HEADER_ICON_HIT_CLASS,
  TASK_DETAILS_HEADER_ICON_HOVER_CLASS,
} from "@/lib/task-details-header-icon-hover";
import {
  collectNotePdfAttachments,
  downloadFileFromUrl,
  downloadNotePdfAttachments,
  exportNoteEditorAsPdf,
} from "@/lib/note-pdf-download";
import {
  blockTypeHistoryLabel,
  EDITOR_HISTORY_DEFAULT_LABEL,
  EDITOR_HISTORY_OPEN_TASK_LABEL,
  formatRedoTooltipLabel,
  formatUndoTooltipLabel,
  inlineFormatHistoryLabel,
  type EditorHistoryEntry,
} from "@/lib/editor-history-labels";
import {
  TaskModalFooter,
  type TaskModalFooterConfig,
} from "./task-modal-footer";
import {
  CALENDAR_RECURRING_TASK_POPUP_HEIGHT_PX,
  CALENDAR_RECURRING_TASK_MODAL_FOOTER_MIN_HEIGHT_PX,
  CALENDAR_TASK_MODAL_FOOTER_MIN_HEIGHT_PX,
  CALENDAR_TASK_MODAL_MIN_HEIGHT_PX,
  getCalendarTaskModalHeightPx,
} from "@/lib/calendar-task-modal-position";
import {
  TaskDetailsSubtasksSection,
  type TaskDetailsSubtask,
} from "./task-details-subtasks-section";
import {
  getSlashCommandPreviewTopOffset,
  isSlashCommandPreviewBlockType,
  SlashCommandBlockPreview,
} from "./slash-command-block-preview";
import {
  applyLineBodyPlaceholderOffset,
  getLineControlsPositionForLine,
  getLineControlsPositionForLineBlock,
  InteractIcon,
  PlusIcon,
} from "./line-control-icons";

type TaskDetails = {
  id: string;
  name: string;
  completed: boolean;
  details: string;
  isNote: boolean;
  dueDate: string | null;
  dueTimeMinutes: number | null;
  dueDurationMinutes: number | null;
  dueTimeZone: string;
  recurrenceRule: string | null;
};

type TaskDetailsSnapshot = {
  name: string;
  completed: boolean;
  isNote?: boolean;
  dueDate: string | null;
  dueTimeMinutes: number | null;
  dueDurationMinutes: number | null;
  dueTimeZone: string;
  recurrenceRule?: string | null;
};

const taskDetailsCache = new Map<string, TaskDetails>();

function isListAddTaskInputFocused() {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  return (
    active instanceof HTMLElement && active.closest(".add-task-form") !== null
  );
}

function buildTaskDetailsFromSnapshot(
  taskId: string,
  snapshot: TaskDetailsSnapshot,
): TaskDetails {
  return {
    id: taskId,
    name: snapshot.name,
    completed: snapshot.completed,
    isNote: snapshot.isNote ?? false,
    details: "",
    dueDate: snapshot.dueDate,
    dueTimeMinutes: snapshot.dueTimeMinutes,
    dueDurationMinutes: snapshot.dueDurationMinutes,
    dueTimeZone: snapshot.dueTimeZone,
    recurrenceRule: snapshot.recurrenceRule ?? null,
  };
}

export type TaskDetailsSaveController = {
  flushSave: () => Promise<void>;
  /** Calendar grid new-task modal — persist title before closing the draft. */
  commitNewTaskDraftCreate?: () => Promise<boolean>;
  hasCreateTitle?: () => boolean;
};

export type TaskDetailsNoteMenuProps = {
  task: TaskListItem;
  lists: TodoList[];
  currentListId: string | null;
  availableLabels: Label[];
  hasMoveActions: boolean;
  onSelectTaskPriority: (priority: number) => void | Promise<void>;
  onClearTaskPriority: () => void | Promise<void>;
  onToggleTaskLabel: (
    labelId: string,
    assigned: boolean,
  ) => Promise<{ id: string }[] | void>;
  onCreateLabel: (label: string, color: string) => Promise<void>;
  onMoveTaskToList: (targetListId: string) => void | Promise<void>;
  onDuplicateTask: () => void | Promise<void>;
  onDeleteTask: () => void | Promise<void>;
};

type TaskDetailsPanelProps = {
  taskId: string | null;
  taskSnapshot?: TaskDetailsSnapshot | null;
  focusNoteAtEndRequest?: number;
  focusTaskTitleRequest?: number;
  suppressDetailsTitleFocusRef?: RefObject<boolean>;
  registerSaveController?: (controller: TaskDetailsSaveController | null) => void;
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
  onToggleTask?: (taskId: string, options?: ToggleTaskOptions) => void;
  /** Modal header only: save, mark complete, and close without affecting subtask toggles. */
  onMarkTaskComplete?: (taskId: string) => void | Promise<void>;
  recurrenceOccurrenceDateKey?: string | null;
  onCompleteRecurringOccurrence?: (
    taskId: string,
    occurrenceDateKey: string,
  ) => void | Promise<void>;
  subtasks?: TaskDetailsSubtask[];
  canManageSubtasks?: boolean;
  onAddSubtask?: (
    taskId: string,
  ) => Promise<TaskDetailsSubtask | null> | TaskDetailsSubtask | null;
  onRenameSubtask?: (subtaskId: string, name: string) => void | Promise<void>;
  onDeleteSubtask?: (subtaskId: string) => void | Promise<void>;
  onEditSubtask?: (subtaskId: string) => void | Promise<void>;
  onRecurrenceUpdated?: (taskId: string, recurrenceRule: string | null) => void;
  onSaveTaskRecurrence?: (
    taskId: string,
    rule: TaskRecurrenceRule | null,
  ) => Promise<void>;
  onBack?: () => void;
  layout?: "default" | "modal";
  modalFooterConfig?: TaskModalFooterConfig | null;
  /** Calendar new-task modal: replaces “Saved” with a primary action (e.g. Create). */
  modalCreateAction?: {
    label: string;
    onClick: () => void | Promise<void>;
    disabled?: boolean;
  } | null;
  hideModalFormatToggle?: boolean;
  /** Recurring calendar side popup: hide bold, italic, checklist, and font family in the modal header. */
  hideModalHeaderInlineFormatting?: boolean;
  /** Recurring calendar side popup: compact layout so the footer pins to the modal bottom. */
  isRecurringCalendarModal?: boolean;
  modalTaskNavigation?: {
    canGoPrevious: boolean;
    canGoNext: boolean;
    previousTaskTitle?: string | null;
    nextTaskTitle?: string | null;
    previousTaskId?: string | null;
    nextTaskId?: string | null;
    previousTask?: TaskListItem | null;
    nextTask?: TaskListItem | null;
    onNavigationPreviewChange?: (
      taskId: string | null,
      anchor?: DOMRect,
    ) => void;
    onPrevious?: () => void;
    onNext?: () => void;
  } | null;
  onClose?: () => void;
  /** Calendar task modal: open this task in the list + details panel layout. */
  onExpandFromModal?: () => void;
  /** Desktop side panel: hide sidebar + list and use full viewport width for the note. */
  detailsFullscreen?: boolean;
  onEnterDetailsFullscreen?: () => void;
  onExitDetailsFullscreen?: () => void;
  /** Fires when the image preview overlay opens or closes (modal layout shrinks itself while open). */
  onImagePreviewOpenChange?: (open: boolean) => void;
  /** Increment to close the image preview overlay from the parent. */
  imagePreviewCloseRequest?: number;
  noteMenu?: TaskDetailsNoteMenuProps | null;
  /** Calendar list/details layout: animated mark-complete icon in the header. */
  calendarMarkCompleteIcon?: boolean;
};

const NOTE_ACTIONS_MENU_HOVER_OPEN_MS = 100;
const NOTE_ACTIONS_MENU_HOVER_CLOSE_MS = 120;

const TASK_DETAILS_MODAL_EXPAND_TOOLTIP_ID =
  "task-details-modal-expand-tooltip";
const TASK_DETAILS_MODAL_HEADER_TOOLTIP_GAP_PX = 8;
const TASK_DETAILS_MODAL_HEADER_TOOLTIP_VIEWPORT_PADDING_PX = 8;
const TASK_DETAILS_MODAL_HEADER_TOOLTIP_CLASS = `add-task-date-tooltip ${APP_HOVER_TOOLTIP_ABOVE_CENTER} pointer-events-none fixed whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium z-[10060]`;

function ModalHeaderPortaledTooltipButton({
  tooltipId,
  ariaLabel,
  tooltipText,
  onClick,
  className,
  children,
}: {
  tooltipId: string;
  ariaLabel: string;
  tooltipText: string;
  onClick: () => void;
  className: string;
  children: ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const [tooltipStyle, setTooltipStyle] = useState<{
    top: number;
    left: number;
    anchorCenterX: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!tooltipVisible) {
      setTooltipStyle(null);
      return;
    }

    let frameId = 0;

    function updatePosition() {
      const button = buttonRef.current;
      const tooltip = tooltipRef.current;
      if (!button || !tooltip) {
        frameId = window.requestAnimationFrame(updatePosition);
        return;
      }

      const anchorRect = button.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const anchorCenterX = anchorRect.left + anchorRect.width / 2;
      const halfTooltipWidth = tooltipRect.width / 2;

      const left = Math.max(
        TASK_DETAILS_MODAL_HEADER_TOOLTIP_VIEWPORT_PADDING_PX +
          halfTooltipWidth,
        Math.min(
          anchorCenterX,
          window.innerWidth -
            TASK_DETAILS_MODAL_HEADER_TOOLTIP_VIEWPORT_PADDING_PX -
            halfTooltipWidth,
        ),
      );

      const top =
        anchorRect.top - tooltipRect.height - TASK_DETAILS_MODAL_HEADER_TOOLTIP_GAP_PX;

      setTooltipStyle({ top, left, anchorCenterX });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [tooltipText, tooltipVisible]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-describedby={tooltipVisible ? tooltipId : undefined}
        onClick={onClick}
        onMouseEnter={() => setTooltipVisible(true)}
        onMouseLeave={() => setTooltipVisible(false)}
        onFocus={() => setTooltipVisible(true)}
        onBlur={() => setTooltipVisible(false)}
        className={className}
      >
        {children}
      </button>
      {tooltipVisible && typeof document !== "undefined"
        ? createPortal(
            <span
              ref={tooltipRef}
              id={tooltipId}
              role="tooltip"
              className={`${TASK_DETAILS_MODAL_HEADER_TOOLTIP_CLASS} task-priority-tooltip ${
                tooltipStyle ? APP_HOVER_TOOLTIP_SHOWN : ""
              }`}
              style={
                tooltipStyle
                  ? {
                      top: tooltipStyle.top,
                      left: tooltipStyle.left,
                      ["--task-priority-tooltip-arrow-left" as string]: `calc(50% + ${
                        tooltipStyle.anchorCenterX - tooltipStyle.left
                      }px)`,
                    }
                  : { top: -9999, left: -9999 }
              }
            >
              {tooltipText}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}

type SaveStatus = "idle" | "loading" | "pending" | "saved" | "error";

type FormatMenuState = {
  x: number;
  y: number;
  alignLeft?: boolean;
  placement?: "above" | "below";
  anchorBottom?: number;
  preferBelow?: boolean;
};

type SlashCommandMenuState = {
  top: number;
  left: number;
  lineId: string;
  query: string;
  selectedIndex: number;
  fromContextMenu?: boolean;
};

type LineControlItem = {
  lineId: string;
  top: number;
  left: number;
  showPlus: boolean;
  showDrag: boolean;
  dragLineCount: number;
};

type DropIndicatorState = {
  top: number;
};

type AddBlockMenuState = {
  top: number;
  left: number;
  selectedIndex: number;
};

const FORMAT_TOOLBAR_SURFACE_CLASS =
  "format-toolbar-popover-surface overflow-visible rounded-[30px] frosted-popover-surface";

function getFormatToolbarPopoverClass(formatMenu: FormatMenuState) {
  const placement = formatMenu.placement === "below" ? "below" : "above";
  const align = formatMenu.alignLeft ? "align-left" : "align-center";

  return `format-toolbar-popover format-toolbar-popover--${placement} format-toolbar-popover--${align}`;
}

const TASK_DETAILS_BLOCK_MENU_CLASS =
  "task-details-block-menu min-w-[176px] pr-0 py-0! backdrop-blur-[4px] bg-white/88 dark:bg-zinc-950/88";

const TASK_DETAILS_BLOCK_MENU_FIRST_LEVEL_TEXT_CLASS =
  "!text-[#5b5b61] dark:!text-[#5b5b61]";
const TASK_DETAILS_BLOCK_MENU_FIRST_LEVEL_ICON_CLASS =
  "!text-[#8989a3] dark:!text-[#8989a3]";

function isTextBlockFirstLevelMenuType(type: string) {
  return (
    type === "text" ||
    type === "h1" ||
    type === "h2" ||
    type === "h3"
  );
}

const TASK_DETAILS_BLOCK_MENU_ITEM_CLASS =
  "menu-item-hover-focus flex w-full items-center gap-2 py-2 pl-3 pr-2 cursor-pointer text-left text-sm text-zinc-900 hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-800";

const FORMAT_TOOLBAR_ROW_CLASS = "flex items-center gap-0.5 px-2 py-1";

const FORMAT_TOOLBAR_TEXT_BUTTON_CLASS =
  `flex size-8 cursor-pointer items-center justify-center rounded-[7px] text-[16px] ${FORMAT_TOOLBAR_ICON_COLOR} transition-colors ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`;

const FORMAT_TOOLBAR_ICON_BUTTON_CLASS =
  `flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg ${FORMAT_TOOLBAR_ICON_COLOR} transition-colors ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`;

const FORMAT_TOOLBAR_UTILITY_ICON_BUTTON_CLASS =
  `flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg ${FORMAT_TOOLBAR_UTILITY_ICON_COLOR} transition-colors ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`;

const MAX_TASK_SCHEDULE_UNDO_STACK = 20;
const DATE_MENU_MODAL_HOVER_OPEN_MS = 100;
/** Above calendar task modal (`z-[10050]` / `z-[10080]` while image preview animates). */
const TASK_DETAILS_MODAL_DATE_MENU_Z_CLASS = "z-[10085]";
/** Above task modal and date menus; matches `.format-toolbar-popover--task-modal` in globals.css. */
const TASK_DETAILS_MODAL_FORMAT_MENU_CLASS = "format-toolbar-popover--task-modal";

type FormatMenuClampBounds = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

function getDefaultFormatMenuClampBounds(): FormatMenuClampBounds {
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  const viewportWidth = window.innerWidth;

  return {
    left: FORMAT_MENU_VIEWPORT_PADDING,
    right: viewportWidth - FORMAT_MENU_VIEWPORT_PADDING,
    top: FORMAT_MENU_VIEWPORT_PADDING,
    bottom: viewportHeight - FORMAT_MENU_VIEWPORT_PADDING,
  };
}

function getModalFormatMenuClampBounds(
  panel: HTMLElement | null,
): FormatMenuClampBounds | null {
  if (!panel) return null;

  const dialog = panel.closest<HTMLElement>(".calendar-task-modal");
  if (!dialog) return null;

  const rect = dialog.getBoundingClientRect();

  return {
    left: rect.left + FORMAT_MENU_VIEWPORT_PADDING,
    right: rect.right - FORMAT_MENU_VIEWPORT_PADDING,
    top: rect.top + FORMAT_MENU_VIEWPORT_PADDING,
    bottom: rect.bottom - FORMAT_MENU_VIEWPORT_PADDING,
  };
}

function FormatMenuPortal({
  children,
  isModal,
}: {
  children: ReactNode;
  isModal: boolean;
}) {
  if (isModal && typeof document !== "undefined") {
    return createPortal(children, document.body);
  }

  return <>{children}</>;
}

const FORMAT_TOOLBAR_BOLD_ITALIC_ACTIVE_CLASS =
  "task-details-header-format-active";

const HEADER_QUICK_FORMAT_BUTTON_CLASS = `${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer text-zinc-500 transition-colors hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`;

const HEADER_QUICK_BOLD_ITALIC_BUTTON_CLASS = `${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer text-zinc-500 transition-colors hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`;

type FormatMenuInlineFormats = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  highlight: boolean;
  highlightColor: string;
  textColor: string;
};

const DEFAULT_FORMAT_MENU_INLINE_FORMATS: FormatMenuInlineFormats = {
  bold: false,
  italic: false,
  underline: false,
  highlight: false,
  highlightColor: "#fef08a",
  // textColor: "#414141",
  textColor: "#2e2e2e",
};

const RECENT_FORMAT_COLORS_STORAGE_KEY = "todolist:recent-format-colors";
const MAX_RECENT_FORMAT_COLORS = 5;

const TASK_DETAILS_TOOLTIP_CLASS =
  "add-task-date-tooltip add-task-date-tooltip-below app-hover-tooltip app-hover-tooltip-below-center pointer-events-none absolute top-[calc(100%+8px)] z-50 whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium";

const TASK_DETAILS_HISTORY_TOOLTIP_CLASS = `add-task-date-tooltip add-task-date-tooltip-below task-context-menu-tooltip-start ${APP_HOVER_TOOLTIP_BELOW_START} pointer-events-none absolute top-[calc(100%+8px)] z-[10060] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium`;

const FORMAT_TOOLBAR_DIVIDER_CLASS =
  "mx-0.5 h-5 w-px shrink-0 self-center bg-zinc-200 dark:bg-zinc-700";

type DetailImageLightboxItem = {
  src: string;
  alt: string;
  wrapper: HTMLElement;
};

function findControlledDetailImage(wrapper: HTMLElement) {
  const image = wrapper.querySelector(
    "img.detail-image, img.detail-file-attachment-preview-image",
  );
  return image instanceof HTMLImageElement ? image : null;
}

function isPdfPreviewImage(image: HTMLImageElement) {
  return image.classList.contains("detail-file-attachment-preview-image");
}

function syncPdfPreviewSource(image: HTMLImageElement, url: string) {
  if (!isPdfPreviewImage(image)) return;
  const link = image
    .closest(".detail-file-attachment-wrapper")
    ?.querySelector("a.detail-file-attachment");
  if (link instanceof HTMLElement) {
    link.setAttribute("data-detail-file-preview", url);
  }
}

function resolvePdfAttachmentHref(link: HTMLAnchorElement) {
  const rawHref = link.getAttribute("href")?.trim();
  if (!rawHref) {
    return link.href || null;
  }

  try {
    return new URL(rawHref, window.location.href).href;
  } catch {
    return link.href || null;
  }
}

function getPdfAttachmentFromWrapper(wrapper: HTMLElement) {
  const link = wrapper.querySelector("a.detail-file-attachment");
  if (!(link instanceof HTMLAnchorElement)) return null;

  const url = resolvePdfAttachmentHref(link);
  if (!url) return null;

  const displayName =
    link.getAttribute("data-detail-file-name")?.trim() || "document.pdf";

  return { url, displayName, link };
}

function pdfAttachmentHasRemovableAnnotations(wrapper: HTMLElement): boolean {
  const link = wrapper.querySelector("a.detail-file-attachment");
  return (
    link instanceof HTMLAnchorElement &&
    Boolean(link.getAttribute("data-original-href")?.trim())
  );
}

function findPdfAttachmentWrapperByUrl(
  editor: HTMLElement,
  url: string,
): HTMLElement | null {
  const wrappers = editor.querySelectorAll(".detail-file-attachment-wrapper");
  for (const wrapper of wrappers) {
    if (!(wrapper instanceof HTMLElement)) continue;
    const attachment = getPdfAttachmentFromWrapper(wrapper);
    if (!attachment) continue;
    if (attachment.url === url) return wrapper;
  }
  return null;
}

function getPdfAttachmentWrapperFromTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return null;
  if (
    target.closest(
      ".detail-image-delete, .detail-image-crop, .detail-image-annotate, .detail-image-extract-text, .detail-image-more, .detail-pdf-open-tab, .detail-pdf-annotate, .detail-pdf-download",
    )
  ) {
    return null;
  }

  const fileWrapper = target.closest(".detail-file-attachment-wrapper");
  if (fileWrapper instanceof HTMLElement) {
    return fileWrapper;
  }

  const previewHost = target.closest(".detail-file-attachment-preview");
  if (previewHost instanceof HTMLElement) {
    const parent = previewHost.closest(".detail-file-attachment-wrapper");
    if (parent instanceof HTMLElement) return parent;
  }

  const image =
    target instanceof HTMLImageElement
      ? target
      : target.closest("img.detail-file-attachment-preview-image");
  if (image instanceof HTMLImageElement) {
    const host = image.closest(".detail-file-attachment-wrapper");
    if (host instanceof HTMLElement) return host;

    const line = image.closest(".detail-line");
    if (line instanceof HTMLElement) {
      for (const candidate of line.querySelectorAll(
        ".detail-file-attachment-wrapper",
      )) {
        if (candidate instanceof HTMLElement && candidate.contains(image)) {
          return candidate;
        }
      }
    }
  }

  const imageWrapper = target.closest(".detail-image-wrapper");
  if (imageWrapper instanceof HTMLElement) {
    const pdfPreviewImage = imageWrapper.querySelector(
      "img.detail-file-attachment-preview-image",
    );
    if (pdfPreviewImage instanceof HTMLImageElement) {
      const host = pdfPreviewImage.closest(".detail-file-attachment-wrapper");
      if (host instanceof HTMLElement) return host;

      const line = imageWrapper.closest(".detail-line");
      if (line instanceof HTMLElement) {
        const wrappers = line.querySelectorAll(".detail-file-attachment-wrapper");
        if (wrappers.length === 1) {
          const onlyWrapper = wrappers[0];
          if (onlyWrapper instanceof HTMLElement) return onlyWrapper;
        }
      }
    }
  }

  return null;
}

function resolvePdfAttachmentWrapper(
  target: EventTarget | null,
  editor: HTMLElement,
) {
  repairPdfAttachmentPreviews(editor);
  return getPdfAttachmentWrapperFromTarget(target);
}

function imageControlHost(target: Element) {
  const host = target.closest(
    ".detail-image-wrapper, .detail-file-attachment-wrapper",
  );
  return host instanceof HTMLElement ? host : null;
}

function collectDetailImageLightboxItems(
  editor: HTMLElement,
): DetailImageLightboxItem[] {
  const items: DetailImageLightboxItem[] = [];

  editor.querySelectorAll(".detail-image-wrapper").forEach((node) => {
    if (!(node instanceof HTMLElement)) return;

    const image = node.querySelector("img.detail-image");
    if (!(image instanceof HTMLImageElement)) return;

    const src = image.currentSrc || image.getAttribute("src") || "";
    if (!src) return;

    items.push({
      src,
      alt: image.alt?.trim() || "Task image",
      wrapper: node,
    });
  });

  return items;
}

function isDetailImageGifPaused(wrapper: HTMLElement) {
  return wrapper.getAttribute("data-gif-paused") === "true";
}

function detailImageLightboxAllowsEditTools(wrapper: HTMLElement) {
  const image = findControlledDetailImage(wrapper);
  if (!(image instanceof HTMLImageElement)) return true;
  if (!isAnimatedDetailImage(image)) return true;
  return isDetailImageGifPaused(wrapper);
}

type TextBlockType = "text" | "h1" | "h2" | "h3";

const TEXT_BLOCK_OPTIONS: {
  type: TextBlockType;
  label: string;
  Icon: typeof LuPilcrow;
}[] = [
  { type: "text", label: "Text", Icon: LuPilcrow },
  { type: "h1", label: "Heading 1", Icon: LuHeading1 },
  { type: "h2", label: "Heading 2", Icon: LuHeading2 },
  { type: "h3", label: "Heading 3", Icon: LuHeading3 },
];

const ADD_BLOCK_OPTIONS: {
  type: LineBlockType;
  label: string;
  Icon: typeof LuPilcrow;
}[] = [
  ...TEXT_BLOCK_OPTIONS,
  { type: "bullet", label: "Bullet list", Icon: PiListBulletsThin },
  { type: "numbered", label: "Numbered list", Icon: HiOutlineNumberedList },
  { type: "checklist", label: "Checklist", Icon: VscChecklist },
  { type: "code", label: "Code", Icon: LuCode },
];

/** Row specs for `getSlashCommandPreviewTopOffset` when the add-block (+) menu is open. */
const ADD_BLOCK_MENU_PREVIEW_ROW_SPECS = ADD_BLOCK_OPTIONS.map(() => ({
  kind: "block" as const,
}));

const SLASH_LINK_OPTION = {
  kind: "link" as const,
  id: "link" as const,
  label: "Link",
  Icon: BiLink,
};

type SlashCommandOption =
  | {
      kind: "block";
      type: LineBlockType;
      label: string;
      Icon: typeof LuPilcrow;
    }
  | typeof SLASH_LINK_OPTION;

function slashLinkMatchesQuery(query: string) {
  if (!query) return true;

  return (
    "link".includes(query) ||
    SLASH_LINK_OPTION.label.toLowerCase().includes(query)
  );
}

function getSlashCommandOptions(query: string): SlashCommandOption[] {
  const blockOptions: SlashCommandOption[] = (
    query ? filterSlashCommandOptions(query) : ADD_BLOCK_OPTIONS
  ).map((option) => ({ kind: "block", ...option }));

  if (slashLinkMatchesQuery(query)) {
    return [...blockOptions, SLASH_LINK_OPTION];
  }

  return blockOptions;
}

function getLinePlainText(line: HTMLElement) {
  return (line.textContent ?? "").replace(/\u00a0/g, " ").trim();
}

function parseSlashCommand(text: string) {
  const match = text.match(/^\/([^\s/]*)$/);
  if (!match) return null;

  return { query: match[1].toLowerCase() };
}

function filterSlashCommandOptions(query: string) {
  if (!query) return ADD_BLOCK_OPTIONS;

  return ADD_BLOCK_OPTIONS.filter(
    (option) =>
      option.label.toLowerCase().includes(query) ||
      option.type.toLowerCase().includes(query),
  );
}

function getSlashCommandMenuPosition(line: HTMLElement) {
  const selection = window.getSelection();
  if (selection?.rangeCount) {
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.height > 0 || rect.width > 0) {
      return { top: rect.bottom + 4, left: rect.left };
    }
  }

  const lineRect = line.getBoundingClientRect();
  return { top: lineRect.top + 4, left: lineRect.left + 4 };
}

function placeCaretAtPoint(editor: HTMLElement, x: number, y: number) {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (
      x: number,
      y: number,
    ) => { offsetNode: Node; offset: number } | null;
  };

  let range: Range | null = null;
  if (doc.caretRangeFromPoint) {
    range = doc.caretRangeFromPoint(x, y);
  } else if (doc.caretPositionFromPoint) {
    const position = doc.caretPositionFromPoint(x, y);
    if (position) {
      range = document.createRange();
      range.setStart(position.offsetNode, position.offset);
      range.collapse(true);
    }
  }

  if (!range || !editor.contains(range.startContainer)) return;

  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function lineHasSlashCommand(line: HTMLElement) {
  return parseSlashCommand(getLinePlainText(line)) !== null;
}

function clearSlashCommandText(line: HTMLElement) {
  line.textContent = "";
  line.innerHTML = "<br>";
}

const AUTO_SAVE_DEBOUNCE_MS = 2000;
const LARGE_CONTENT_AUTO_SAVE_DEBOUNCE_MS = 4000;
const MIN_SAVE_INTERVAL_MS = 1500;
const CLIPBOARD_SAVE_NOTICE_MS = 4000;
const IMAGE_EDIT_TOAST_VISIBLE_MS = 7000;
const HISTORY_DEBOUNCE_MS = 400;
const LARGE_CONTENT_HISTORY_DEBOUNCE_MS = 1200;
const HISTORY_LIMIT = 50;
const LARGE_CONTENT_HISTORY_LIMIT = 8;
const LARGE_CONTENT_THRESHOLD = 200_000;
const LINE_CONTROLS_DEBOUNCE_MS = 16;
const FORMAT_MENU_DEBOUNCE_MS = 80;
/** Ignore transient typography reads after line-height apply (selection/DOM sync). */
const FORMAT_MENU_TYPO_SYNC_SKIP_AFTER_LINE_HEIGHT = 6;
const SMALL_CONTENT_INPUT_DEBOUNCE_MS = 80;
const INPUT_NORMALIZE_DEBOUNCE_MS = 400;
const TITLE_SYNC_DEBOUNCE_MS = 300;
const MAX_DETAILS_SAVE_BYTES = 9 * 1024 * 1024;

const HIGHLIGHT_COLOR = "#fef08a";
const DEFAULT_HIGHLIGHT_COLOR = HIGHLIGHT_COLOR;

const HIGHLIGHT_COLOR_OPTIONS = [
  { label: "None", value: "#ffffff" },
  { label: "Gray", value: "#f3f4f6" },
  { label: "Beige", value: "#f5f0e6" },
  { label: "Peach", value: "#ffedd5" },
  { label: "Yellow", value: "#fef08a" },
  { label: "Mint", value: "#d1fae5" },
  { label: "Blue", value: "#bae6fd" },
  { label: "Purple", value: "#e9d5ff" },
  { label: "Pink", value: "#fbcfe8" },
  { label: "Red", value: "#fecaca" },
] as const;

const DEFAULT_TEXT_COLOR = "#2e2e2e";

const TEXT_COLOR_OPTIONS = [
  { label: "Charcoal", value: "#2e2e2e" },
  { label: "Dark gray", value: "#545454" },
  { label: "Gray", value: "#878787" },
  { label: "Light gray", value: "#b4b4b4" },
  { label: "Purple", value: "#7838d2" },
  { label: "Magenta", value: "#c438c4" },
  { label: "Red", value: "#e03131" },
  { label: "Orange", value: "#e8590c" },
  { label: "Gold", value: "#d4a012" },
  { label: "Green", value: "#17a148" },
  { label: "Blue", value: "#228be6" },
  { label: "Navy", value: "#1c44b3" },
] as const;

function colorsEquivalent(a: string, b: string) {
  const normalizedA = normalizeColorValue(a);
  const normalizedB = normalizeColorValue(b);
  if (normalizedA === normalizedB) return true;

  const hexA = normalizedA.startsWith("#")
    ? normalizedA
    : rgbStringToHex(a)?.toLowerCase();
  const hexB = normalizedB.startsWith("#")
    ? normalizedB
    : rgbStringToHex(b)?.toLowerCase();

  return Boolean(hexA && hexB && hexA === hexB);
}

function readRecentFormatColors(): RecentFormatColor[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(RECENT_FORMAT_COLORS_STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(
        (entry): entry is RecentFormatColor =>
          typeof entry === "object" &&
          entry !== null &&
          (entry as RecentFormatColor).kind !== undefined &&
          typeof (entry as RecentFormatColor).color === "string" &&
          typeof (entry as RecentFormatColor).label === "string",
      )
      .slice(0, MAX_RECENT_FORMAT_COLORS);
  } catch {
    return [];
  }
}

function rememberRecentFormatColor(
  current: RecentFormatColor[],
  entry: RecentFormatColor,
) {
  const next = [
    entry,
    ...current.filter(
      (item) =>
        !(
          item.kind === entry.kind &&
          colorsEquivalent(item.color, entry.color)
        ),
    ),
  ].slice(0, MAX_RECENT_FORMAT_COLORS);

  try {
    window.localStorage.setItem(
      RECENT_FORMAT_COLORS_STORAGE_KEY,
      JSON.stringify(next),
    );
  } catch {
    return current;
  }

  return next;
}

function formatDueDateLabel(value: string | null) {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return formatShortDayMonthYear(date);
}

function formatSaveTime(
  date: Date,
  preference?: import("@/lib/time-format-preference").TimeFormatPreference,
) {
  return formatClockTimeFromDate(date, preference);
}

function normalizeDetails(html: string) {
  const trimmed = html.trim();
  if (
    !trimmed ||
    trimmed === "<br>" ||
    trimmed === "<div><br></div>" ||
    trimmed === "<p><br></p>"
  ) {
    return "";
  }
  return html;
}

function resolveTaskDetailsForLoad(pending: string | undefined, loaded: string) {
  const normalizedLoaded = normalizeDetails(loaded);
  if (pending === undefined) {
    return normalizedLoaded;
  }

  const normalizedPending = normalizeDetails(pending);
  if (taskDetailsHasContent(normalizedPending)) {
    return normalizedPending;
  }

  if (taskDetailsHasContent(normalizedLoaded)) {
    return normalizedLoaded;
  }

  return normalizedPending;
}

function normalizeColorValue(color: string) {
  return color.toLowerCase().replace(/\s/g, "");
}

function rgbStringToHex(color: string) {
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return null;

  const [r, g, b] = match.slice(1, 4).map((value) => Number(value));
  return `#${[r, g, b]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

const HIGHLIGHT_COLOR_VALUES = new Set(
  HIGHLIGHT_COLOR_OPTIONS.map((option) => normalizeColorValue(option.value)),
);

function isHighlightColor(color: string) {
  if (!color) return false;

  const normalized = normalizeColorValue(color);
  if (HIGHLIGHT_COLOR_VALUES.has(normalized)) {
    return normalized !== "#ffffff";
  }

  const rgbHex = rgbStringToHex(color);
  if (rgbHex && HIGHLIGHT_COLOR_VALUES.has(rgbHex) && rgbHex !== "#ffffff") {
    return true;
  }

  return (
    normalized === "yellow" ||
    normalized === "rgb(254,240,138)" ||
    normalized === "rgba(254,240,138,1)" ||
    isHighlightYellow(color)
  );
}

function isHighlightYellow(color: string) {
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return false;

  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);

  return r >= 240 && g >= 220 && b <= 180;
}

function nodeHasHighlight(node: Node | null, editor: HTMLElement) {
  let current: Node | null = node;

  while (current && current !== editor) {
    if (current instanceof HTMLElement) {
      if (current.tagName === "MARK") return true;

      const inlineBg = current.style.backgroundColor;
      const computedBg = window.getComputedStyle(current).backgroundColor;

      if (isHighlightColor(inlineBg) || isHighlightColor(computedBg)) {
        return true;
      }
    }

    current = current.parentNode;
  }

  return false;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const normalized = normalizeColorValue(hex).replace("#", "");

  if (normalized.length === 3) {
    return [
      Number.parseInt(normalized[0] + normalized[0], 16),
      Number.parseInt(normalized[1] + normalized[1], 16),
      Number.parseInt(normalized[2] + normalized[2], 16),
    ];
  }

  if (normalized.length === 6) {
    return [
      Number.parseInt(normalized.slice(0, 2), 16),
      Number.parseInt(normalized.slice(2, 4), 16),
      Number.parseInt(normalized.slice(4, 6), 16),
    ];
  }

  return null;
}

function colorToRgb(color: string): [number, number, number] | null {
  if (normalizeColorValue(color).startsWith("#")) {
    return hexToRgb(color);
  }

  const fromRgb = rgbStringToHex(color);
  return fromRgb ? hexToRgb(fromRgb) : null;
}

function resolveHighlightColorOption(color: string) {
  if (!color) return DEFAULT_HIGHLIGHT_COLOR;

  const normalized = normalizeColorValue(color);
  const rgbHex = rgbStringToHex(color)?.toLowerCase();

  for (const option of HIGHLIGHT_COLOR_OPTIONS) {
    if (option.value === "#ffffff") continue;

    const optionNormalized = normalizeColorValue(option.value);
    if (normalized === optionNormalized) return option.value;
    if (rgbHex && rgbHex === optionNormalized) return option.value;
  }

  const inputRgb = colorToRgb(color);
  if (!inputRgb) return DEFAULT_HIGHLIGHT_COLOR;

  let bestMatch = DEFAULT_HIGHLIGHT_COLOR;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const option of HIGHLIGHT_COLOR_OPTIONS) {
    if (option.value === "#ffffff") continue;

    const optionRgb = colorToRgb(option.value);
    if (!optionRgb) continue;

    const distance = Math.hypot(
      inputRgb[0] - optionRgb[0],
      inputRgb[1] - optionRgb[1],
      inputRgb[2] - optionRgb[2],
    );

    if (distance < bestDistance) {
      bestDistance = distance;
      bestMatch = option.value;
    }
  }

  return bestMatch;
}

function getExplicitBackgroundColor(element: HTMLElement) {
  const inlineBg = element.style.backgroundColor.trim();
  if (inlineBg) return inlineBg;

  const styleAttr = element.getAttribute("style");
  const match = styleAttr?.match(/background-color:\s*([^;]+)/i);
  return match?.[1]?.trim() ?? null;
}

function getHighlightColorFromElement(element: HTMLElement) {
  const explicitBg = getExplicitBackgroundColor(element);
  if (explicitBg && isHighlightColor(explicitBg)) {
    return resolveHighlightColorOption(explicitBg);
  }

  if (element.tagName === "MARK" && !explicitBg) {
    return null;
  }

  const computedBg = window.getComputedStyle(element).backgroundColor;
  if (
    computedBg &&
    computedBg !== "rgba(0, 0, 0, 0)" &&
    computedBg !== "transparent" &&
    isHighlightColor(computedBg)
  ) {
    return resolveHighlightColorOption(computedBg);
  }

  return null;
}

function getHighlightColorFromNode(
  node: Node | null,
  editor: HTMLElement,
): string | null {
  let current: Node | null = node;

  while (current && current !== editor) {
    if (current instanceof HTMLElement) {
      const color = getHighlightColorFromElement(current);
      if (color) return color;
    }

    current = current.parentNode;
  }

  return null;
}

function getSelectionHighlightColor(editor: HTMLElement) {
  const selection = window.getSelection();
  if (
    !selection ||
    selection.isCollapsed ||
    !editor.contains(selection.anchorNode)
  ) {
    return DEFAULT_HIGHLIGHT_COLOR;
  }

  const colors: string[] = [];

  const addColor = (color: string | null) => {
    if (color) colors.push(color);
  };

  addColor(getHighlightColorFromNode(selection.anchorNode, editor));
  addColor(getHighlightColorFromNode(selection.focusNode, editor));

  if (selection.rangeCount > 0) {
    const range = selection.getRangeAt(0);
    const candidates = editor.querySelectorAll("mark, span, font");

    for (const element of candidates) {
      if (!(element instanceof HTMLElement)) continue;
      if (!range.intersectsNode(element)) continue;
      addColor(getHighlightColorFromElement(element));
    }
  }

  return colors[0] ?? DEFAULT_HIGHLIGHT_COLOR;
}

function resolveTextColorOption(color: string) {
  if (!color) return DEFAULT_TEXT_COLOR;

  for (const option of TEXT_COLOR_OPTIONS) {
    if (colorsEquivalent(option.value, color)) return option.value;
  }

  const trimmed = color.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  const inputRgb = colorToRgb(color);
  if (!inputRgb) return DEFAULT_TEXT_COLOR;

  let bestMatch = DEFAULT_TEXT_COLOR;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const option of TEXT_COLOR_OPTIONS) {
    const optionRgb = colorToRgb(option.value);
    if (!optionRgb) continue;

    const distance = Math.hypot(
      inputRgb[0] - optionRgb[0],
      inputRgb[1] - optionRgb[1],
      inputRgb[2] - optionRgb[2],
    );

    if (distance < bestDistance) {
      bestDistance = distance;
      bestMatch = option.value;
    }
  }

  return bestMatch;
}

function getTextColorFromNode(
  node: Node | null,
  editor: HTMLElement,
): string | null {
  let current: Node | null = node;

  while (current && current !== editor) {
    if (current instanceof HTMLElement) {
      const inlineColor = current.style.color.trim();
      if (inlineColor) {
        return resolveTextColorOption(inlineColor);
      }

      const computedColor = window.getComputedStyle(current).color;
      if (
        computedColor &&
        computedColor !== "rgba(0, 0, 0, 0)" &&
        !colorsEquivalent(computedColor, "#555555") &&
        !colorsEquivalent(computedColor, DEFAULT_TEXT_COLOR)
      ) {
        return resolveTextColorOption(computedColor);
      }
    }

    current = current.parentNode;
  }

  return null;
}

function getSelectionTextColor(editor: HTMLElement) {
  const selection = window.getSelection();
  if (
    !selection ||
    selection.isCollapsed ||
    !editor.contains(selection.anchorNode)
  ) {
    return DEFAULT_TEXT_COLOR;
  }

  document.execCommand("styleWithCSS", false, "true");
  const commandValue = document.queryCommandValue("foreColor");
  if (commandValue) {
    return resolveTextColorOption(String(commandValue));
  }

  const colors: string[] = [];
  const addColor = (color: string | null) => {
    if (color) colors.push(color);
  };

  addColor(getTextColorFromNode(selection.anchorNode, editor));
  addColor(getTextColorFromNode(selection.focusNode, editor));

  if (selection.rangeCount > 0) {
    const range = selection.getRangeAt(0);
    const candidates = editor.querySelectorAll("span, font, mark, a");

    for (const element of candidates) {
      if (!(element instanceof HTMLElement)) continue;
      if (!range.intersectsNode(element)) continue;
      addColor(getTextColorFromNode(element, editor));
    }
  }

  return colors[0] ?? DEFAULT_TEXT_COLOR;
}

function selectionHasHighlight(editor: HTMLElement) {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed) return false;

  const { anchorNode, focusNode } = selection;
  if (!anchorNode || !focusNode) return false;

  return (
    nodeHasHighlight(anchorNode, editor) ||
    nodeHasHighlight(focusNode, editor)
  );
}

type PendingTypingFormat = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  node: Node;
  offset: number;
};

/**
 * Bold/italic/underline chosen with a collapsed caret. The browser's own
 * "typing style" is dropped by any selection reset, so we remember the choice
 * and apply it when the first character is typed at that same caret position.
 */
const pendingTypingFormats = new WeakMap<HTMLElement, PendingTypingFormat>();

function getPendingTypingFormat(
  editor: HTMLElement,
): PendingTypingFormat | null {
  const pending = pendingTypingFormats.get(editor);
  if (!pending) return null;

  const selection = window.getSelection();
  if (
    !selection?.rangeCount ||
    !selection.isCollapsed ||
    selection.anchorNode !== pending.node ||
    selection.anchorOffset !== pending.offset
  ) {
    pendingTypingFormats.delete(editor);
    return null;
  }

  return pending;
}

function getDetailSelectionInlineFormatState(
  editor: HTMLElement,
): FormatMenuInlineFormats {
  const selection = window.getSelection();
  if (
    !selection?.rangeCount ||
    !selection.anchorNode ||
    !editor.contains(selection.anchorNode)
  ) {
    return DEFAULT_FORMAT_MENU_INLINE_FORMATS;
  }

  if (selection.isCollapsed && editorSelectionIsWithinTitleLine(editor)) {
    return DEFAULT_FORMAT_MENU_INLINE_FORMATS;
  }

  const hasHighlight = selection.isCollapsed
    ? nodeHasHighlight(selection.anchorNode, editor)
    : selectionHasHighlight(editor);

  document.execCommand("styleWithCSS", false, "true");

  const highlightColor = hasHighlight
    ? selection.isCollapsed
      ? (getHighlightColorFromNode(selection.anchorNode, editor) ??
        DEFAULT_HIGHLIGHT_COLOR)
      : getSelectionHighlightColor(editor)
    : DEFAULT_HIGHLIGHT_COLOR;

  const textColor = selection.isCollapsed
    ? getTextColorFromNode(selection.anchorNode, editor) ?? DEFAULT_TEXT_COLOR
    : getSelectionTextColor(editor);

  const pending = selection.isCollapsed ? getPendingTypingFormat(editor) : null;

  return {
    bold: pending ? pending.bold : document.queryCommandState("bold"),
    italic: pending ? pending.italic : document.queryCommandState("italic"),
    underline: pending
      ? pending.underline
      : document.queryCommandState("underline"),
    highlight: hasHighlight,
    highlightColor,
    textColor,
  };
}

function unwrapElement(element: HTMLElement) {
  const parent = element.parentNode;
  if (!parent) return;

  while (element.firstChild) {
    parent.insertBefore(element.firstChild, element);
  }

  parent.removeChild(element);
}

function removeHighlightFromSelection(editor: HTMLElement) {
  removeDetailBackgroundColor(editor);
}

function applyHighlight(editor: HTMLElement, color: string = HIGHLIGHT_COLOR) {
  applyDetailBackgroundColor(editor, color);
}

function restoreEditorSelectionRange(range: Range) {
  const selection = window.getSelection();
  if (!selection) return;

  selection.removeAllRanges();
  selection.addRange(range);
}

function createTextColorPreviewMarker(kind: "start" | "end") {
  const marker = document.createElement("span");
  marker.dataset.textColorPreview = kind;
  marker.contentEditable = "false";
  marker.setAttribute("aria-hidden", "true");
  marker.style.display = "inline";
  marker.style.fontSize = "0";
  marker.style.lineHeight = "0";
  marker.style.width = "0";
  marker.style.height = "0";
  marker.style.overflow = "hidden";
  marker.style.verticalAlign = "baseline";
  marker.style.pointerEvents = "none";
  marker.style.opacity = "0";
  marker.style.userSelect = "none";
  marker.style.padding = "0";
  marker.style.margin = "0";
  marker.style.border = "0";
  return marker;
}

function normalizeTextColorPreviewEditorStructure(editor: HTMLElement) {
  const lines = new Set<HTMLElement>();
  editor.querySelectorAll("[data-text-color-preview]").forEach((marker) => {
    const line = marker.closest(".detail-line");
    if (line instanceof HTMLElement) {
      lines.add(line);
    }
  });

  lines.forEach((line) => {
    stripTrailingBreakFromNonEmptyLine(line);
  });
}

/**
 * Keeps a format range's boundaries inside `.detail-line` elements so inserting
 * preview markers can never create stray content directly under the editor
 * (which would later be wrapped into an extra empty line).
 */
function normalizeFormatRangeBoundaries(editor: HTMLElement, range: Range) {
  const next = range.cloneRange();

  if (next.startContainer === editor) {
    const line = editor.childNodes[next.startOffset];
    if (line instanceof HTMLElement && line.classList.contains("detail-line")) {
      next.setStart(line, 0);
    }
  }

  if (next.endContainer === editor) {
    const line = editor.childNodes[next.endOffset - 1];
    if (line instanceof HTMLElement && line.classList.contains("detail-line")) {
      next.setEnd(line, line.childNodes.length);
    }
  }

  // A selection that ends at the very start of a later line (e.g. triple click
  // or drag to the next line) should not touch that following line.
  const endLine = getDetailLineFromNode(next.endContainer, editor);
  const startLine = getDetailLineFromNode(next.startContainer, editor);
  if (endLine && startLine && endLine !== startLine) {
    const beforeEnd = document.createRange();
    beforeEnd.selectNodeContents(endLine);
    beforeEnd.setEnd(next.endContainer, next.endOffset);
    const hasTextBeforeEnd =
      beforeEnd.toString().replace(/[\u200B\uFEFF]/g, "") !== "" ||
      Boolean(beforeEnd.cloneContents().querySelector(".detail-image-wrapper"));

    if (!hasTextBeforeEnd) {
      const previousLine = endLine.previousElementSibling;
      if (
        previousLine instanceof HTMLElement &&
        previousLine.classList.contains("detail-line")
      ) {
        next.setEnd(previousLine, previousLine.childNodes.length);
      }
    }
  }

  return next;
}

function getTextColorPreviewContentRange(editor: HTMLElement) {
  const startMarker = editor.querySelector('[data-text-color-preview="start"]');
  const endMarker = editor.querySelector('[data-text-color-preview="end"]');
  if (!(startMarker instanceof HTMLElement && endMarker instanceof HTMLElement)) {
    return null;
  }

  const range = document.createRange();
  range.setStartAfter(startMarker);
  range.setEndBefore(endMarker);
  return range;
}

function removeTextColorPreviewMarkers(editor: HTMLElement) {
  editor
    .querySelectorAll("[data-text-color-preview]")
    .forEach((marker) => marker.remove());
}

function getCaretRangeFromPoint(clientX: number, clientY: number): Range | null {
  try {
    if (typeof document.caretRangeFromPoint === "function") {
      return document.caretRangeFromPoint(clientX, clientY);
    }

    const caretPosition = document.caretPositionFromPoint?.(clientX, clientY);
    if (!caretPosition) return null;

    const range = document.createRange();
    const { offsetNode, offset } = caretPosition;

    if (offsetNode.nodeType === Node.TEXT_NODE) {
      const maxOffset = (offsetNode.textContent ?? "").length;
      range.setStart(offsetNode, Math.min(Math.max(offset, 0), maxOffset));
    } else if (offsetNode.nodeType === Node.ELEMENT_NODE) {
      const maxOffset = offsetNode.childNodes.length;
      range.setStart(offsetNode, Math.min(Math.max(offset, 0), maxOffset));
    } else {
      return null;
    }

    range.collapse(true);
    return range;
  } catch {
    return null;
  }
}

function getEditorCaretRangeFromClientPoint(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
): Range | null {
  const rect = editor.getBoundingClientRect();
  const clampedX = Math.min(Math.max(clientX, rect.left + 1), rect.right - 1);
  const clampedY = Math.min(Math.max(clientY, rect.top + 1), rect.bottom - 1);

  const fromPoint = getCaretRangeFromPoint(clampedX, clampedY);
  if (fromPoint && editor.contains(fromPoint.startContainer)) {
    return fromPoint;
  }

  const line = getLineElementAtPoint(editor, clampedY);
  if (!line) return null;

  if (shouldPlaceCaretAtLineEnd(line, clientX, clientY)) {
    const endRange = document.createRange();
    const br = line.querySelector("br");

    if (isDetailLineEmpty(line) && br) {
      endRange.setStartBefore(br);
      endRange.collapse(true);
    } else {
      endRange.selectNodeContents(line);
      endRange.collapse(false);
    }

    return endRange;
  }

  const lineRange = document.createRange();
  lineRange.selectNodeContents(line);
  const lineRect = line.getBoundingClientRect();

  if (clientY < lineRect.top) {
    lineRange.collapse(true);
  } else if (clientY > lineRect.bottom) {
    lineRange.collapse(false);
  } else if (clientX < lineRect.left + lineRect.width / 2) {
    lineRange.collapse(true);
  } else {
    lineRange.collapse(false);
  }

  return lineRange;
}

function editorRangeHasSelectionContent(editor: HTMLElement, range: Range) {
  if (range.collapsed) return false;
  if (range.toString().replace(/[\u200B\uFEFF]/g, "").trim()) return true;
  if (rangeIntersectsDetailImageContent(editor, range)) return true;
  return editorRangeSelectsOnlyListLineBlocks(editor, range);
}

function extendEditorPointerDragSelection(
  editor: HTMLElement,
  anchor: { node: Node; offset: number },
  clientX: number,
  clientY: number,
): Range | null {
  const imageWrapper = getDetailImageWrapperAtClientPoint(editor, clientX, clientY);
  let focusCaret: Range | null = null;

  if (imageWrapper) {
    const focus = getDetailImageSelectionFocusPoint(imageWrapper, anchor);
    focusCaret = document.createRange();
    try {
      focusCaret.setStart(focus.node, focus.offset);
      focusCaret.collapse(true);
    } catch {
      focusCaret = null;
    }
  }

  if (!focusCaret) {
    focusCaret = getEditorCaretRangeFromClientPoint(editor, clientX, clientY);
  }
  if (!focusCaret) return null;

  const selection = window.getSelection();
  if (!selection) return null;

  try {
    selection.setBaseAndExtent(
      anchor.node,
      anchor.offset,
      focusCaret.startContainer,
      focusCaret.startOffset,
    );
  } catch {
    const range = document.createRange();
    try {
      range.setStart(anchor.node, anchor.offset);
      range.setEnd(focusCaret.startContainer, focusCaret.startOffset);
    } catch {
      return null;
    }
    if (!editorRangeHasSelectionContent(editor, range)) {
      return null;
    }
    selection.removeAllRanges();
    selection.addRange(range);
  }

  clampEditorSelectionToTitleOrBody(editor);
  const selectionRange = window.getSelection()?.getRangeAt(0);
  if (
    selectionRange &&
    editorRangeHasSelectionContent(editor, selectionRange)
  ) {
    return selectionRange.cloneRange();
  }
  return null;
}

function captureEditorPointerDragAnchor(
  editor: HTMLElement,
  clientX?: number,
  clientY?: number,
) {
  const selection = window.getSelection();
  if (
    selection?.anchorNode &&
    editor.contains(selection.anchorNode)
  ) {
    return {
      node: selection.anchorNode,
      offset: selection.anchorOffset,
    };
  }

  if (clientX != null && clientY != null) {
    const caret = getEditorCaretRangeFromClientPoint(editor, clientX, clientY);
    if (caret) {
      return {
        node: caret.startContainer,
        offset: caret.startOffset,
      };
    }
  }

  return null;
}

function primeEditorPointerDragAnchor(
  anchor: { node: Node; offset: number },
) {
  const selection = window.getSelection();
  if (!selection) return;

  try {
    const range = document.createRange();
    range.setStart(anchor.node, anchor.offset);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  } catch {
    // Fall back to the browser's default mousedown caret behavior.
  }
}

function editorHasLiveExtendedTextSelection(editor: HTMLElement): boolean {
  const selection = window.getSelection();
  if (
    !selection?.rangeCount ||
    !selection.anchorNode ||
    !editor.contains(selection.anchorNode) ||
    selection.isCollapsed
  ) {
    return false;
  }

  return editorRangeHasSelectionContent(editor, selection.getRangeAt(0));
}

function rangeIsWithinTitleLine(editor: HTMLElement, range: Range) {
  if (range.collapsed || !range.toString().trim()) return false;

  const startLine = getDetailLineFromNode(range.startContainer, editor);
  const endLine = getDetailLineFromNode(range.endContainer, editor);

  if (!startLine || !endLine) return false;

  return (
    isTitleLine(editor, startLine) && isTitleLine(editor, endLine)
  );
}

function editorSelectionIsWithinTitleLine(editor: HTMLElement) {
  const selection = window.getSelection();
  if (
    !selection?.rangeCount ||
    !selection.anchorNode ||
    !editor.contains(selection.anchorNode)
  ) {
    return false;
  }

  return rangeIsWithinTitleLine(editor, selection.getRangeAt(0));
}

function editorHeaderTypographyFormattingHidden(editor: HTMLElement) {
  const selection = window.getSelection();
  if (
    !selection?.rangeCount ||
    !selection.anchorNode ||
    !editor.contains(selection.anchorNode)
  ) {
    return false;
  }

  if (!selection.isCollapsed) {
    return editorSelectionIsWithinTitleLine(editor);
  }

  const activeLine = getActiveLineElement(editor);
  return Boolean(activeLine && isTitleLine(editor, activeLine));
}

function editorSelectionSpansTitleAndBody(
  editor: HTMLElement,
  range: Range,
) {
  if (range.collapsed) return false;

  let includesTitle = false;
  let includesBody = false;

  for (const line of getLineElements(editor)) {
    try {
      if (!range.intersectsNode(line)) continue;
    } catch {
      continue;
    }

    if (isTitleLine(editor, line)) {
      includesTitle = true;
    } else {
      includesBody = true;
    }

    if (includesTitle && includesBody) return true;
  }

  return false;
}

function clampEditorSelectionToTitleOrBody(editor: HTMLElement) {
  const selection = window.getSelection();
  if (
    !selection?.rangeCount ||
    selection.isCollapsed ||
    !selection.anchorNode ||
    !editor.contains(selection.anchorNode)
  ) {
    return;
  }

  const range = selection.getRangeAt(0);
  if (!editorSelectionSpansTitleAndBody(editor, range)) return;

  const anchorLine = getDetailLineFromNode(selection.anchorNode, editor);
  const titleLine = getLineElements(editor)[0];
  if (!anchorLine || !titleLine || !isTitleLine(editor, titleLine)) return;

  const titleRange = document.createRange();
  titleRange.selectNodeContents(titleLine);

  const nextRange = range.cloneRange();

  if (isTitleLine(editor, anchorLine)) {
    if (nextRange.compareBoundaryPoints(Range.START_TO_START, titleRange) < 0) {
      nextRange.setStart(titleRange.startContainer, titleRange.startOffset);
    }
    if (nextRange.compareBoundaryPoints(Range.END_TO_END, titleRange) > 0) {
      nextRange.setEnd(titleRange.endContainer, titleRange.endOffset);
    }
  } else if (nextRange.compareBoundaryPoints(Range.START_TO_START, titleRange) <= 0) {
    nextRange.setStart(titleRange.endContainer, titleRange.endOffset);
  }

  try {
    selection.removeAllRanges();
    selection.addRange(nextRange);
  } catch {
    // Ignore invalid ranges after DOM mutations.
  }
}

function isMultiClickMouseEvent(event: Pick<MouseEvent, "detail">) {
  return event.detail >= 2;
}

function shouldPlaceCaretAtLineStart(
  editor: HTMLElement,
  line: HTMLElement,
) {
  return isEmptyEditableBodyLine(editor, line);
}

function scheduleCaretAtLineStart(editor: HTMLElement, line: HTMLElement) {
  const place = () => {
    const selection = window.getSelection();
    if (!selection?.isCollapsed || !editor.contains(line)) return;
    if (!shouldPlaceCaretAtLineStart(editor, line)) return;
    if (isCaretAtStartOfLine(line)) {
      syncEditorBodyPlaceholderVisibility(editor, { focusedLine: line });
      return;
    }

    focusDetailLine(editor, line);
    syncEditorBodyPlaceholderVisibility(editor, { focusedLine: line });
  };

  place();
  requestAnimationFrame(place);
  window.setTimeout(place, 0);
}

function collapseEditorSelectionAtPoint(
  editor: HTMLElement,
  clientX: number,
  clientY: number,
) {
  const selection = window.getSelection();
  if (!selection) return;

  const probe = getCaretRangeFromPoint(clientX, clientY);
  if (probe && editor.contains(probe.startContainer)) {
    const probeLine = getDetailLineFromNode(probe.startContainer, editor);
    if (probeLine && shouldPlaceCaretAtLineStart(editor, probeLine)) {
      placeCaretInLine(probeLine);
      return;
    }

    if (probeLine && shouldPlaceCaretAtLineEnd(probeLine, clientX, clientY)) {
      placeCaretAtEndOfLine(probeLine);
      return;
    }

    try {
      selection.removeAllRanges();
      selection.addRange(probe);
      return;
    } catch {
      // Fall back to line-based caret placement below.
    }
  }

  const line = getLineElementAtPoint(editor, clientY);
  if (line && editor.contains(line)) {
    if (shouldPlaceCaretAtLineStart(editor, line)) {
      placeCaretInLine(line);
      return;
    }

    if (shouldPlaceCaretAtLineEnd(line, clientX, clientY)) {
      placeCaretAtEndOfLine(line);
    } else {
      placeCaretInLine(line);
    }
    return;
  }

  selection.removeAllRanges();
}

function rangeIntersectsFormatableTextOnLine(line: HTMLElement, range: Range) {
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.textContent?.replace(/[\u200B\uFEFF]/g, "").trim()) {
        return NodeFilter.FILTER_REJECT;
      }

      if (node.parentElement?.closest(".detail-image-wrapper")) {
        return NodeFilter.FILTER_REJECT;
      }

      try {
        if (!range.intersectsNode(node)) {
          return NodeFilter.FILTER_REJECT;
        }
      } catch {
        return NodeFilter.FILTER_REJECT;
      }

      return NodeFilter.FILTER_ACCEPT;
    },
  });

  return walker.nextNode() !== null;
}

function isFormatableDetailLine(
  editor: HTMLElement,
  line: HTMLElement,
  range?: Range | null,
) {
  if (isCodeLine(line) || isTitleLine(editor, line)) {
    return false;
  }

  if (!line.querySelector(".detail-image-wrapper")) {
    return true;
  }

  return Boolean(range && rangeIntersectsFormatableTextOnLine(line, range));
}

function resolveFormatMenuRange(
  editor: HTMLElement,
  savedRange: Range | null,
): Range | null {
  const selection = window.getSelection();
  const selectionInEditor = Boolean(
    selection?.rangeCount &&
      ((selection.anchorNode && editor.contains(selection.anchorNode)) ||
        (selection.focusNode && editor.contains(selection.focusNode))),
  );

  if (selectionInEditor && selection) {
    const current = selection.getRangeAt(0);
    if (!current.collapsed) {
      if (current.toString().trim()) {
        return current.cloneRange();
      }
      if (
        editorRangeHasSelectionContent(editor, current) ||
        rangeIsAttachmentOnlySelection(editor, current)
      ) {
        return null;
      }
    }
  }

  if (
    savedRange &&
    !savedRange.collapsed &&
    savedRange.toString().trim() &&
    editor.contains(savedRange.commonAncestorContainer)
  ) {
    return savedRange.cloneRange();
  }

  return null;
}

function rangeHasFormatableEditorContent(
  editor: HTMLElement,
  range: Range,
) {
  if (range.collapsed || !range.toString().trim()) {
    return false;
  }

  if (rangeIsAttachmentOnlySelection(editor, range)) {
    return false;
  }

  if (rangeIsWithinTitleLine(editor, range)) {
    return false;
  }

  let matchedLines: HTMLElement[] = [];

  for (const line of getLineElements(editor)) {
    try {
      if (range.intersectsNode(line)) {
        matchedLines.push(line);
      }
    } catch {
      // Ignore lines the range cannot test against.
    }
  }

  if (matchedLines.length === 0) {
    matchedLines = getSelectedBlockLinesInRange(editor, range);
  }

  return matchedLines.some((line) =>
    isFormatableDetailLine(editor, line, range),
  );
}

const FORMATTED_INLINE_TAGS = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "MARK",
  "SUB",
  "SUP",
  "FONT",
  "A",
]);

function lineHasCustomLineHeight(line: HTMLElement) {
  const inline = line.style.lineHeight.trim();
  const cssVar = line.style.getPropertyValue("--detail-line-height").trim();

  if (inline) {
    const parsed = Number.parseFloat(inline);
    if (Number.isFinite(parsed) && !isDefaultDetailLineHeight(parsed)) {
      return true;
    }
  }

  if (cssVar) {
    const parsed = Number.parseFloat(cssVar);
    if (Number.isFinite(parsed) && !isDefaultDetailLineHeight(parsed)) {
      return true;
    }
  }

  return false;
}

function elementHasAppliedTextColor(element: HTMLElement) {
  const inlineColor = element.style.color.trim();
  if (!inlineColor) return false;

  return (
    !colorsEquivalent(inlineColor, DEFAULT_TEXT_COLOR) &&
    !colorsEquivalent(inlineColor, "#555555") &&
    !colorsEquivalent(inlineColor, "#71717a")
  );
}

function elementHasClearableFormatting(element: HTMLElement) {
  if (FORMATTED_INLINE_TAGS.has(element.tagName)) {
    return true;
  }

  if (element.tagName === "FONT") {
    if (
      element.hasAttribute("face") ||
      element.hasAttribute("size") ||
      element.hasAttribute("color")
    ) {
      return true;
    }
  }

  if (elementHasAppliedTextColor(element)) return true;

  const explicitBg = getExplicitBackgroundColor(element);
  if (explicitBg && isHighlightColor(explicitBg)) return true;

  if (element.tagName === "MARK") return true;

  if (
    element.style.fontSize &&
    !isDefaultDetailFontSize(element.style.fontSize)
  ) {
    return true;
  }

  if (
    element.style.fontFamily &&
    !isDefaultAppFont(element.style.fontFamily)
  ) {
    return true;
  }

  const fontWeight = element.style.fontWeight.trim();
  if (fontWeight && fontWeight !== "normal" && fontWeight !== "400") {
    return true;
  }

  const fontStyle = element.style.fontStyle.trim();
  if (fontStyle && fontStyle !== "normal") {
    return true;
  }

  const textDecoration = element.style.textDecorationLine.trim();
  if (textDecoration && textDecoration !== "none") {
    return true;
  }

  return false;
}

function selectionBoundaryHasClearableFormatting(
  node: Node,
  editor: HTMLElement,
): boolean {
  let current: Node | null = node;

  while (current && current !== editor) {
    if (current instanceof HTMLElement && elementHasClearableFormatting(current)) {
      return true;
    }
    current = current.parentNode;
  }

  return false;
}

function selectionHasActiveToolbarFormatting(editor: HTMLElement): boolean {
  const selection = window.getSelection();
  if (
    !selection?.rangeCount ||
    selection.isCollapsed ||
    !selection.anchorNode ||
    !editor.contains(selection.anchorNode)
  ) {
    return false;
  }

  const inline = getDetailSelectionInlineFormatState(editor);
  if (inline.bold || inline.italic || inline.underline || inline.highlight) {
    return true;
  }

  const textColor = getSelectionTextColor(editor);
  if (
    !colorsEquivalent(textColor, DEFAULT_TEXT_COLOR) &&
    !colorsEquivalent(textColor, "#555555") &&
    !colorsEquivalent(textColor, "#71717a")
  ) {
    return true;
  }

  const fontState = getDetailSelectionFontState(editor);
  if (fontState.size !== getDefaultDetailFontSizePx()) {
    return true;
  }

  if (
    fontState.familyId &&
    fontState.familyId !== "sans-serif" &&
    fontState.familyId !== "mixed"
  ) {
    return true;
  }

  if (!isDefaultDetailLineHeight(getDetailSelectionLineHeight(editor))) {
    return true;
  }

  return getActiveTextBlockType(editor) !== "text";
}

function rangeHasClearableFormatting(range: Range, editor: HTMLElement) {
  const lines = getSelectedBlockLinesInRange(editor, range).filter((line) =>
    isFormatableDetailLine(editor, line, range),
  );

  for (const line of lines) {
    if (lineHasCustomLineHeight(line)) return true;

    const lineType = line.dataset.lineType ?? "text";
    if (lineType !== "text") {
      return true;
    }
  }

  if (selectionBoundaryHasClearableFormatting(range.startContainer, editor)) {
    return true;
  }

  if (
    range.endContainer !== range.startContainer &&
    selectionBoundaryHasClearableFormatting(range.endContainer, editor)
  ) {
    return true;
  }

  for (const line of lines) {
    const walker = document.createTreeWalker(
      line,
      NodeFilter.SHOW_ELEMENT,
      {
        acceptNode(node) {
          if (!(node instanceof HTMLElement)) return NodeFilter.FILTER_REJECT;
          if (!range.intersectsNode(node)) return NodeFilter.FILTER_REJECT;
          if (node.closest(".detail-image-wrapper")) return NodeFilter.FILTER_REJECT;

          return elementHasClearableFormatting(node)
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_SKIP;
        },
      },
    );

    if (walker.nextNode() !== null) {
      return true;
    }
  }

  return false;
}

function selectionHasNonDefaultFormatting(
  editor: HTMLElement,
  savedRange?: Range | null,
) {
  const range = resolveFormatMenuRange(editor, savedRange ?? null);
  if (!range || !rangeHasFormatableEditorContent(editor, range)) {
    return false;
  }

  return (
    rangeHasClearableFormatting(range, editor) ||
    selectionHasActiveToolbarFormatting(editor)
  );
}

function captureLiveEditorFormatSelection(editor: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) {
    return null;
  }

  const liveRange = selection.getRangeAt(0);
  if (!editorRangeHasSelectionContent(editor, liveRange)) {
    return null;
  }

  if (
    !(selection.anchorNode && editor.contains(selection.anchorNode)) &&
    !(selection.focusNode && editor.contains(selection.focusNode))
  ) {
    return null;
  }

  return selection.getRangeAt(0).cloneRange();
}

function getRestorableSavedFormatRange(
  editor: HTMLElement,
  savedRange: Range | null,
): Range | null {
  if (
    !savedRange ||
    savedRange.collapsed ||
    !editor.contains(savedRange.commonAncestorContainer) ||
    !editorRangeHasSelectionContent(editor, savedRange)
  ) {
    return null;
  }

  return savedRange;
}

const FORMAT_MENU_ABOVE_SELECTION_GAP = 13;
const FORMAT_MENU_BELOW_SELECTION_GAP = 6;
const FORMAT_MENU_LARGE_SELECTION_LINE_THRESHOLD = 7;
const FORMAT_MENU_BELOW_FIRST_SELECTED_LINE_GAP = 30;
const FORMAT_MENU_BELOW_TRANSFORM_OFFSET_PX = 8;
const FORMAT_MENU_ESTIMATED_HEIGHT = 44;

const TASK_DETAILS_SELECTION_HORIZONTAL_PAD_PX = 5.5;
const TASK_DETAILS_SELECTION_TEXT_HORIZONTAL_INSET_PX = 3;
const TASK_DETAILS_SELECTION_HEIGHT_RATIO = 0.92;
const TASK_DETAILS_IMAGE_SELECTION_EXTRA_BOTTOM_PX = 5;
/** Distance from the image’s right edge to the selection highlight’s right edge. */
const TASK_DETAILS_IMAGE_SELECTION_RIGHT_EDGE_OUTSET_PX = 15;
/** Extra highlight height below the text, as a fraction of line height. */
const TASK_DETAILS_SELECTION_UNDER_TEXT_EXTRA_LINE_HEIGHT_RATIO = 0.1;

type TaskDetailsSelectionHighlightRect = {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Selection corner radius in px ((font size ÷ 2.5) × line-height ratio for that line). */
  borderRadius: number;
  backgroundColor: string;
};

function groupSelectionClientRectsByLine(rects: DOMRect[]) {
  const sorted = [...rects].sort((a, b) => a.top - b.top || a.left - b.left);
  const groups: DOMRect[][] = [];

  for (const rect of sorted) {
    const previousGroup = groups[groups.length - 1];
    if (previousGroup && Math.abs(rect.top - previousGroup[0].top) < 2) {
      previousGroup.push(rect);
    } else {
      groups.push([rect]);
    }
  }

  for (const group of groups) {
    group.sort((a, b) => a.left - b.left);
  }

  return groups;
}

function boundsFromClientRects(rects: DOMRect[]) {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;

  for (const rect of rects) {
    left = Math.min(left, rect.left);
    right = Math.max(right, rect.right);
    top = Math.min(top, rect.top);
    bottom = Math.max(bottom, rect.bottom);
  }

  return { left, right, top, bottom };
}

function findDetailLineForClientRectGroup(
  editor: HTMLElement,
  lineRects: DOMRect[],
) {
  if (lineRects.length === 0) return null;

  const centerY =
    (Math.min(...lineRects.map((rect) => rect.top)) +
      Math.max(...lineRects.map((rect) => rect.bottom))) /
    2;

  for (const line of getLineElements(editor)) {
    const rect = line.getBoundingClientRect();
    if (centerY >= rect.top - 1 && centerY <= rect.bottom + 1) {
      return line;
    }
  }

  return null;
}

function getDetailLineContentRightEdge(line: HTMLElement) {
  const rect = line.getBoundingClientRect();
  const style = window.getComputedStyle(line);
  const paddingEnd =
    Number.parseFloat(style.paddingInlineEnd) ||
    Number.parseFloat(style.paddingRight) ||
    0;
  return rect.right - paddingEnd;
}

/**
 * Multi-line selections often report full-width client rects on interior rows.
 * Clip each row to the portion of the selection that actually sits on that line.
 */
function getLineGroupHorizontalTextBounds(
  editor: HTMLElement,
  range: Range,
  lineRects: DOMRect[],
) {
  const fallback = boundsFromClientRects(lineRects);
  const line = findDetailLineForClientRectGroup(editor, lineRects);
  if (!line) {
    return { left: fallback.left, right: fallback.right };
  }

  const lineSelection = getLineSelectionRange(line, range);
  if (lineSelection.collapsed) {
    return { left: fallback.left, right: fallback.right };
  }

  const clippedRects = Array.from(lineSelection.getClientRects()).filter(
    (rect) => rect.width > 0 && rect.height > 0,
  );
  if (clippedRects.length === 0) {
    return { left: fallback.left, right: fallback.right };
  }

  const clipped = boundsFromClientRects(clippedRects);
  let left = clipped.left;
  let right = clipped.right;

  if (getTextBlockIndentEnd(line) > 0) {
    right = Math.min(right, getDetailLineContentRightEdge(line));
  }

  if (selectionIncludesListLineMarker(line, range)) {
    const markerLeft = line.getBoundingClientRect().left;
    left = Math.min(left, markerLeft);
  }

  return {
    left,
    right: Math.max(left, right),
  };
}

function horizontalSelectionHighlightBounds(left: number, right: number) {
  const pad = TASK_DETAILS_SELECTION_HORIZONTAL_PAD_PX;
  const inset = TASK_DETAILS_SELECTION_TEXT_HORIZONTAL_INSET_PX;
  return {
    left: left - pad + inset,
    width: right - left + pad * 2 - inset * 2,
  };
}

function getDetailImageWrapperSelectionHighlightHorizontalBounds(rect: DOMRect) {
  const textHighlightOutsetBeyondContent =
    TASK_DETAILS_SELECTION_HORIZONTAL_PAD_PX -
    TASK_DETAILS_SELECTION_TEXT_HORIZONTAL_INSET_PX;
  return horizontalSelectionHighlightBounds(
    rect.left,
    rect.right +
      TASK_DETAILS_IMAGE_SELECTION_RIGHT_EDGE_OUTSET_PX -
      textHighlightOutsetBeyondContent,
  );
}

function getDetailLineTextBlockStartX(line: HTMLElement) {
  const rect = line.getBoundingClientRect();
  const style = window.getComputedStyle(line);
  const paddingStart =
    Number.parseFloat(style.paddingInlineStart) ||
    Number.parseFloat(style.paddingLeft) ||
    0;
  return rect.left + paddingStart;
}

/** Straighten the left edge when multiple indented lines are selected from block start. */
function alignIndentedMultiLineSelectionHighlights(
  editor: HTMLElement,
  range: Range,
  highlights: TaskDetailsSelectionHighlightRect[],
  lineGroups: DOMRect[][],
) {
  if (highlights.length < 2 || highlights.length !== lineGroups.length) return;

  const indentedSelectedLines = getSelectedBlockLinesInRange(editor, range).filter(
    (line) => getTextBlockIndentStart(line) > 0,
  );
  if (indentedSelectedLines.length < 2) return;

  const blockStartXs = indentedSelectedLines.map(getDetailLineTextBlockStartX);
  const minBlockStart = Math.min(...blockStartXs);
  const maxBlockStart = Math.max(...blockStartXs);
  if (maxBlockStart - minBlockStart > 2) return;

  const blockAlignedLeft = horizontalSelectionHighlightBounds(
    minBlockStart,
    minBlockStart,
  ).left;
  const alignableIndices: number[] = [];

  for (let index = 0; index < lineGroups.length; index += 1) {
    const { left: textLeft } = getLineGroupHorizontalTextBounds(
      editor,
      range,
      lineGroups[index],
    );
    if (textLeft <= minBlockStart + 4) {
      alignableIndices.push(index);
    }
  }

  if (alignableIndices.length < 2) return;

  const unifiedLeft = Math.min(
    blockAlignedLeft,
    ...alignableIndices.map((index) => highlights[index].left),
  );

  for (const index of alignableIndices) {
    const highlight = highlights[index];
    const expand = highlight.left - unifiedLeft;
    if (expand > 0.5) {
      highlight.width += expand;
      highlight.left = unifiedLeft;
    }
  }
}

function computeSelectionHighlightBandForLine(
  top: number,
  bottom: number,
  metric: SelectionTextRectLineMetric | null,
  lineHeightPx: number,
) {
  let highlightTop = top;
  let highlightHeight = bottom - top;

  if (metric) {
    const fullLineHeightPx = metric.lineHeightPx;
    highlightHeight = fullLineHeightPx * TASK_DETAILS_SELECTION_HEIGHT_RATIO;
    const bandTop =
      fullLineHeightPx > metric.fontSizePx * 1.001
        ? bottom - fullLineHeightPx
        : (top + bottom) / 2 - fullLineHeightPx / 2;
    highlightTop = bandTop + (fullLineHeightPx - highlightHeight) / 2;
  }

  highlightHeight +=
    lineHeightPx * TASK_DETAILS_SELECTION_UNDER_TEXT_EXTRA_LINE_HEIGHT_RATIO;

  return { highlightTop, highlightHeight };
}

function summarizeLineMetricsForRects(
  metrics: SelectionTextRectLineMetric[],
  lineRects: DOMRect[],
) {
  let bestMetric: SelectionTextRectLineMetric | null = null;
  let maxFontSizePx = 0;
  let maxLineHeightPx = 0;

  for (const metric of metrics) {
    if (!lineMetricMatchesClientRects(metric, lineRects)) continue;
    if (!bestMetric || metric.lineHeightPx > bestMetric.lineHeightPx) {
      bestMetric = metric;
    }
    if (metric.fontSizePx > maxFontSizePx) {
      maxFontSizePx = metric.fontSizePx;
    }
    if (metric.lineHeightPx > maxLineHeightPx) {
      maxLineHeightPx = metric.lineHeightPx;
    }
  }

  return { bestMetric, maxFontSizePx, maxLineHeightPx };
}

function resolveEditorSelectionHighlightRange(
  editor: HTMLElement,
  rangeOverride?: Range | null,
): Range | null {
  if (
    rangeOverride &&
    !rangeOverride.collapsed &&
    editor.contains(rangeOverride.commonAncestorContainer) &&
    editorRangeHasSelectionContent(editor, rangeOverride)
  ) {
    return rangeOverride;
  }

  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) {
    return null;
  }

  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) {
    return null;
  }

  if (!editorRangeHasSelectionContent(editor, range)) {
    return null;
  }

  return range;
}

function getEditorSelectionHighlightRects(
  editor: HTMLElement,
  rangeOverride?: Range | null,
): TaskDetailsSelectionHighlightRect[] {
  if (
    editor.getAttribute("data-format-highlight-menu-open") === "true" ||
    editor.getAttribute("data-format-text-color-preview") === "true"
  ) {
    return [];
  }

  const range = resolveEditorSelectionHighlightRange(editor, rangeOverride);
  if (!range) {
    return [];
  }

  const selectedImageWrappers = getDetailImageWrappersInRange(editor, range);
  const selectedEmptyLines = getSelectedEmptyLinesForHighlight(editor, range);
  const clientRects = filterSelectionClientRectsForHighlight(
    Array.from(range.getClientRects()),
    selectedImageWrappers,
    selectedEmptyLines,
  );
  if (
    clientRects.length === 0 &&
    selectedImageWrappers.length === 0 &&
    selectedEmptyLines.length === 0
  ) {
    return [];
  }

  const lineMetrics = getSelectionTextRectLineMetrics(range);
  const editorFontSizePx =
    Number.parseFloat(window.getComputedStyle(editor).fontSize) || 15;
  // One colour for the whole selection (text, empty lines and images), so the
  // highlight does not change tone when a drag reaches an image.
  const selectionBackgroundColor = resolveSelectionHighlightBackground(
    getSelectionHighlightBaseColor(),
    getAverageForegroundColorInRange(editor, range),
    getSelectionTextBrightnessCoefficient(),
  );
  const highlights: TaskDetailsSelectionHighlightRect[] = [];
  const lineGroups = groupSelectionClientRectsByLine(clientRects);

  for (const lineRects of lineGroups) {
    const { top, bottom } = boundsFromClientRects(lineRects);
    let { left, right } = getLineGroupHorizontalTextBounds(
      editor,
      range,
      lineRects,
    );
    const { bestMetric, maxFontSizePx, maxLineHeightPx } =
      summarizeLineMetricsForRects(lineMetrics, lineRects);

    const metricsForLine = lineMetrics.filter((metric) =>
      lineMetricMatchesClientRects(metric, lineRects),
    );
    if (metricsForLine.length > 0) {
      const metricBounds = boundsFromClientRects(
        metricsForLine.map((metric) => metric.rect),
      );
      if (metricBounds.left !== Infinity) {
        const clippedWidth = right - left;
        const metricWidth = metricBounds.right - metricBounds.left;
        const line = findDetailLineForClientRectGroup(editor, lineRects);
        const lineWidth =
          line instanceof HTMLElement ? line.getBoundingClientRect().width : 0;
        if (
          metricWidth > 0 &&
          metricWidth + 8 < clippedWidth &&
          clippedWidth > lineWidth * 0.55
        ) {
          left = metricBounds.left;
          right = metricBounds.right;
        }
      }
    }

    const fontSizePx = maxFontSizePx || editorFontSizePx;
    const lineHeightPx =
      bestMetric?.lineHeightPx ??
      maxLineHeightPx ??
      fontSizePx * getDefaultDetailLineHeight();
    const lineHeightRatio = fontSizePx > 0 ? lineHeightPx / fontSizePx : 1;
    const borderRadius = (fontSizePx / 6.5) * lineHeightRatio;

    const { highlightTop, highlightHeight } = computeSelectionHighlightBandForLine(
      top,
      bottom,
      bestMetric,
      lineHeightPx,
    );
    const horizontal = horizontalSelectionHighlightBounds(left, right);

    highlights.push({
      left: horizontal.left,
      top: highlightTop,
      width: horizontal.width,
      height: highlightHeight,
      borderRadius,
      backgroundColor: selectionBackgroundColor,
    });
  }

  alignIndentedMultiLineSelectionHighlights(
    editor,
    range,
    highlights,
    lineGroups,
  );

  for (const line of selectedEmptyLines) {
    highlights.push(getEmptyLineSelectionHighlight(line, selectionBackgroundColor));
  }

  for (const wrapper of selectedImageWrappers) {
    const rect = wrapper.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;

    const horizontal =
      getDetailImageWrapperSelectionHighlightHorizontalBounds(rect);

    highlights.push({
      left: horizontal.left,
      top: rect.top,
      width: horizontal.width,
      height: rect.height + TASK_DETAILS_IMAGE_SELECTION_EXTRA_BOTTOM_PX,
      borderRadius: 8,
      backgroundColor: selectionBackgroundColor,
    });
  }

  return highlights;
}

function clientRectsMatch(a: DOMRect, b: DOMRect) {
  return (
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

/** Empty rows inside the selection (they report a full-width element box). */
function getSelectedEmptyLinesForHighlight(editor: HTMLElement, range: Range) {
  return getLineElements(editor).filter((line) => {
    if (line.querySelector(".detail-image-wrapper, .detail-file-attachment-wrapper")) {
      return false;
    }
    if (!isDetailLineEmpty(line)) return false;
    try {
      // Only rows the selection passes through, not the row it merely touches.
      return (
        range.intersectsNode(line) &&
        range.comparePoint(line, 0) <= 0 &&
        range.comparePoint(line, line.childNodes.length) >= 0 &&
        !(range.endContainer === line && range.endOffset === 0) &&
        !(range.startContainer === line && range.startOffset === line.childNodes.length)
      );
    } catch {
      return false;
    }
  });
}

/**
 * `range.getClientRects()` also returns boxes for elements the selection fully
 * contains: image wrappers, their (hidden) toolbar labels and empty rows. Those
 * are drawn separately, so drop them here.
 */
function filterSelectionClientRectsForHighlight(
  rects: DOMRect[],
  imageWrappers: HTMLElement[],
  emptyLines: HTMLElement[],
) {
  const excluded: DOMRect[] = [];
  for (const wrapper of imageWrappers) {
    excluded.push(...Array.from(wrapper.getClientRects()));
    const line = wrapper.closest(".detail-line");
    if (line) excluded.push(...Array.from(line.getClientRects()));
    for (const node of wrapper.querySelectorAll("*")) {
      excluded.push(...Array.from(node.getClientRects()));
    }
  }
  const wrapperBounds = imageWrappers.map((wrapper) =>
    wrapper.getBoundingClientRect(),
  );
  for (const line of emptyLines) {
    excluded.push(...Array.from(line.getClientRects()));
    for (const node of line.querySelectorAll("*")) {
      excluded.push(...Array.from(node.getClientRects()));
    }
  }

  return rects.filter((rect) => {
    if (rect.width <= 0 || rect.height <= 0) return false;
    if (excluded.some((other) => clientRectsMatch(rect, other))) return false;
    // Text rects that sit inside an image wrapper (toolbar labels).
    return !wrapperBounds.some(
      (bounds) =>
        rect.left >= bounds.left - 1 &&
        rect.right <= bounds.right + 1 &&
        rect.top >= bounds.top - 40 &&
        rect.bottom <= bounds.bottom + 1,
    );
  });
}

/** A short rounded "newline" mark at the start of an empty selected row. */
function getEmptyLineSelectionHighlight(
  line: HTMLElement,
  backgroundColor: string,
): TaskDetailsSelectionHighlightRect {
  const style = window.getComputedStyle(line);
  const fontSizePx = Number.parseFloat(style.fontSize) || 15;
  const parsedLineHeight = Number.parseFloat(style.lineHeight);
  const lineHeightPx = Number.isFinite(parsedLineHeight)
    ? parsedLineHeight
    : fontSizePx * getDefaultDetailLineHeight();
  const lineRect = line.getBoundingClientRect();
  const contentLeft = getDetailLineTextBlockStartX(line);
  const top = lineRect.top;
  const { highlightTop, highlightHeight } = computeSelectionHighlightBandForLine(
    top,
    top + lineHeightPx,
    { rect: lineRect, lineHeightPx, fontSizePx },
    lineHeightPx,
  );
  const horizontal = horizontalSelectionHighlightBounds(
    contentLeft,
    contentLeft + fontSizePx * 0.35,
  );
  const lineHeightRatio = fontSizePx > 0 ? lineHeightPx / fontSizePx : 1;

  return {
    left: horizontal.left,
    top: highlightTop,
    width: horizontal.width,
    height: highlightHeight,
    borderRadius: (fontSizePx / 6.5) * lineHeightRatio,
    backgroundColor,
  };
}

type SelectionTextRectLineMetric = {
  rect: DOMRect;
  lineHeightPx: number;
  fontSizePx: number;
};

/** Per text-node client rects, tagged with the line-height of their element. */
function getSelectionTextRectLineMetrics(range: Range) {
  const metrics: SelectionTextRectLineMetric[] = [];
  const root = range.commonAncestorContainer;
  const nodes: Text[] = [];

  if (root.nodeType === Node.TEXT_NODE) {
    nodes.push(root as Text);
  } else {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      nodes.push(node as Text);
    }
  }

  for (const node of nodes) {
    if (!range.intersectsNode(node)) continue;
    const parent = node.parentElement;
    if (!parent) continue;

    const style = window.getComputedStyle(parent);
    const fontSizePx = Number.parseFloat(style.fontSize);
    if (!Number.isFinite(fontSizePx) || fontSizePx <= 0) continue;
    const parsedLineHeight = Number.parseFloat(style.lineHeight);
    const lineHeightPx = Number.isFinite(parsedLineHeight)
      ? parsedLineHeight
      : fontSizePx * 1.2;

    const textRange = document.createRange();
    textRange.setStart(
      node,
      node === range.startContainer ? range.startOffset : 0,
    );
    textRange.setEnd(
      node,
      node === range.endContainer ? range.endOffset : node.data.length,
    );

    for (const rect of Array.from(textRange.getClientRects())) {
      if (rect.width > 0 && rect.height > 0) {
        metrics.push({ rect, lineHeightPx, fontSizePx });
      }
    }
  }

  return metrics;
}

function lineMetricMatchesClientRects(
  metric: SelectionTextRectLineMetric,
  lineRects: DOMRect[],
) {
  return lineRects.some(
    (rect) =>
      Math.abs(rect.top - metric.rect.top) < 2 &&
      metric.rect.right > rect.left - 1 &&
      metric.rect.left < rect.right + 1,
  );
}

function findLineMetricForRects(
  metrics: SelectionTextRectLineMetric[],
  lineRects: DOMRect[],
) {
  return summarizeLineMetricsForRects(metrics, lineRects).bestMetric;
}

function maxFontSizeForLineRects(
  metrics: SelectionTextRectLineMetric[],
  lineRects: DOMRect[],
) {
  return summarizeLineMetricsForRects(metrics, lineRects).maxFontSizePx;
}

function maxLineHeightForLineRects(
  metrics: SelectionTextRectLineMetric[],
  lineRects: DOMRect[],
) {
  return summarizeLineMetricsForRects(metrics, lineRects).maxLineHeightPx;
}

function shouldPlaceFormatMenuBelowTitle(
  editor: HTMLElement,
  range: Range,
  selectedLines: HTMLElement[],
  selectionTop: number,
) {
  const titleLine = getLineElements(editor)[0];
  if (!titleLine || !isTitleLine(editor, titleLine)) return false;

  if (selectedLines.some((line) => isTitleLine(editor, line))) {
    return true;
  }

  const titleBottom = titleLine.getBoundingClientRect().bottom;
  const toolbarBottomWhenAbove =
    selectionTop -
    FORMAT_MENU_ABOVE_SELECTION_GAP -
    FORMAT_MENU_ESTIMATED_HEIGHT;

  return toolbarBottomWhenAbove < titleBottom;
}

function getFormatableSelectedLines(editor: HTMLElement, range: Range) {
  return getLineElements(editor).filter(
    (line) =>
      range.intersectsNode(line) &&
      isFormatableDetailLine(editor, line, range),
  );
}

function getFormatMenuSelectionBounds(
  range: Range,
  selectedLines: HTMLElement[],
) {
  const rects = Array.from(range.getClientRects()).filter(
    (rect) => rect.width > 0 && rect.height > 0,
  );

  if (rects.length > 0) {
    return {
      left: Math.min(...rects.map((rect) => rect.left)),
      right: Math.max(...rects.map((rect) => rect.right)),
      top: Math.min(...rects.map((rect) => rect.top)),
      bottom: Math.max(...rects.map((rect) => rect.bottom)),
    };
  }

  const fallback = range.getBoundingClientRect();
  if (fallback.width > 0 || fallback.height > 0) {
    return {
      left: fallback.left,
      right: fallback.right,
      top: fallback.top,
      bottom: fallback.bottom,
    };
  }

  if (selectedLines.length > 0) {
    const lineRects = selectedLines.map((line) => line.getBoundingClientRect());
    return {
      left: Math.min(...lineRects.map((rect) => rect.left)),
      right: Math.max(...lineRects.map((rect) => rect.right)),
      top: Math.min(...lineRects.map((rect) => rect.top)),
      bottom: Math.max(...lineRects.map((rect) => rect.bottom)),
    };
  }

  return {
    left: fallback.left,
    right: fallback.right,
    top: fallback.top,
    bottom: fallback.bottom,
  };
}

function getFormatMenuPositionFromRange(range: Range, editor: HTMLElement) {
  const selectedLines = getLineElements(editor).filter((line) =>
    range.intersectsNode(line),
  );
  const formatableSelectedLines = getFormatableSelectedLines(editor, range);
  const selectionBounds = getFormatMenuSelectionBounds(range, selectedLines);
  const alignLeft = true;

  if (
    formatableSelectedLines.length >
    FORMAT_MENU_LARGE_SELECTION_LINE_THRESHOLD
  ) {
    const firstLine = formatableSelectedLines[0];
    const firstRect = firstLine.getBoundingClientRect();

    return {
      x: selectionBounds.left,
      y:
        firstRect.bottom +
        FORMAT_MENU_BELOW_FIRST_SELECTED_LINE_GAP -
        FORMAT_MENU_BELOW_TRANSFORM_OFFSET_PX,
      alignLeft,
      placement: "below" as const,
      anchorBottom: firstRect.bottom,
      preferBelow: true,
    };
  }

  const shouldPlaceBelow = shouldPlaceFormatMenuBelowTitle(
    editor,
    range,
    selectedLines,
    selectionBounds.top,
  );

  if (shouldPlaceBelow) {
    return {
      x: selectionBounds.left,
      y: selectionBounds.bottom + FORMAT_MENU_BELOW_SELECTION_GAP,
      alignLeft,
      placement: "below" as const,
      anchorBottom: selectionBounds.bottom,
      preferBelow: true,
    };
  }

  return {
    x: selectionBounds.left,
    y: selectionBounds.top - FORMAT_MENU_ABOVE_SELECTION_GAP,
    alignLeft,
    placement: "above" as const,
    anchorBottom: selectionBounds.bottom,
  };
}

const FORMAT_MENU_VIEWPORT_PADDING = 8;

/** Matches `pl-[30px]` on `.task-details-editor` — line controls live in this gutter. */
const TASK_DETAILS_LINE_CONTROLS_GUTTER_PX = 30;

const TASK_DETAILS_EDITOR_MIN_HEIGHT_PX = 500;
const TASK_DETAILS_EDITOR_SHORT_CONTENT_MIN_HEIGHT_VH = 0.85;
const TASK_DETAILS_EDITOR_MODAL_MIN_HEIGHT_PX = 88;
const TASK_DETAILS_EDITOR_BOTTOM_INSET_PX = 30;
/** Space between the modal editor and footer (8px tighter than the default editor inset). */
const TASK_DETAILS_EDITOR_MODAL_BOTTOM_INSET_PX = 14;
const TASK_DETAILS_EDITOR_MODAL_MAX_HEIGHT_PX = 560;
const TASK_DETAILS_EDITOR_MODAL_MAX_HEIGHT_VH = 0.6;

function getEditorReservedBelowSpacePx(
  editor: HTMLElement,
  panel: HTMLElement | null,
  isModalLayout: boolean,
) {
  let reserved = isModalLayout
    ? TASK_DETAILS_EDITOR_MODAL_BOTTOM_INSET_PX
    : TASK_DETAILS_EDITOR_BOTTOM_INSET_PX;

  const contentRoot = editor.closest("[data-task-details-content]");
  if (contentRoot instanceof HTMLElement) {
    const styles = window.getComputedStyle(contentRoot);
    reserved += parseFloat(styles.paddingBottom) || 0;

    const subtasks = contentRoot.querySelector("[data-task-details-subtasks]");
    if (subtasks instanceof HTMLElement) {
      reserved += subtasks.getBoundingClientRect().height;
    }
  }

  if (isModalLayout && panel) {
    const footer = panel.querySelector("footer");
    if (footer instanceof HTMLElement) {
      reserved += footer.getBoundingClientRect().height;
    }
  }

  return reserved;
}

function getModalEditorChromeHeightPx(
  editor: HTMLElement,
  panel: HTMLElement | null,
) {
  const dialog = panel?.closest<HTMLElement>(".calendar-task-modal");
  const chromeOriginTop = dialog?.getBoundingClientRect().top ?? panel?.getBoundingClientRect().top ?? editor.getBoundingClientRect().top;

  return (
    editor.getBoundingClientRect().top -
    chromeOriginTop +
    getEditorReservedBelowSpacePx(editor, panel, true)
  );
}

function getEditorMinHeightPx(
  _contentHeight: number,
  maxHeight: number,
  isModalLayout: boolean,
) {
  // Task modal (calendar view): fixed compact editor, independent of the
  // 85%-of-screen height used by the task detail window.
  if (isModalLayout) {
    return TASK_DETAILS_EDITOR_MODAL_MIN_HEIGHT_PX;
  }

  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  const screenMinHeight =
    viewportHeight * TASK_DETAILS_EDITOR_SHORT_CONTENT_MIN_HEIGHT_VH;

  return Math.min(screenMinHeight, maxHeight);
}

function getEditorMaxHeightPx(
  editor: HTMLElement,
  panel: HTMLElement | null,
  isModalLayout: boolean,
) {
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  const editorTop = editor.getBoundingClientRect().top;
  const reservedBelow = getEditorReservedBelowSpacePx(
    editor,
    panel,
    isModalLayout,
  );
  const minHeightFloor = isModalLayout
    ? TASK_DETAILS_EDITOR_MODAL_MIN_HEIGHT_PX
    : TASK_DETAILS_EDITOR_MIN_HEIGHT_PX;
  const viewportMax = Math.max(
    minHeightFloor,
    viewportHeight - editorTop - reservedBelow,
  );

  if (!isModalLayout) {
    return viewportMax;
  }

  const dialog = panel?.closest<HTMLElement>(".calendar-task-modal");
  const isRecurringPopup =
    dialog?.classList.contains("calendar-task-modal--recurring-popup") ||
    dialog?.classList.contains("calendar-task-modal--recurring");

  if (dialog) {
    const modalHeight = dialog.getBoundingClientRect().height;
    if (modalHeight > 0) {
      const chromeHeight = getModalEditorChromeHeightPx(editor, panel);
      const fillHeight = modalHeight - chromeHeight;
      const fillsModalBody =
        isRecurringPopup ||
        modalHeight >= CALENDAR_TASK_MODAL_MIN_HEIGHT_PX - 2;

      if (fillsModalBody) {
        return Math.max(TASK_DETAILS_EDITOR_MODAL_MIN_HEIGHT_PX, fillHeight);
      }
    }
  }

  const modalCap = Math.min(
    viewportHeight * TASK_DETAILS_EDITOR_MODAL_MAX_HEIGHT_VH,
    TASK_DETAILS_EDITOR_MODAL_MAX_HEIGHT_PX,
  );

  return Math.max(
    TASK_DETAILS_EDITOR_MODAL_MIN_HEIGHT_PX,
    Math.min(viewportMax, modalCap),
  );
}

function scrollActiveLineIntoEditorView(editor: HTMLElement) {
  const activeLine = getActiveLineElement(editor);
  if (!activeLine) return;

  const scrollContainer = getTaskDetailsEditorScrollContainer(editor);
  const containerRect = scrollContainer.getBoundingClientRect();
  const lineRect = activeLine.getBoundingClientRect();
  const padding = 20;

  if (lineRect.bottom > containerRect.bottom - padding) {
    scrollContainer.scrollTop +=
      lineRect.bottom - containerRect.bottom + padding;
  } else if (lineRect.top < containerRect.top + padding) {
    scrollContainer.scrollTop -= containerRect.top - lineRect.top + padding;
  }
}

/** When Enter splits a line in the lower part of the viewport, scroll so the caret row stays put. */
const TASK_DETAILS_EDITOR_ENTER_NEAR_BOTTOM_ROWS = 3;

type TaskDetailsEditorEnterScrollAnchor = {
  lineTopInView: number;
  distanceFromBottom: number;
  rowHeight: number;
};

function getTaskDetailsEditorScrollContainer(editor: HTMLElement) {
  if (editor.scrollHeight > editor.clientHeight + 1) {
    return editor;
  }

  let node: HTMLElement | null = editor.parentElement;
  while (node) {
    if (node.scrollHeight > node.clientHeight + 1) {
      const overflowY = window.getComputedStyle(node).overflowY;
      if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
        return node;
      }
    }
    if (node.hasAttribute("data-task-details-panel")) {
      break;
    }
    node = node.parentElement;
  }

  return editor;
}

function captureTaskDetailsEditorEnterScrollAnchor(
  editor: HTMLElement,
): TaskDetailsEditorEnterScrollAnchor | null {
  const activeLine = getActiveLineElement(editor);
  if (!activeLine) return null;

  const scrollContainer = getTaskDetailsEditorScrollContainer(editor);
  const containerRect = scrollContainer.getBoundingClientRect();
  const lineRect = activeLine.getBoundingClientRect();
  const rowHeight = Math.max(lineRect.height, 1);

  return {
    lineTopInView: lineRect.top - containerRect.top,
    distanceFromBottom: containerRect.bottom - lineRect.bottom,
    rowHeight,
  };
}

function applyTaskDetailsEditorEnterNearBottomScroll(
  editor: HTMLElement,
  anchor: TaskDetailsEditorEnterScrollAnchor,
) {
  if (
    anchor.distanceFromBottom >
    anchor.rowHeight * TASK_DETAILS_EDITOR_ENTER_NEAR_BOTTOM_ROWS
  ) {
    return;
  }

  const activeLine = getActiveLineElement(editor);
  if (!activeLine) return;

  const scrollContainer = getTaskDetailsEditorScrollContainer(editor);
  if (scrollContainer.scrollHeight <= scrollContainer.clientHeight + 1) {
    return;
  }

  const containerRect = scrollContainer.getBoundingClientRect();
  const lineRect = activeLine.getBoundingClientRect();
  const currentTopInView = lineRect.top - containerRect.top;
  const delta = currentTopInView - anchor.lineTopInView;
  if (Math.abs(delta) < 0.5) return;

  const maxScrollTop = scrollContainer.scrollHeight - scrollContainer.clientHeight;
  scrollContainer.scrollTop = Math.min(
    maxScrollTop,
    Math.max(0, scrollContainer.scrollTop + delta),
  );
}

function isPointerInLineControlsGutter(clientX: number, editor: HTMLElement) {
  const rect = editor.getBoundingClientRect();
  return clientX - rect.left <= TASK_DETAILS_LINE_CONTROLS_GUTTER_PX;
}

function clampFormatMenuPosition(
  position: FormatMenuState,
  menuWidth: number,
  menuHeight: number,
  bounds: FormatMenuClampBounds = getDefaultFormatMenuClampBounds(),
  /** Height of an open toolbar submenu that opens above the toolbar (0 when closed). */
  submenuAboveHeight = 0,
): FormatMenuState {
  const { alignLeft, anchorBottom } = position;
  let { x, y } = position;
  let placement = position.placement ?? "above";

  if (alignLeft) {
    x = Math.max(bounds.left, Math.min(x, bounds.right - menuWidth));
  } else {
    const half = menuWidth / 2;
    x = Math.max(bounds.left + half, Math.min(x, bounds.right - half));
  }

  const aboveTop = y - menuHeight - submenuAboveHeight;
  if (placement === "above" && aboveTop < bounds.top) {
    placement = "below";
    y =
      (anchorBottom ?? y + menuHeight + 16) + FORMAT_MENU_BELOW_SELECTION_GAP;
  } else if (placement === "below" && y + menuHeight > bounds.bottom) {
    if (
      !position.preferBelow &&
      (anchorBottom ?? y) -
        menuHeight -
        submenuAboveHeight -
        FORMAT_MENU_ABOVE_SELECTION_GAP >=
        bounds.top
    ) {
      placement = "above";
      y = (anchorBottom ?? y) - FORMAT_MENU_ABOVE_SELECTION_GAP;
    } else {
      y = Math.min(y, bounds.bottom - menuHeight);
    }
  }

  return { x, y, alignLeft, placement, anchorBottom, preferBelow: position.preferBelow };
}

const TASK_DETAILS_SKELETON_BAR_CLASS =
  "task-details-skeleton-bar animate-pulse rounded-[12px]";

function TaskDetailsSkeleton() {
  return (
    <div className="flex flex-col px-2 pb-4" aria-hidden="true">
      <div className="min-h-[850px] rounded-xl bg-white py-3 pl-[60px] pr-3 dark:bg-zinc-950">
        <div className={`h-7 w-1/2 ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
        <div className={`mt-5 h-3.5 w-[92%] ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
        <div className={`mt-2.5 h-3.5 w-[85%] ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
        <div className={`mt-2.5 h-3.5 w-[78%] ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
        <div className={`mt-2.5 h-3.5 w-[64%] ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
      </div>
    </div>
  );
}

export function TaskDetailsPanel({
  taskId,
  taskSnapshot = null,
  focusNoteAtEndRequest = 0,
  focusTaskTitleRequest = 0,
  suppressDetailsTitleFocusRef,
  registerSaveController,
  onDetailsSaved,
  onTaskHasDetailsKnown,
  onTaskRenamed,
  onDueDateUpdated,
  onToggleTask,
  onMarkTaskComplete,
  recurrenceOccurrenceDateKey = null,
  onCompleteRecurringOccurrence,
  subtasks = [],
  canManageSubtasks = false,
  onAddSubtask,
  onRenameSubtask,
  onDeleteSubtask,
  onEditSubtask,
  onRecurrenceUpdated,
  onSaveTaskRecurrence,
  onBack,
  layout = "default",
  modalFooterConfig = null,
  modalCreateAction = null,
  hideModalFormatToggle = false,
  hideModalHeaderInlineFormatting = false,
  isRecurringCalendarModal = false,
  modalTaskNavigation = null,
  onClose,
  onExpandFromModal,
  detailsFullscreen = false,
  onEnterDetailsFullscreen,
  onExitDetailsFullscreen,
  onImagePreviewOpenChange,
  imagePreviewCloseRequest = 0,
  noteMenu = null,
  calendarMarkCompleteIcon = false,
}: TaskDetailsPanelProps) {
  const { timeFormatPreference } = useTimeFormatPreference();
  const isModalLayout = layout === "modal";
  const useCalendarMarkCompleteIcon =
    isModalLayout || calendarMarkCompleteIcon;
  const calendarModalFooterMinHeightPx = isRecurringCalendarModal
    ? CALENDAR_RECURRING_TASK_MODAL_FOOTER_MIN_HEIGHT_PX
    : CALENDAR_TASK_MODAL_FOOTER_MIN_HEIGHT_PX;
  const [task, setTask] = useState<TaskDetails | null>(null);
  const [modalCreateHasTitle, setModalCreateHasTitle] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [showClipboardNotice, setShowClipboardNotice] = useState(false);
  const [clipboardNoticeMessage, setClipboardNoticeMessage] = useState("Clipboard");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [formatMenu, setFormatMenu] = useState<FormatMenuState | null>(null);
  const [lineControls, setLineControls] = useState<LineControlItem[]>([]);
  const [dropIndicator, setDropIndicator] = useState<DropIndicatorState | null>(null);
  const [editorSelectionHighlightRects, setEditorSelectionHighlightRects] =
    useState<TaskDetailsSelectionHighlightRect[]>([]);
  const [editorDropKind, setEditorDropKind] = useState<EditorDropFileKind | null>(
    null,
  );
  const [isDetailsBodyLoading, setIsDetailsBodyLoading] = useState(false);
  const [showCalendarModalEditorScrollTopFade, setShowCalendarModalEditorScrollTopFade] =
    useState(false);
  const [imageLightbox, setImageLightbox] = useState<{
    items: DetailImageLightboxItem[];
    index: number;
    originRect: LightboxOriginRect | null;
  } | null>(null);
  type DetailPdfPreviewSession = {
    id: string;
    url: string;
    displayName: string;
    startInAnnotateMode?: boolean;
    startInExtractTextMode?: boolean;
  };
  const [pdfPreviewSessions, setPdfPreviewSessions] = useState<
    DetailPdfPreviewSession[]
  >([]);
  const pdfPreviewSessionIdRef = useRef(0);
  const isImageLightboxOpen =
    imageLightbox !== null || pdfPreviewSessions.length > 0;
  const onImagePreviewOpenChangeRef = useRef(onImagePreviewOpenChange);
  onImagePreviewOpenChangeRef.current = onImagePreviewOpenChange;
  const lastImagePreviewCloseRequestRef = useRef(imagePreviewCloseRequest);

  useEffect(() => {
    onImagePreviewOpenChangeRef.current?.(isImageLightboxOpen);
  }, [isImageLightboxOpen]);

  useEffect(() => {
    return () => onImagePreviewOpenChangeRef.current?.(false);
  }, []);

  useEffect(() => {
    if (lastImagePreviewCloseRequestRef.current === imagePreviewCloseRequest) {
      return;
    }
    lastImagePreviewCloseRequestRef.current = imagePreviewCloseRequest;
    setImageLightbox(null);
    setPdfPreviewSessions([]);
  }, [imagePreviewCloseRequest]);

  useEffect(() => {
    if (!imageLightbox) return;

    const wrappers = imageLightbox.items.map((item) => item.wrapper);
    const activeWrapper = wrappers[imageLightbox.index];
    if (!activeWrapper) return;

    activeWrapper.dataset.lightboxActive = "true";
    return () => {
      for (const wrapper of wrappers) {
        delete wrapper.dataset.lightboxActive;
      }
    };
  }, [imageLightbox]);

  const [imageCrop, setImageCrop] = useState<{
    wrapper: HTMLElement;
    src: string;
  } | null>(null);
  const [imageExtractText, setImageExtractText] = useState<{
    wrapper: HTMLElement;
    src: string;
    reviewText?: string;
  } | null>(null);
  const [imageExtractInserting, setImageExtractInserting] = useState(false);
  const [imageAnnotate, setImageAnnotate] = useState<{
    wrapper: HTMLElement;
    src: string;
  } | null>(null);
  const [imageEditToast, setImageEditToast] = useState<string | null>(null);
  const imageEditToastTimerRef = useRef<number | null>(null);
  const [imageDeleteConfirm, setImageDeleteConfirm] = useState<{
    targets: Array<{
      wrapper: HTMLElement;
      filename: string | null;
      previewImageFilename?: string | null;
      previewSrc: string;
      kind: "image" | "file";
      displayName?: string;
      isPdf?: boolean;
    }>;
  } | null>(null);
  const imageDeleteConfirmRef = useRef(imageDeleteConfirm);
  imageDeleteConfirmRef.current = imageDeleteConfirm;
  const openImageDeleteConfirmRef = useRef<(wrappers: HTMLElement[]) => void>(
    () => {},
  );
  const [addBlockMenu, setAddBlockMenu] = useState<AddBlockMenuState | null>(null);
  const [slashCommandMenu, setSlashCommandMenu] =
    useState<SlashCommandMenuState | null>(null);
  const [isDateMenuOpen, setIsDateMenuOpen] = useState(false);
  const [isDateMenuShellMounted, setIsDateMenuShellMounted] = useState(false);
  const [taskReminderOptionId, setTaskReminderOptionId] =
    useState<TaskReminderOptionId | null>(null);
  const taskReminderByIdRef = useRef<Map<string, TaskReminderOptionId>>(
    new Map(),
  );
  const [dateMenuPosition, setDateMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [undoActionLabel, setUndoActionLabel] = useState<string | null>(null);
  const [redoActionLabel, setRedoActionLabel] = useState<string | null>(null);
  const [noteMenuView, setNoteMenuView] = useState<TaskRowContextMenuView | null>(
    null,
  );
  const [noteMenuMoveQuery, setNoteMenuMoveQuery] = useState("");
  const [noteMenuLabelQuery, setNoteMenuLabelQuery] = useState("");
  const [noteMenuAssignedLabelIds, setNoteMenuAssignedLabelIds] = useState<
    string[]
  >([]);
  const [isNoteMenuLabelSubmitting, setIsNoteMenuLabelSubmitting] =
    useState(false);
  const noteMenuButtonRef = useRef<HTMLButtonElement>(null);
  const noteMenuRef = useRef<HTMLDivElement>(null);
  const noteMenuOpenTimerRef = useRef<number | null>(null);
  const noteMenuCloseTimerRef = useRef<number | null>(null);
  const hoverOpenedNoteMenuRef = useRef(false);
  const [openFormatDropdown, setOpenFormatDropdown] =
    useState<FormatToolbarDropdown | null>(null);
  /** Hides native selection fill while hovering text-color swatches (live preview). */
  const [textColorPreviewHoverActive, setTextColorPreviewHoverActive] =
    useState(false);
  const [openHeaderFormatDropdown, setOpenHeaderFormatDropdown] =
    useState<HeaderFormatDropdown | null>(null);
  const [isModalFormatToolbarOpen, setIsModalFormatToolbarOpen] = useState(false);
  const [openModalFormatDropdown, setOpenModalFormatDropdown] =
    useState<HeaderFormatDropdown | null>(null);
  const { defaultFontSizePx, defaultLineHeight } = useTaskEditorDefaults();
  const [formatMenuFontSize, setFormatMenuFontSize] =
    useState<DetailFontSizeOption>(() => getDefaultDetailFontSizeOption());
  const [formatMenuFontFamily, setFormatMenuFontFamily] =
    useState<DetailFontFamilyId>(() => getAppFontFamilyId());
  const [formatMenuBlockType, setFormatMenuBlockType] =
    useState<TextBlockType>("text");
  const [formatMenuLineHeight, setFormatMenuLineHeight] =
    useState<DetailLineHeightOption>(() =>
      normalizeDetailLineHeight(getDefaultDetailLineHeight()) as DetailLineHeightOption,
    );
  useEffect(() => {
    setFormatMenuFontSize(getDefaultDetailFontSizeOption());
    setFormatMenuLineHeight(
      normalizeDetailLineHeight(defaultLineHeight) as DetailLineHeightOption,
    );
  }, [defaultFontSizePx, defaultLineHeight]);
  const [formatMenuInlineFormats, setFormatMenuInlineFormats] =
    useState<FormatMenuInlineFormats>(DEFAULT_FORMAT_MENU_INLINE_FORMATS);
  const [formatMenuListLineType, setFormatMenuListLineType] = useState<
    "bullet" | "numbered" | "checklist" | null
  >(null);
  const [showHeaderClearFormatting, setShowHeaderClearFormatting] =
    useState(false);
  const [showHeaderTypographyFormatting, setShowHeaderTypographyFormatting] =
    useState(true);
  const [recurringCompleteScopeOpen, setRecurringCompleteScopeOpen] =
    useState(false);
  const [recurringContentSaveScopeOpen, setRecurringContentSaveScopeOpen] =
    useState(false);
  const [recurringContentDirty, setRecurringContentDirty] = useState(false);
  const markCompleteScopeAnchorRef = useRef<HTMLButtonElement>(null);
  const recurringContentUpdateAnchorRef = useRef<HTMLButtonElement>(null);
  const deferRecurringModalContentAutoSaveRef = useRef(false);
  const markCompleteButtonRef = useRef<HTMLButtonElement>(null);
  const [recentFormatColors, setRecentFormatColors] = useState<RecentFormatColor[]>(
    () => readRecentFormatColors(),
  );
  const [showLinkMenu, setShowLinkMenu] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkHasExisting, setLinkHasExisting] = useState(false);
  const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState(false);
  const savedDetailsRef = useRef("");
  const detailsRef = useRef("");
  const detailsUserModifiedRef = useRef(false);
  const isLargeContentRef = useRef(false);
  const saveStatusRef = useRef<SaveStatus>("idle");
  const taskIdRef = useRef<string | null>(null);
  const taskNameRef = useRef("");
  const syncedTitleRef = useRef("");
  const hydratedTaskIdRef = useRef<string | null>(null);
  const handledFocusNoteAtEndRequestRef = useRef(0);
  const handledFocusTaskTitleRequestRef = useRef(0);
  const pendingFocusTaskTitleRequestRef = useRef(0);
  const pendingFocusNoteAtEndRequestRef = useRef(0);
  const panelRef = useRef<HTMLElement>(null);
  const editorWrapperRef = useRef<HTMLDivElement>(null);
  const suppressImageLightboxClickRef = useRef(false);
  const suppressPdfPreviewClickRef = useRef(false);
  const suppressPdfPreviewClickTimerRef = useRef<number | null>(null);
  const lastPdfPreviewOpenAtRef = useRef(0);

  function armPdfPreviewClickSuppress() {
    suppressPdfPreviewClickRef.current = true;
    if (suppressPdfPreviewClickTimerRef.current !== null) {
      window.clearTimeout(suppressPdfPreviewClickTimerRef.current);
    }
    // preventDefault(pointerdown) can skip the follow-up click that clears this;
    // expire so later preview clicks are never permanently blocked.
    suppressPdfPreviewClickTimerRef.current = window.setTimeout(() => {
      suppressPdfPreviewClickTimerRef.current = null;
      suppressPdfPreviewClickRef.current = false;
    }, 500);
  }

  function clearPdfPreviewClickSuppress() {
    suppressPdfPreviewClickRef.current = false;
    if (suppressPdfPreviewClickTimerRef.current !== null) {
      window.clearTimeout(suppressPdfPreviewClickTimerRef.current);
      suppressPdfPreviewClickTimerRef.current = null;
    }
  }

  useEffect(() => {
    if (pdfPreviewSessions.length > 0) return;

    clearPdfPreviewClickSuppress();
    lastPdfPreviewOpenAtRef.current = 0;
    // Safety: remove any orphaned portal nodes that can block preview clicks.
    document
      .querySelectorAll(".task-detail-pdf-preview")
      .forEach((node) => node.remove());
  }, [pdfPreviewSessions.length]);

  useEffect(() => {
    return () => {
      if (suppressPdfPreviewClickTimerRef.current !== null) {
        window.clearTimeout(suppressPdfPreviewClickTimerRef.current);
      }
    };
  }, []);

  const editorRef = useRef<HTMLDivElement>(null);
  const editorHeightFrameRef = useRef<number | null>(null);
  const pendingEditorHeightSyncOptionsRef = useRef<{
    scrollActiveLineIntoView?: boolean;
  } | null>(null);
  const enterScrollAnchorRef = useRef<TaskDetailsEditorEnterScrollAnchor | null>(
    null,
  );
  const formatMenuRef = useRef<HTMLDivElement>(null);
  const headerFormatControlsRef = useRef<HTMLDivElement>(null);
  const headerFormatActionsRef = useRef<HTMLDivElement>(null);
  const formatOverflowMenuRef = useRef<HTMLDivElement>(null);
  const linkUrlInputRef = useRef<HTMLInputElement>(null);
  const linkTextInputRef = useRef<HTMLInputElement>(null);
  const savedLinkSelectionRef = useRef<Range | null>(null);
  const savedFormatSelectionRef = useRef<Range | null>(null);
  const textColorPreviewBaselineRef = useRef<string | null>(null);
  const textColorPreviewMarkersPlacedRef = useRef(false);
  const fontSizeLivePreviewRafRef = useRef<number | null>(null);
  const fontSizeLivePreviewPendingRef = useRef<DetailFontSizeOption | null>(
    null,
  );
  const fontSizeSliderDragActiveRef = useRef(false);
  const fontSizeLivePreviewLastAppliedRef = useRef<DetailFontSizeOption | null>(
    null,
  );
  const savedFormatLineIdsRef = useRef<string[]>([]);
  const openFormatDropdownRef = useRef<FormatToolbarDropdown | null>(null);
  openFormatDropdownRef.current = openFormatDropdown;
  const openHeaderFormatDropdownRef = useRef<HeaderFormatDropdown | null>(null);
  openHeaderFormatDropdownRef.current = openHeaderFormatDropdown;
  const openModalFormatDropdownRef = useRef<HeaderFormatDropdown | null>(null);
  openModalFormatDropdownRef.current = openModalFormatDropdown;
  const showLinkMenuRef = useRef(false);
  const addBlockMenuRef = useRef<HTMLDivElement>(null);
  const slashCommandMenuRef = useRef<HTMLDivElement>(null);
  const slashCommandMenuStateRef = useRef<SlashCommandMenuState | null>(null);
  slashCommandMenuStateRef.current = slashCommandMenu;
  const cancelSlashCommandRef = useRef<() => void>(() => {});
  const dateMenuRef = useRef<HTMLDivElement>(null);
  const blockContextMenuHoverDismissTimerRef = useRef<number | null>(null);
  const dateMenuCloseTimerRef = useRef<number | null>(null);
  const dateMenuHoverOpenTimerRef = useRef<number | null>(null);
  const dateMenuHoverDismissedRef = useRef(false);
  const dateMenuOpenFromClickRef = useRef(false);
  const isRecurrenceMenuOpenRef = useRef(false);
  const isReminderMenuOpenRef = useRef(false);
  const isTimeMenuOpenRef = useRef(false);
  const isDatePickerDateInputFocusedRef = useRef(false);
  const dateButtonRef = useRef<HTMLButtonElement>(null);
  const isDateMenuOpenRef = useRef(isDateMenuOpen);
  isDateMenuOpenRef.current = isDateMenuOpen;
  const dateScheduleUndoStackRef = useRef<TaskScheduleSnapshot[]>([]);
  const isApplyingScheduleUndoRef = useRef(false);
  const taskScheduleSnapshotSourceRef = useRef<TaskScheduleSnapshot | null>(null);

  useEffect(() => {
    if (!task) {
      taskScheduleSnapshotSourceRef.current = null;
      return;
    }

    taskScheduleSnapshotSourceRef.current = {
      dueDate: task.dueDate,
      dueTimeMinutes: task.dueTimeMinutes,
      dueDurationMinutes: task.dueDurationMinutes,
      dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
      recurrenceRule: task.recurrenceRule,
      reminderOptionId: taskReminderOptionId,
    };
  }, [task, taskReminderOptionId]);

  useEffect(() => {
    if (isDateMenuOpen) {
      setIsDateMenuShellMounted(true);
    }
  }, [isDateMenuOpen]);

  useEffect(() => {
    if (!isDateMenuOpen) {
      dateMenuOpenFromClickRef.current = false;
    }
  }, [isDateMenuOpen]);

  useLayoutEffect(() => {
    if (!isDateMenuOpen || !isModalLayout) return;

    function updateDateMenuPosition() {
      const anchor = dateButtonRef.current;
      if (!anchor) return;

      setDateMenuPosition(computeTaskDatePickerMenuPosition(anchor));
    }

    updateDateMenuPosition();
    window.addEventListener("resize", updateDateMenuPosition);
    window.addEventListener("scroll", updateDateMenuPosition, true);

    return () => {
      window.removeEventListener("resize", updateDateMenuPosition);
      window.removeEventListener("scroll", updateDateMenuPosition, true);
    };
  }, [isDateMenuOpen, isModalLayout]);

  useEffect(() => {
    if (!isDateMenuOpen) {
      isRecurrenceMenuOpenRef.current = false;
      isReminderMenuOpenRef.current = false;
    }
  }, [isDateMenuOpen]);

  useEffect(() => {
    if (!task) {
      setTaskReminderOptionId(null);
      return;
    }

    setTaskReminderOptionId(taskReminderByIdRef.current.get(task.id) ?? null);
  }, [task?.id]);

  const lineControlsRef = useRef<HTMLDivElement>(null);
  const hoveredLineRef = useRef<HTMLElement | null>(null);
  const clickedLineRef = useRef<HTMLElement | null>(null);
  const pendingClickLineRef = useRef<HTMLElement | null>(null);
  const pendingLineEndClickRef = useRef<{
    line: HTMLElement;
    clientX: number;
    clientY: number;
  } | null>(null);
  const activeLineControlsRef = useRef<HTMLElement | null>(null);
  const isMouseOverEditorRef = useRef(false);
  /** Keyboard navigation: line controls follow the caret line, not the mouse. */
  const lineControlsFollowCaretRef = useRef(false);
  const pointerInGutterRef = useRef(false);
  const isEditorPointerDownRef = useRef(false);
  const editorPointerDragAnchorRef = useRef<{
    node: Node;
    offset: number;
  } | null>(null);
  const editorPointerDownClientRef = useRef<{
    clientX: number;
    clientY: number;
  } | null>(null);
  const pointerDragSelectionRangeRef = useRef<Range | null>(null);
  const editorPreferNativeDragSelectionRef = useRef(false);
  const isRestoringEditorSelectionRef = useRef(false);
  const dragStateRef = useRef<{
    sourceIndex: number;
    sourceEndIndex: number;
    sourceLine: HTMLElement;
    sourceLines: HTMLElement[];
    dropIndex: number;
  } | null>(null);
  const previousTextRef = useRef("");
  const saveTimerRef = useRef<number | null>(null);
  const saveInFlightRef = useRef(false);
  const saveQueuedRef = useRef(false);
  const saveAbortRef = useRef(false);
  const lastSaveCompletedAtRef = useRef(0);
  const historyTimerRef = useRef<number | null>(null);
  const historyRef = useRef<EditorHistoryEntry[]>([]);
  const historyIndexRef = useRef(-1);
  const pendingHistoryLabelRef = useRef(EDITOR_HISTORY_DEFAULT_LABEL);
  const isApplyingHistoryRef = useRef(false);
  const isReadyRef = useRef(false);
  const editorFileDropDepthRef = useRef(0);
  const inputNormalizeFrameRef = useRef<number | null>(null);
  const inputNormalizeTimerRef = useRef<number | null>(null);
  const formatMenuTimerRef = useRef<number | null>(null);
  const formatMenuRevealTimerRef = useRef<number | null>(null);
  const formatMenuRevealFrameRef = useRef<number | null>(null);
  const formatMenuVisibleRef = useRef(false);
  /** True while the pointer is over the floating toolbar (or its portaled submenus). */
  const formatMenuPointerInsideRef = useRef(false);
  /** Keep toolbar x/y fixed while font size changes reflow the selection. */
  const formatMenuAnchorPositionLockedRef = useRef(false);
  const skipFormatMenuTypographySyncCountRef = useRef(0);
  const lineControlsTimerRef = useRef<number | null>(null);
  const titleSyncTimerRef = useRef<number | null>(null);
  const clipboardNoticeTimerRef = useRef<number | null>(null);
  const localPendingByTaskRef = useRef<
    Map<string, { details: string; title: string }>
  >(new Map());
  const requestSaveRef = useRef<
    ((mode?: "debounced" | "flush" | "immediate") => void) | null
  >(null);
  const taskStateRef = useRef<TaskDetails | null>(null);
  const taskSnapshotRef = useRef(taskSnapshot);
  const taskLoadHandlersRef = useRef<{
    hydrateFromTaskRecord: (
      loadedTask: TaskDetails,
      pendingLocal?: { details: string; title: string },
    ) => void;
    onTaskHasDetailsKnown?: (taskId: string, hasDetails: boolean) => void;
    captureTaskSnapshotForSwitch: (currentTaskId: string) => {
      title: string;
      details: string;
    };
    persistTaskContent: (
      taskId: string,
      content: { title: string; details: string },
      baseline?: { details: string; name: string },
    ) => Promise<boolean>;
    waitForSaveIdle: () => Promise<void>;
    closeFormatMenu: () => void;
  } | null>(null);

  taskStateRef.current = task;
  taskSnapshotRef.current = taskSnapshot;

  function shouldDeferEditorStructureSync(editor: HTMLElement) {
    return (
      isEditorPointerDownRef.current ||
      editorHasLiveExtendedTextSelection(editor)
    );
  }

  function runEditorLineEmptyStateSync(
    editor: HTMLElement,
    options?: { force?: boolean },
  ) {
    if (!options?.force && shouldDeferEditorStructureSync(editor)) return;

    const beforeClone = editor.cloneNode(true) as HTMLElement;
    prepareEditorHtmlForPersistence(beforeClone);
    const before = normalizeDetails(beforeClone.innerHTML);
    syncLineEmptyState(editor);
    syncEditorAttachmentCanvasLineBounds(editor);
    syncEditorBodyPlaceholderVisibility(editor, {
      hoveredLine: hoveredLineRef.current,
    });
    const afterClone = editor.cloneNode(true) as HTMLElement;
    prepareEditorHtmlForPersistence(afterClone);
    const after = normalizeDetails(afterClone.innerHTML);
    if (before !== after) {
      detailsRef.current = after;
    }
  }

  function syncEditorLineEmptyState(editor: HTMLElement) {
    runEditorLineEmptyStateSync(editor);
  }

  function setLineControlsPointerEventsEnabled(enabled: boolean) {
    const root = lineControlsRef.current;
    if (!root) return;

    root.querySelectorAll("button").forEach((button) => {
      button.style.pointerEvents = enabled ? "auto" : "none";
    });
  }

  const readEditorContent = useCallback(() => {
    if (editorRef.current) {
      const clone = editorRef.current.cloneNode(true) as HTMLElement;
      prepareEditorHtmlForPersistence(clone);
      return normalizeDetails(clone.innerHTML);
    }

    return normalizeDetails(detailsRef.current);
  }, []);

  const deferRecurringModalContentAutoSave = useMemo(
    () =>
      isModalLayout &&
      isRecurringCalendarModal &&
      Boolean(task && parseRecurrenceRule(task.recurrenceRule)),
    [isModalLayout, isRecurringCalendarModal, task],
  );

  useEffect(() => {
    deferRecurringModalContentAutoSaveRef.current =
      deferRecurringModalContentAutoSave;
    if (!deferRecurringModalContentAutoSave) {
      setRecurringContentDirty(false);
    }
  }, [deferRecurringModalContentAutoSave]);

  const readCurrentSplitContent = useCallback(() => {
    const editorHtml = readEditorContent();
    detailsRef.current = editorHtml;
    return splitEditorContent(editorHtml);
  }, [readEditorContent]);

  const resolveDetailsForPersistence = useCallback(
    (nextDetails: string, savedDetails: string) =>
      resolveTaskDetailsForSave(nextDetails, savedDetails, {
        allowClear: detailsUserModifiedRef.current,
      }),
    [],
  );

  const syncRecurringContentDirtyFlag = useCallback(() => {
    if (
      !deferRecurringModalContentAutoSaveRef.current ||
      !isReadyRef.current
    ) {
      setRecurringContentDirty(false);
      return;
    }

    const content = readCurrentSplitContent();
    const resolvedDetails = resolveDetailsForPersistence(
      content.details,
      savedDetailsRef.current,
    );
    const dirty =
      resolvedDetails !== savedDetailsRef.current ||
      (Boolean(content.title.trim()) &&
        content.title.trim() !== taskNameRef.current.trim());

    setRecurringContentDirty(dirty);
  }, [readCurrentSplitContent, resolveDetailsForPersistence]);

  const resolveEditableTitle = useCallback((rawTitle: string) => {
    const trimmed = rawTitle.trim();
    const savedName = taskNameRef.current.trim();
    return trimmed || savedName;
  }, []);

  const revertEmptyTitleToSavedBaseline = useCallback(() => {
    const savedName = taskNameRef.current.trim();
    if (!savedName) return false;

    const editor = editorRef.current;
    if (!editor || !isReadyRef.current) return false;

    const currentTitle = getEditorTitle(editor);
    if (currentTitle) return false;

    ensureBlockLines(editor);
    ensureTitleLine(editor);
    const titleLine = getLineElements(editor)[0];
    if (!titleLine) return false;

    titleLine.textContent = savedName;
    syncEditorLineEmptyState(editor);
    detailsRef.current = readEditorContent();
    syncedTitleRef.current = savedName;

    setTask((current) =>
      current ? { ...current, name: savedName } : current,
    );

    const currentTaskId = taskIdRef.current;
    if (currentTaskId) {
      onTaskRenamed(currentTaskId, savedName);
    }

    return true;
  }, [onTaskRenamed, readEditorContent]);

  const rememberPendingLocalSave = useCallback(() => {
    const currentTaskId = taskIdRef.current;
    if (!currentTaskId || !isReadyRef.current) return;

    const { title, details } = readCurrentSplitContent();
    const resolvedTitle = resolveEditableTitle(title);
    const titleChanged =
      Boolean(title.trim()) && title.trim() !== taskNameRef.current.trim();
    const resolvedDetails = resolveDetailsForPersistence(
      details,
      savedDetailsRef.current,
    );

    if (resolvedDetails !== savedDetailsRef.current || titleChanged) {
      localPendingByTaskRef.current.set(currentTaskId, {
        details: resolvedDetails,
        title: resolvedTitle,
      });
      return;
    }

    localPendingByTaskRef.current.delete(currentTaskId);
  }, [
    readCurrentSplitContent,
    resolveDetailsForPersistence,
    resolveEditableTitle,
  ]);

  const captureTaskSnapshotForSwitch = useCallback((currentTaskId: string) => {
    revertEmptyTitleToSavedBaseline();

    if (editorRef.current) {
      detailsRef.current = readEditorContent();
    }

    const editorHtml = detailsRef.current;
    const { title, details } = splitEditorContent(editorHtml);
    const resolvedTitle = resolveEditableTitle(title);
    const resolvedDetails = resolveDetailsForPersistence(
      details,
      savedDetailsRef.current,
    );

    if (
      resolvedDetails !== savedDetailsRef.current ||
      (Boolean(title.trim()) && title.trim() !== taskNameRef.current.trim())
    ) {
      localPendingByTaskRef.current.set(currentTaskId, {
        details: resolvedDetails,
        title: resolvedTitle,
      });
    }

    return { title: resolvedTitle, details: resolvedDetails };
  }, [
    readEditorContent,
    resolveDetailsForPersistence,
    resolveEditableTitle,
    revertEmptyTitleToSavedBaseline,
  ]);

  const clearPendingLocalSave = useCallback((currentTaskId: string) => {
    localPendingByTaskRef.current.delete(currentTaskId);
  }, []);

  const hydrateFromTaskRecord = useCallback(
    (
      loadedTask: TaskDetails,
      pendingLocal?: { details: string; title: string },
    ) => {
      const loadedDetails = normalizeDetails(loadedTask.details);
      const effectiveName =
        pendingLocal?.title?.trim() || loadedTask.name.trim() || loadedTask.name;
      const effectiveDetails = noteDetailsWithoutRedundantTitle(
        effectiveName,
        resolveTaskDetailsForLoad(pendingLocal?.details, loadedDetails),
        loadedTask.isNote,
      );
      const editorHtml = buildEditorHtmlFromTask(
        effectiveName,
        effectiveDetails,
      );

      setTask({
        ...loadedTask,
        name: effectiveName,
        dueDate: loadedTask.dueDate
          ? new Date(loadedTask.dueDate).toISOString()
          : null,
      });
      savedDetailsRef.current = loadedDetails;
      detailsRef.current = editorHtml;
      isLargeContentRef.current =
        effectiveDetails.length > LARGE_CONTENT_THRESHOLD ||
        editorHtml.length > LARGE_CONTENT_THRESHOLD;
      taskNameRef.current = loadedTask.name;
      syncedTitleRef.current = effectiveName;
      taskIdRef.current = loadedTask.id;
      isReadyRef.current = true;
      detailsUserModifiedRef.current = false;
      setRecurringContentDirty(false);
      hydratedTaskIdRef.current = null;
      setSaveStatus("idle");
      saveStatusRef.current = "idle";
      setSaveErrorMessage(null);
      setMetadataError(null);

      taskDetailsCache.set(loadedTask.id, {
        ...loadedTask,
        name: effectiveName,
        details: effectiveDetails,
        dueDate: loadedTask.dueDate
          ? new Date(loadedTask.dueDate).toISOString()
          : null,
      });

      const hasUnsavedLocal =
        effectiveDetails !== loadedDetails ||
        effectiveName.trim() !== loadedTask.name.trim();

      if (hasUnsavedLocal) {
        queueMicrotask(() => {
          requestSaveRef.current?.("immediate");
        });
      }
    },
    [],
  );

  const waitForSaveIdle = useCallback(async () => {
    while (saveInFlightRef.current) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 10);
      });
    }
  }, []);

  const syncEditorContent = useCallback(() => {
    const html = readEditorContent();
    detailsRef.current = html;
    if (isReadyRef.current) {
      detailsUserModifiedRef.current = true;
    }
    rememberPendingLocalSave();
    if (deferRecurringModalContentAutoSaveRef.current) {
      syncRecurringContentDirtyFlag();
    }
    return html;
  }, [
    readEditorContent,
    rememberPendingLocalSave,
    syncRecurringContentDirtyFlag,
  ]);

  const syncTitleToTaskList = useCallback(() => {
    const currentTaskId = taskIdRef.current;
    const editor = editorRef.current;
    if (!currentTaskId || !editor || !isReadyRef.current) return;

    const title = getEditorTitle(editor);
    if (modalCreateAction) {
      setModalCreateHasTitle(Boolean(title));
    }

    if (!title) {
      if (titleSyncTimerRef.current !== null) {
        window.clearTimeout(titleSyncTimerRef.current);
        titleSyncTimerRef.current = null;
      }
      return;
    }

    if (title === syncedTitleRef.current) return;

    syncedTitleRef.current = title;
    setTask((current) =>
      current ? { ...current, name: title } : current,
    );

    if (titleSyncTimerRef.current !== null) {
      window.clearTimeout(titleSyncTimerRef.current);
    }

    titleSyncTimerRef.current = window.setTimeout(() => {
      titleSyncTimerRef.current = null;
      onTaskRenamed(currentTaskId, title);
    }, TITLE_SYNC_DEBOUNCE_MS);
  }, [modalCreateAction, onTaskRenamed]);

  const syncExternalTaskName = useCallback(
    (name: string) => {
      const editor = editorRef.current;
      if (!editor || !isReadyRef.current) return;

      const title = getEditorTitle(editor);
      if (title === name) {
        syncedTitleRef.current = name;
        return;
      }

      const activeLine =
        document.activeElement === editor ? getActiveLineElement(editor) : null;
      const titleLine = getLineElements(editor)[0];
      if (activeLine && titleLine && activeLine === titleLine) return;

      ensureBlockLines(editor);
      ensureTitleLine(editor);

      const lines = getLineElements(editor);
      if (!lines[0]) return;

      if (name) {
        lines[0].textContent = name;
      } else {
        lines[0].innerHTML = "<br>";
      }

      syncEditorLineEmptyState(editor);
      syncedTitleRef.current = name;
      setTask((current) => (current ? { ...current, name } : current));
      detailsRef.current = readEditorContent();
    },
    [readEditorContent],
  );

  const markSavePending = useCallback(() => {
    if (saveStatusRef.current === "pending") return;
    saveStatusRef.current = "pending";
    setSaveStatus("pending");
  }, []);

  const showClipboardSaveNotice = useCallback((message = "Clipboard") => {
    if (clipboardNoticeTimerRef.current !== null) {
      window.clearTimeout(clipboardNoticeTimerRef.current);
    }

    setClipboardNoticeMessage(message);
    setShowClipboardNotice(true);
    clipboardNoticeTimerRef.current = window.setTimeout(() => {
      clipboardNoticeTimerRef.current = null;
      setShowClipboardNotice(false);
      setClipboardNoticeMessage("Clipboard");
    }, CLIPBOARD_SAVE_NOTICE_MS);
  }, []);

  const updateHistoryAvailability = useCallback(() => {
    const index = historyIndexRef.current;
    const history = historyRef.current;
    const canUndoNow = index > 0;
    const canRedoNow = index < history.length - 1;

    setCanUndo(canUndoNow);
    setCanRedo(canRedoNow);
    setUndoActionLabel(
      canUndoNow ? (history[index]?.label ?? EDITOR_HISTORY_DEFAULT_LABEL) : null,
    );
    setRedoActionLabel(
      canRedoNow
        ? (history[index + 1]?.label ?? EDITOR_HISTORY_DEFAULT_LABEL)
        : null,
    );
  }, []);

  const refreshUndoControls = useCallback(() => {
    if (
      isDateMenuOpenRef.current &&
      dateScheduleUndoStackRef.current.length > 0
    ) {
      setCanUndo(true);
      setUndoActionLabel(TASK_SCHEDULE_UNDO_LABEL);
      setCanRedo(false);
      setRedoActionLabel(null);
      return;
    }

    updateHistoryAvailability();
  }, [updateHistoryAvailability]);

  const recordTaskScheduleUndoSnapshot = useCallback(() => {
    if (isApplyingScheduleUndoRef.current) return;
    if (!isDateMenuOpenRef.current) return;

    const snapshot = taskScheduleSnapshotSourceRef.current;
    if (!snapshot) return;

    const stack = dateScheduleUndoStackRef.current;
    const top = stack[stack.length - 1];
    if (top && taskScheduleSnapshotsEqual(top, snapshot)) return;

    stack.push({ ...snapshot });
    if (stack.length > MAX_TASK_SCHEDULE_UNDO_STACK) {
      stack.shift();
    }
    refreshUndoControls();
  }, [refreshUndoControls]);

  const applyTaskScheduleSnapshot = useCallback(
    async (snapshot: TaskScheduleSnapshot) => {
      const currentTaskId = taskIdRef.current;
      if (!currentTaskId) return;

      isApplyingScheduleUndoRef.current = true;
      try {
        const dateKey = snapshot.dueDate ? snapshot.dueDate.slice(0, 10) : null;

        const updated = await updateTaskDueDateAndTime(currentTaskId, dateKey, {
          dueTimeMinutes: snapshot.dueTimeMinutes,
          dueDurationMinutes: snapshot.dueDurationMinutes,
          dueTimeZone: normalizeDueTimeZone(snapshot.dueTimeZone),
        });

        const dueDate = updated.dueDate
          ? new Date(updated.dueDate).toISOString()
          : null;

        let nextRecurrenceRule = snapshot.recurrenceRule;
        const parsedRecurrence = parseRecurrenceRule(snapshot.recurrenceRule);
        if (onSaveTaskRecurrence) {
          await onSaveTaskRecurrence(currentTaskId, parsedRecurrence);
        } else {
          const recurrenceUpdated = await updateTaskRecurrence(
            currentTaskId,
            parsedRecurrence,
          );
          nextRecurrenceRule = recurrenceUpdated.recurrenceRule;
          onRecurrenceUpdated?.(currentTaskId, nextRecurrenceRule);
        }

        if (snapshot.reminderOptionId) {
          taskReminderByIdRef.current.set(
            currentTaskId,
            snapshot.reminderOptionId,
          );
        } else {
          taskReminderByIdRef.current.delete(currentTaskId);
        }
        setTaskReminderOptionId(snapshot.reminderOptionId);

        setTask((current) => {
          if (!current) return current;

          taskDetailsCache.set(currentTaskId, {
            id: currentTaskId,
            name: current.name,
            completed: current.completed,
            isNote: current.isNote,
            details: savedDetailsRef.current,
            dueDate,
            dueTimeMinutes: updated.dueTimeMinutes,
            dueDurationMinutes: updated.dueDurationMinutes,
            dueTimeZone: updated.dueTimeZone,
            recurrenceRule: nextRecurrenceRule,
          });

          return {
            ...current,
            dueDate,
            dueTimeMinutes: updated.dueTimeMinutes,
            dueDurationMinutes: updated.dueDurationMinutes,
            dueTimeZone: updated.dueTimeZone,
            recurrenceRule: nextRecurrenceRule,
          };
        });

        onDueDateUpdated(currentTaskId, dueDate, {
          dueTimeMinutes: updated.dueTimeMinutes,
          dueDurationMinutes: updated.dueDurationMinutes,
          dueTimeZone: updated.dueTimeZone,
        });
        setMetadataError(null);
      } catch {
        setMetadataError("Could not undo the date and time change.");
      } finally {
        isApplyingScheduleUndoRef.current = false;
        refreshUndoControls();
      }
    },
    [
      onDueDateUpdated,
      onRecurrenceUpdated,
      onSaveTaskRecurrence,
      refreshUndoControls,
    ],
  );

  const undoTaskScheduleChange = useCallback(async () => {
    const stack = dateScheduleUndoStackRef.current;
    if (stack.length === 0) return false;

    const snapshot = stack.pop()!;
    await applyTaskScheduleSnapshot(snapshot);
    refreshUndoControls();
    return true;
  }, [applyTaskScheduleSnapshot, refreshUndoControls]);

  useEffect(() => {
    dateScheduleUndoStackRef.current = [];
    refreshUndoControls();
  }, [isDateMenuOpen, task?.id, refreshUndoControls]);

  const resetHistory = useCallback(
    (html: string) => {
      if (historyTimerRef.current !== null) {
        window.clearTimeout(historyTimerRef.current);
        historyTimerRef.current = null;
      }

      historyRef.current = [{ html, label: EDITOR_HISTORY_OPEN_TASK_LABEL }];
      historyIndexRef.current = 0;
      pendingHistoryLabelRef.current = EDITOR_HISTORY_DEFAULT_LABEL;
      updateHistoryAvailability();
    },
    [updateHistoryAvailability],
  );

  const pushHistorySnapshot = useCallback(() => {
    if (isApplyingHistoryRef.current) return;

    const snapshot = readEditorContent();
    const current = historyRef.current[historyIndexRef.current]?.html;

    if (snapshot === current) return;

    const label = pendingHistoryLabelRef.current;
    pendingHistoryLabelRef.current = EDITOR_HISTORY_DEFAULT_LABEL;

    const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    nextHistory.push({ html: snapshot, label });

    const historyLimit = isLargeContentRef.current
      ? LARGE_CONTENT_HISTORY_LIMIT
      : HISTORY_LIMIT;

    if (nextHistory.length > historyLimit) {
      nextHistory.shift();
    }

    historyRef.current = nextHistory;
    historyIndexRef.current = nextHistory.length - 1;
    updateHistoryAvailability();
  }, [readEditorContent, updateHistoryAvailability]);

  const scheduleHistorySnapshot = useCallback(() => {
    if (isApplyingHistoryRef.current) return;

    if (historyTimerRef.current !== null) {
      window.clearTimeout(historyTimerRef.current);
    }

    const debounceMs = isLargeContentRef.current
      ? LARGE_CONTENT_HISTORY_DEBOUNCE_MS
      : HISTORY_DEBOUNCE_MS;

    historyTimerRef.current = window.setTimeout(() => {
      historyTimerRef.current = null;
      pushHistorySnapshot();
    }, debounceMs);
  }, [pushHistorySnapshot]);

  const flushHistorySnapshot = useCallback(() => {
    if (historyTimerRef.current !== null) {
      window.clearTimeout(historyTimerRef.current);
      historyTimerRef.current = null;
    }

    pushHistorySnapshot();
  }, [pushHistorySnapshot]);

  const recordHistorySnapshot = useCallback(
    (label?: string) => {
      if (label) {
        pendingHistoryLabelRef.current = label;
      }
      flushHistorySnapshot();
    },
    [flushHistorySnapshot],
  );

  const persistTaskContent = useCallback(
    async (
      taskId: string,
      content: { title: string; details: string },
      baseline?: { details: string; name: string },
    ) => {
      const savedDetailsBaseline =
        baseline?.details ?? savedDetailsRef.current;
      const savedNameBaseline = baseline?.name ?? taskNameRef.current;
      const resolvedDetails = resolveDetailsForPersistence(
        content.details,
        savedDetailsBaseline,
      );

      const titleTrimmed = content.title.trim();
      const savedNameTrimmed = savedNameBaseline.trim();
      const detailsChanged = resolvedDetails !== savedDetailsBaseline;
      const titleChanged = Boolean(
        titleTrimmed && titleTrimmed !== savedNameBaseline,
      );

      if (!detailsChanged && !titleChanged) {
        return false;
      }

      if (!titleTrimmed && !savedNameTrimmed) {
        return false;
      }

        saveStatusRef.current = "pending";
        setSaveStatus("pending");

      let savedSomething = false;

        if (detailsChanged) {
        const detailsBytes = new TextEncoder().encode(resolvedDetails).byteLength;
            if (detailsBytes > MAX_DETAILS_SAVE_BYTES) {
              saveStatusRef.current = "error";
              setSaveStatus("error");
          setSaveErrorMessage(
            "Content is too large to save (9 MB limit). Try removing images or shortening the note.",
          );
          return false;
        }

        await saveTaskDetails(taskId, resolvedDetails);

        if (taskIdRef.current === taskId) {
          savedDetailsRef.current = resolvedDetails;
          detailsUserModifiedRef.current = false;
        }
        clearPendingLocalSave(taskId);
        onDetailsSaved(taskId, resolvedDetails);
        onTaskHasDetailsKnown?.(
          taskId,
          taskDetailsHasContent(resolvedDetails),
        );
        savedSomething = true;
      }

      if (titleChanged && titleTrimmed) {
        const updatedTask = await renameTask(taskId, titleTrimmed);

        clearPendingLocalSave(taskId);
        onTaskRenamed(taskId, updatedTask.name);

        if (taskIdRef.current === taskId) {
          taskNameRef.current = updatedTask.name;
          syncedTitleRef.current = updatedTask.name;
          setTask((current) =>
            current ? { ...current, name: updatedTask.name } : current,
          );
        }

        savedSomething = true;
      }

      if (savedSomething && taskIdRef.current === taskId) {
        saveStatusRef.current = "saved";
        setSaveStatus("saved");
        setSaveErrorMessage(null);
          lastSaveCompletedAtRef.current = Date.now();
          setLastSavedAt(new Date());
        setRecurringContentDirty(false);
      }

      return savedSomething;
    },
    [
      clearPendingLocalSave,
      onDetailsSaved,
      onTaskHasDetailsKnown,
      onTaskRenamed,
      resolveDetailsForPersistence,
    ],
  );

  const saveDetails = useCallback(async () => {
    if (saveInFlightRef.current) {
      saveQueuedRef.current = true;
      return;
    }

    saveInFlightRef.current = true;

    try {
      while (true) {
        if (saveAbortRef.current) break;

        const currentTaskId = taskIdRef.current;
        if (!currentTaskId || !isReadyRef.current) break;

        const content = readCurrentSplitContent();
        const savedDetailsBaseline = savedDetailsRef.current;
        const savedNameBaseline = taskNameRef.current;
        const resolvedDetails = resolveDetailsForPersistence(
          content.details,
          savedDetailsBaseline,
        );
        const contentToPersist = {
          title: content.title,
          details: resolvedDetails,
        };

        const titleTrimmed = content.title.trim();
        const savedNameTrimmed = savedNameBaseline.trim();
        const detailsChanged = resolvedDetails !== savedDetailsBaseline;
        const titleChanged = Boolean(
          titleTrimmed && titleTrimmed !== savedNameBaseline,
        );

        if (!detailsChanged && !titleChanged) break;

        if (!titleTrimmed && !savedNameTrimmed) break;

        await persistTaskContent(currentTaskId, contentToPersist, {
          details: savedDetailsBaseline,
          name: savedNameBaseline,
        });

        if (
          saveAbortRef.current ||
          taskIdRef.current !== currentTaskId ||
          !isReadyRef.current
        ) {
          break;
        }

        const latest = readCurrentSplitContent();
        const latestResolvedDetails = resolveDetailsForPersistence(
          latest.details,
          savedDetailsRef.current,
        );
        const stillDirty =
          latestResolvedDetails !== savedDetailsRef.current ||
          (Boolean(latest.title) && latest.title !== taskNameRef.current);

        if (!stillDirty && !saveQueuedRef.current) break;
      }
    } catch {
      rememberPendingLocalSave();
      saveStatusRef.current = "error";
      setSaveStatus("error");
      setSaveErrorMessage("Something went wrong while saving.");

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }

      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        if (taskIdRef.current && isReadyRef.current && !saveAbortRef.current) {
          markSavePending();
          void saveDetails();
        }
      }, 3000);
    } finally {
      saveInFlightRef.current = false;

      if (
        saveQueuedRef.current &&
        !saveAbortRef.current &&
        taskIdRef.current &&
        isReadyRef.current
      ) {
        saveQueuedRef.current = false;
        void saveDetails();
      } else {
        saveQueuedRef.current = false;
      }
    }
  }, [
    persistTaskContent,
    readCurrentSplitContent,
    rememberPendingLocalSave,
    markSavePending,
    resolveDetailsForPersistence,
  ]);

  const runPendingAutoSave = useCallback(
    (force = false) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      if (!force) {
        const sinceLastSave = Date.now() - lastSaveCompletedAtRef.current;
        const minGapRemaining = MIN_SAVE_INTERVAL_MS - sinceLastSave;

        if (minGapRemaining > 0) {
          saveTimerRef.current = window.setTimeout(() => {
            saveTimerRef.current = null;
            void saveDetails();
          }, minGapRemaining);
          return;
        }
      }

      void saveDetails();
    },
    [saveDetails],
  );

  const scheduleAutoSave = useCallback(() => {
    rememberPendingLocalSave();
    if (deferRecurringModalContentAutoSaveRef.current) {
      syncRecurringContentDirtyFlag();
    }

    markSavePending();

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }

    const debounceMs = isLargeContentRef.current
      ? LARGE_CONTENT_AUTO_SAVE_DEBOUNCE_MS
      : AUTO_SAVE_DEBOUNCE_MS;

    saveTimerRef.current = window.setTimeout(() => {
      runPendingAutoSave();
    }, debounceMs);
  }, [
    markSavePending,
    rememberPendingLocalSave,
    runPendingAutoSave,
    syncRecurringContentDirtyFlag,
  ]);

  useEffect(() => {
    function onAppFontChange() {
      setFormatMenuFontFamily(getAppFontFamilyId());
      const editor = editorRef.current;
      if (!editor) return;

      stripDefaultAppFontFamiliesInEditor(editor);
      syncEditorContent();
      scheduleAutoSave();
    }

    window.addEventListener(APP_FONT_CHANGE_EVENT, onAppFontChange);
    return () =>
      window.removeEventListener(APP_FONT_CHANGE_EVENT, onAppFontChange);
  }, [scheduleAutoSave, syncEditorContent]);

  const flushAutoSave = useCallback(() => {
    runPendingAutoSave(true);
  }, [runPendingAutoSave]);

  const requestSave = useCallback(
    (mode: "debounced" | "flush" | "immediate" = "debounced") => {
      if (mode === "immediate") {
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }

        markSavePending();
        void saveDetails();
        return;
      }

      if (mode === "flush") {
        flushAutoSave();
        return;
      }

      scheduleAutoSave();
    },
    [flushAutoSave, markSavePending, saveDetails, scheduleAutoSave],
  );

  requestSaveRef.current = requestSave;

  const flushSave = useCallback(async () => {
    const currentTaskId = taskIdRef.current;
    if (!currentTaskId || !isReadyRef.current) return;

    revertEmptyTitleToSavedBaseline();
    const snapshot = captureTaskSnapshotForSwitch(currentTaskId);
    const savedDetailsBaseline = savedDetailsRef.current;
    const savedNameBaseline = taskNameRef.current;

    if (!snapshot.title.trim() && !savedNameBaseline.trim()) {
      return;
    }

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    await waitForSaveIdle();

    saveInFlightRef.current = true;
    try {
      await persistTaskContent(currentTaskId, snapshot, {
        details: savedDetailsBaseline,
        name: savedNameBaseline,
      });
    } catch {
      rememberPendingLocalSave();
      saveStatusRef.current = "error";
      setSaveStatus("error");
      setSaveErrorMessage("Something went wrong while saving.");
    } finally {
      saveInFlightRef.current = false;
    }

    await waitForSaveIdle();
  }, [
    captureTaskSnapshotForSwitch,
    persistTaskContent,
    rememberPendingLocalSave,
    revertEmptyTitleToSavedBaseline,
    waitForSaveIdle,
  ]);

  const commitNewTaskDraftCreate = useCallback(async (): Promise<boolean> => {
    const currentTaskId = taskIdRef.current;
    if (!currentTaskId || !isReadyRef.current) return false;

    if (titleSyncTimerRef.current !== null) {
      window.clearTimeout(titleSyncTimerRef.current);
      titleSyncTimerRef.current = null;
    }

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    await waitForSaveIdle();

    const snapshot = captureTaskSnapshotForSwitch(currentTaskId);
    const titleTrimmed = snapshot.title.trim();
    if (!titleTrimmed) return false;

    const savedDetailsBaseline = savedDetailsRef.current;
    const savedNameBaseline = taskNameRef.current;

    if (
      titleTrimmed === savedNameBaseline.trim() &&
      snapshot.details === savedDetailsBaseline
    ) {
      return true;
    }

    saveInFlightRef.current = true;
    try {
      const savedSomething = await persistTaskContent(currentTaskId, snapshot, {
        details: savedDetailsBaseline,
        name: savedNameBaseline,
      });
      return Boolean(savedSomething) || titleTrimmed === taskNameRef.current.trim();
    } catch {
      rememberPendingLocalSave();
      saveStatusRef.current = "error";
      setSaveStatus("error");
      setSaveErrorMessage("Something went wrong while saving.");
      return false;
    } finally {
      saveInFlightRef.current = false;
    }
  }, [
    captureTaskSnapshotForSwitch,
    persistTaskContent,
    rememberPendingLocalSave,
    waitForSaveIdle,
  ]);

  const hasCreateTitle = useCallback(() => {
    const editor = editorRef.current;
    return Boolean(editor && getEditorTitle(editor));
  }, []);

  useEffect(() => {
    if (!modalCreateAction) {
      setModalCreateHasTitle(false);
      return;
    }

    if (isReadyRef.current && editorRef.current) {
      setModalCreateHasTitle(hasCreateTitle());
    } else {
      setModalCreateHasTitle(false);
    }
  }, [hasCreateTitle, modalCreateAction, taskId]);

  useEffect(() => {
    if (!registerSaveController) return;

    registerSaveController({
      flushSave,
      ...(modalCreateAction
        ? { hasCreateTitle, commitNewTaskDraftCreate }
        : {}),
    });

    return () => {
      registerSaveController(null);
    };
  }, [
    commitNewTaskDraftCreate,
    flushSave,
    hasCreateTitle,
    modalCreateAction,
    registerSaveController,
  ]);

  const updateLineControls = useCallback(() => {
    const editor = editorRef.current;
    const wrapper = editorWrapperRef.current;
    if (!editor || !wrapper) {
      setLineControls([]);
      return;
    }

    if (dragStateRef.current) return;
    if (isEditorPointerDownRef.current) {
      setLineControls([]);
      return;
    }

    const hasExtendedSelection = editorHasLiveExtendedTextSelection(editor);
    let selectionLine: HTMLElement | null = null;
    let multiLineSelection: HTMLElement[] = [];
    if (hasExtendedSelection) {
      const selection = window.getSelection();
      if (selection?.rangeCount && selection.anchorNode) {
        const range = selection.getRangeAt(0);
        selectionLine =
          getDetailLineFromNode(range.startContainer, editor) ??
          getDetailLineFromNode(selection.focusNode, editor);
        multiLineSelection = getSelectedBlockLinesInRange(editor, range).filter(
          (selectedLine) =>
            !isTitleLine(editor, selectedLine) &&
            !selectedLine.querySelector(".detail-image-wrapper") &&
            !isCodeLine(selectedLine) &&
            !isDetailLineEmpty(selectedLine),
        );
      }
    }
    const isMultiLineSelection = multiLineSelection.length >= 2;

    let line: HTMLElement | null = null;
    const hoveredLine =
      isMouseOverEditorRef.current &&
      hoveredLineRef.current &&
      editor.contains(hoveredLineRef.current)
        ? hoveredLineRef.current
        : null;

    const editorHasFocus =
      document.activeElement === editor ||
      (document.activeElement instanceof Node &&
        editor.contains(document.activeElement));
    const activeLine = editorHasFocus ? getActiveLineElement(editor) : null;
    const focusedEmptyBodyLine =
      activeLine && isEmptyEditableBodyLine(editor, activeLine)
        ? activeLine
        : null;

    if (slashCommandMenu && activeLineControlsRef.current) {
      line = activeLineControlsRef.current;
    } else if (addBlockMenu && activeLineControlsRef.current) {
      line = activeLineControlsRef.current;
    } else if (lineControlsFollowCaretRef.current && activeLine) {
      // The caret moved (keyboard): the + icon follows the caret line and is
      // hidden when the caret is on a line with content.
      if (focusedEmptyBodyLine) {
        line = focusedEmptyBodyLine;
      } else {
        activeLineControlsRef.current = null;
        setLineControls([]);
        return;
      }
    } else if (
      isMultiLineSelection
    ) {
      line = multiLineSelection[0];
    } else if (
      hasExtendedSelection &&
      selectionLine &&
      !isTitleLine(editor, selectionLine) &&
      !selectionLine.querySelector(".detail-image-wrapper") &&
      !isCodeLine(selectionLine)
    ) {
      line = selectionLine;
    } else if (
      isMouseOverEditorRef.current &&
      hoveredLine &&
      !isTitleLine(editor, hoveredLine) &&
      !hoveredLine.querySelector(".detail-image-wrapper") &&
      !isCodeLine(hoveredLine)
    ) {
      line = hoveredLine;
    } else if (focusedEmptyBodyLine) {
      line = focusedEmptyBodyLine;
    } else {
      activeLineControlsRef.current = null;
      setLineControls([]);
      return;
    }

    if (!line || !editor.contains(line)) {
      activeLineControlsRef.current = null;
      setLineControls([]);
      return;
    }

    if (getLineIndex(editor, line) === 0) {
      activeLineControlsRef.current = null;
      setLineControls([]);
      return;
    }

    const lineId = line.dataset.lineId;
    if (!lineId) {
      activeLineControlsRef.current = null;
      setLineControls([]);
      return;
    }

    const position = isMultiLineSelection
      ? getLineControlsPositionForLineBlock(multiLineSelection, wrapper)
      : getLineControlsPositionForLine(line, wrapper);
    if (!position) {
      activeLineControlsRef.current = null;
      setLineControls([]);
      return;
    }

    activeLineControlsRef.current = line;
    const isEmpty = isDetailLineEmpty(line);
    const keepAddBlockMenuOpen =
      Boolean(addBlockMenu) && activeLineControlsRef.current === line;
    const keepSlashCommandMenuOpen =
      Boolean(slashCommandMenu) && activeLineControlsRef.current === line;
    const showControls =
      keepAddBlockMenuOpen ||
      keepSlashCommandMenuOpen ||
      focusedEmptyBodyLine === line ||
      (isMouseOverEditorRef.current && hoveredLine === line) ||
      (hasExtendedSelection &&
        (isMultiLineSelection || line === selectionLine));

    setLineControls([
      {
        lineId,
        top: position.top,
        left: position.left,
        showPlus: isEmpty && showControls,
        showDrag: !isEmpty && showControls,
        dragLineCount: isMultiLineSelection ? multiLineSelection.length : 1,
      },
    ]);

    if (isEmpty && (showControls || line.dataset.showBodyPlaceholder === "true")) {
      applyLineBodyPlaceholderOffset(line);
    }
  }, [addBlockMenu, slashCommandMenu]);

  const applyFocusTaskTitleIfReady = useCallback(
    (requestId: number) => {
      if (!requestId) return false;
      if (isListAddTaskInputFocused()) return false;
      if (suppressDetailsTitleFocusRef?.current) return false;
      if (requestId === handledFocusTaskTitleRequestRef.current) return true;
      if (!isReadyRef.current || !editorRef.current || !taskId) return false;
      if (hydratedTaskIdRef.current !== taskId) return false;

      handledFocusTaskTitleRequestRef.current = requestId;
      pendingFocusTaskTitleRequestRef.current = 0;

      requestAnimationFrame(() => {
        const editor = editorRef.current;
        if (!editor) return;

        focusTaskTitle(editor);
        updateLineControls();
      });
      return true;
    },
    [suppressDetailsTitleFocusRef, taskId, updateLineControls],
  );

  const scheduleLineControlsUpdate = useCallback(() => {
    if (lineControlsTimerRef.current !== null) {
      window.clearTimeout(lineControlsTimerRef.current);
    }

    lineControlsTimerRef.current = window.setTimeout(() => {
      lineControlsTimerRef.current = null;
      updateLineControls();
    }, LINE_CONTROLS_DEBOUNCE_MS);
  }, [updateLineControls]);

  const syncEditorHeight = useCallback(
    (options?: { scrollActiveLineIntoView?: boolean }) => {
      const editor = editorRef.current;
      const panel = panelRef.current;
      if (!editor || !task) return;

      const scrollTopBefore = editor.scrollTop;

      editor.style.height = "auto";
      const contentHeight = editor.scrollHeight;
      const maxHeight = getEditorMaxHeightPx(editor, panel, isModalLayout);
      const minEditorHeight = getEditorMinHeightPx(
        contentHeight,
        maxHeight,
        isModalLayout,
      );
      let nextHeight = Math.max(
        minEditorHeight,
        Math.min(contentHeight, maxHeight),
      );

      if (isModalLayout) {
        const wrapper = editorWrapperRef.current;
        const wrapperHeight = wrapper?.clientHeight ?? 0;
        const dialog = panel?.closest<HTMLElement>(".calendar-task-modal");
        const isRecurringPopupLayout =
          isRecurringCalendarModal ||
          (dialog?.classList.contains("calendar-task-modal--recurring-popup") ??
            false);

        if (wrapperHeight > 0) {
          nextHeight = Math.min(
            Math.max(wrapperHeight, TASK_DETAILS_EDITOR_MODAL_MIN_HEIGHT_PX),
            maxHeight,
          );
        } else {
          const isRecurringPopup = isRecurringPopupLayout;
          const modalHeight =
            dialog?.getBoundingClientRect().height ??
            (isRecurringPopup
              ? CALENDAR_RECURRING_TASK_POPUP_HEIGHT_PX
              : getCalendarTaskModalHeightPx(
                  typeof window !== "undefined" ? window.innerHeight : 900,
                ));
          const modalChromeHeight = getModalEditorChromeHeightPx(editor, panel);
          const modalFillEditorHeight = Math.max(
            TASK_DETAILS_EDITOR_MODAL_MIN_HEIGHT_PX,
            modalHeight - modalChromeHeight,
          );
          nextHeight = Math.min(modalFillEditorHeight, maxHeight);
        }
      }

      const usesCalendarModalEditorFill =
        isModalLayout &&
        editor.classList.contains("task-details-editor--calendar-modal");

      if (usesCalendarModalEditorFill) {
        editor.style.height = "";
        editor.style.minHeight = "0";
        const visibleHeight = editor.clientHeight || nextHeight;
        const isScrollable = contentHeight > visibleHeight + 1;
        editor.style.overflowY = "auto";

        if (isScrollable) {
          const maxScrollTop = Math.max(0, contentHeight - visibleHeight);
          editor.scrollTop = Math.min(scrollTopBefore, maxScrollTop);

          if (
            options?.scrollActiveLineIntoView &&
            document.activeElement === editor
          ) {
            scrollActiveLineIntoEditorView(editor);
          }
        } else {
          editor.scrollTop = 0;
        }
      } else {
        editor.style.height = `${nextHeight}px`;
        const isScrollable = contentHeight > nextHeight + 1;
        editor.style.overflowY = isScrollable ? "auto" : "hidden";

        if (isScrollable) {
          const maxScrollTop = Math.max(0, contentHeight - nextHeight);
          editor.scrollTop = Math.min(scrollTopBefore, maxScrollTop);

          if (
            options?.scrollActiveLineIntoView &&
            document.activeElement === editor
          ) {
            scrollActiveLineIntoEditorView(editor);
          }
        } else {
          editor.scrollTop = 0;
        }
      }

      const enterAnchor = enterScrollAnchorRef.current;
      if (enterAnchor) {
        enterScrollAnchorRef.current = null;
        applyTaskDetailsEditorEnterNearBottomScroll(editor, enterAnchor);
      }
    },
    [isModalLayout, isRecurringCalendarModal, task],
  );

  const syncEditorSelectionHighlights = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) {
      setEditorSelectionHighlightRects([]);
      return;
    }

    if (fontSizeSliderDragActiveRef.current) {
      return;
    }

    let rangeOverride: Range | null = null;
    if (
      isEditorPointerDownRef.current &&
      editorPreferNativeDragSelectionRef.current &&
      pointerDragSelectionRangeRef.current &&
      editor.contains(
        pointerDragSelectionRangeRef.current.commonAncestorContainer,
      ) &&
      !resolveEditorSelectionHighlightRange(editor)
    ) {
      rangeOverride = pointerDragSelectionRangeRef.current;
    }

    setEditorSelectionHighlightRects(
      getEditorSelectionHighlightRects(editor, rangeOverride),
    );
  }, []);

  useLayoutEffect(() => {
    syncEditorSelectionHighlights();
  }, [openFormatDropdown, syncEditorSelectionHighlights, textColorPreviewHoverActive]);

  useEffect(() => {
    function handleSelectionHighlightSettingsChange() {
      syncEditorSelectionHighlights();
    }

    window.addEventListener(
      TASK_DETAIL_SELECTION_SETTINGS_CHANGE_EVENT,
      handleSelectionHighlightSettingsChange,
    );
    window.addEventListener(
      "todolist:panel-text-colors-change",
      handleSelectionHighlightSettingsChange,
    );
    return () => {
      window.removeEventListener(
        TASK_DETAIL_SELECTION_SETTINGS_CHANGE_EVENT,
        handleSelectionHighlightSettingsChange,
      );
      window.removeEventListener(
        "todolist:panel-text-colors-change",
        handleSelectionHighlightSettingsChange,
      );
    };
  }, [syncEditorSelectionHighlights]);

  const syncCalendarModalEditorScrollTopFade = useCallback(() => {
    if (!isModalLayout) return;

    const editor = editorRef.current;
    if (!editor) {
      setShowCalendarModalEditorScrollTopFade(false);
      return;
    }

    const scrollContainer = getTaskDetailsEditorScrollContainer(editor);
    const hasOverflow =
      scrollContainer.scrollHeight > scrollContainer.clientHeight + 1;
    const scrolledDown = scrollContainer.scrollTop > 2;
    setShowCalendarModalEditorScrollTopFade(hasOverflow && scrolledDown);
  }, [isModalLayout]);

  const handleEditorScroll = useCallback(() => {
    updateLineControls();
    syncEditorSelectionHighlights();
    syncCalendarModalEditorScrollTopFade();
  }, [
    syncCalendarModalEditorScrollTopFade,
    syncEditorSelectionHighlights,
    updateLineControls,
  ]);

  const revealInsertedExtractText = useCallback(
    (targetEditor: HTMLElement) => {
      const run = () => {
        scrollActiveLineIntoEditorView(targetEditor);
        syncCalendarModalEditorScrollTopFade();
      };
      run();
      requestAnimationFrame(run);
    },
    [syncCalendarModalEditorScrollTopFade],
  );

  const scheduleEditorHeightSync = useCallback(
    (options?: { scrollActiveLineIntoView?: boolean }) => {
      if (options?.scrollActiveLineIntoView) {
        pendingEditorHeightSyncOptionsRef.current = {
          scrollActiveLineIntoView: true,
        };
      }

      if (editorHeightFrameRef.current !== null) {
        window.cancelAnimationFrame(editorHeightFrameRef.current);
      }

      editorHeightFrameRef.current = window.requestAnimationFrame(() => {
        editorHeightFrameRef.current = null;
        const pendingOptions = pendingEditorHeightSyncOptionsRef.current;
        pendingEditorHeightSyncOptionsRef.current = null;
        syncEditorHeight(pendingOptions ?? undefined);
      });
    },
    [syncEditorHeight],
  );

  const applyFocusNoteAtEndIfReady = useCallback(
    (requestId: number) => {
      if (!requestId) return false;
      if (isListAddTaskInputFocused()) return false;
      if (requestId === handledFocusNoteAtEndRequestRef.current) return true;
      if (!isReadyRef.current || !editorRef.current || !taskId) return false;
      if (hydratedTaskIdRef.current !== taskId) return false;

      handledFocusNoteAtEndRequestRef.current = requestId;
      pendingFocusNoteAtEndRequestRef.current = 0;

      requestAnimationFrame(() => {
        const editor = editorRef.current;
        if (!editor) return;

        focusNoteAtEnd(editor);
        updateLineControls();
        if (isModalLayout) {
          scheduleEditorHeightSync({ scrollActiveLineIntoView: true });
        }
      });
      return true;
    },
    [isModalLayout, scheduleEditorHeightSync, taskId, updateLineControls],
  );

  function beginEditorPointerInteraction(clientX?: number, clientY?: number) {
    isEditorPointerDownRef.current = true;
    editorPointerDragAnchorRef.current = null;
    editorPointerDownClientRef.current =
      clientX != null && clientY != null
        ? { clientX, clientY }
        : null;
    pointerDragSelectionRangeRef.current = null;
    editorPreferNativeDragSelectionRef.current = false;
    if (typeof document !== "undefined") {
      document.documentElement.dataset.detailEditorTextDrag = "true";
    }
    formatMenuAnchorPositionLockedRef.current = false;
    setLineControlsPointerEventsEnabled(false);
    setLineControls([]);

    if (inputNormalizeTimerRef.current !== null) {
      window.clearTimeout(inputNormalizeTimerRef.current);
      inputNormalizeTimerRef.current = null;
    }

    if (inputNormalizeFrameRef.current !== null) {
      window.cancelAnimationFrame(inputNormalizeFrameRef.current);
      inputNormalizeFrameRef.current = null;
    }
  }

  function finishEditorPointerInteraction() {
    if (!isEditorPointerDownRef.current) return;

    isEditorPointerDownRef.current = false;
    editorPointerDragAnchorRef.current = null;
    editorPointerDownClientRef.current = null;
    pointerDragSelectionRangeRef.current = null;
    editorPreferNativeDragSelectionRef.current = false;
    if (typeof document !== "undefined") {
      delete document.documentElement.dataset.detailEditorTextDrag;
    }
    setLineControlsPointerEventsEnabled(true);

    window.setTimeout(() => {
      const editor = editorRef.current;
      if (editor && !editorHasLiveExtendedTextSelection(editor)) {
        syncEditorLineEmptyState(editor);
      }
      updateLineControls();
    }, 0);
  }

  const runEditorNormalization = useCallback(
    (mode: "light" | "full") => {
      const editor = editorRef.current;
      if (!editor) return;
      if (shouldDeferEditorStructureSync(editor)) return;

      ensureBlockLines(editor);
      ensureTitleLine(editor);

      if (mode === "full") {
        logEditorEnterDebug("runEditorNormalization: before", editor);
        splitBlockLinesOnBreaks(editor);
        logEditorEnterDebug(
          "runEditorNormalization: after splitBlockLinesOnBreaks",
          editor,
        );
        normalizeLinks(editor);
        reconcileAllStrikethroughTextColorsInEditor(editor);
        syncEditorLineEmptyState(editor);
        logEditorEnterDebug("runEditorNormalization: after sync", editor);
      }

      syncEditorContent();
      syncTitleToTaskList();
      scheduleHistorySnapshot();
      scheduleAutoSave();
      scheduleLineControlsUpdate();
      scheduleEditorHeightSync();
    },
    [
      scheduleAutoSave,
      scheduleEditorHeightSync,
      scheduleHistorySnapshot,
      scheduleLineControlsUpdate,
      syncEditorContent,
      syncTitleToTaskList,
    ],
  );

  const normalizeEditorAfterInput = useCallback(() => {
    runEditorNormalization(isLargeContentRef.current ? "light" : "full");
  }, [runEditorNormalization]);

  const scheduleInputNormalization = useCallback(() => {
    if (inputNormalizeFrameRef.current !== null) {
      window.cancelAnimationFrame(inputNormalizeFrameRef.current);
      inputNormalizeFrameRef.current = null;
    }

    if (inputNormalizeTimerRef.current !== null) {
      window.clearTimeout(inputNormalizeTimerRef.current);
      inputNormalizeTimerRef.current = null;
    }

    const debounceMs = isLargeContentRef.current
      ? INPUT_NORMALIZE_DEBOUNCE_MS
      : SMALL_CONTENT_INPUT_DEBOUNCE_MS;

    inputNormalizeTimerRef.current = window.setTimeout(() => {
      inputNormalizeTimerRef.current = null;
      inputNormalizeFrameRef.current = window.requestAnimationFrame(() => {
        inputNormalizeFrameRef.current = null;
        normalizeEditorAfterInput();
      });
    }, debounceMs);
  }, [normalizeEditorAfterInput]);

  const clearTextColorLivePreviewRef = useRef<
    ((options?: { keepContent?: boolean }) => void) | null
  >(null);

  const closeFormatDropdowns = useCallback(() => {
    if (
      openFormatDropdownRef.current === "textColor" ||
      openFormatDropdownRef.current === "highlight" ||
      openFormatDropdownRef.current === "fontFamily" ||
      openFormatDropdownRef.current === "typography"
    ) {
      clearTextColorLivePreviewRef.current?.();
    }
    setOpenFormatDropdown(null);
    setOpenHeaderFormatDropdown(null);
  }, []);

  const syncHeaderTypographyFormattingVisibility = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) {
      setShowHeaderTypographyFormatting(true);
      return;
    }

    const hidden = editorHeaderTypographyFormattingHidden(editor);
    setShowHeaderTypographyFormatting(!hidden);
    if (hidden) {
      setOpenHeaderFormatDropdown(null);
      setOpenModalFormatDropdown(null);
    }
  }, []);

  const syncHeaderClearFormattingState = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) {
      setShowHeaderClearFormatting(false);
      return;
    }

    const hasExtendedSelection =
      editorHasLiveExtendedTextSelection(editor) ||
      Boolean(
        savedFormatSelectionRef.current &&
          !savedFormatSelectionRef.current.collapsed &&
          savedFormatSelectionRef.current.toString().trim(),
      );

    if (!hasExtendedSelection) {
      setShowHeaderClearFormatting(false);
      return;
    }

    setShowHeaderClearFormatting(
      selectionHasNonDefaultFormatting(
        editor,
        savedFormatSelectionRef.current,
      ),
    );
  }, []);

  const closeFormatMenu = useCallback((options?: {
    clearSavedSelection?: boolean;
    preserveToolbarDropdowns?: boolean;
  }) => {
    setFormatMenu(null);
    formatMenuVisibleRef.current = false;
    formatMenuPointerInsideRef.current = false;
    formatMenuAnchorPositionLockedRef.current = false;
    if (options?.preserveToolbarDropdowns) {
      setOpenFormatDropdown(null);
    } else {
      closeFormatDropdowns();
    }
    setShowLinkMenu(false);
    showLinkMenuRef.current = false;
    setLinkHasExisting(false);
    savedLinkSelectionRef.current = null;
    if (options?.clearSavedSelection !== false) {
    savedFormatSelectionRef.current = null;
      savedFormatLineIdsRef.current = [];
      setShowHeaderClearFormatting(false);
    } else {
      syncHeaderClearFormattingState();
    }
  }, [closeFormatDropdowns, syncHeaderClearFormattingState]);

  const dismissFormatMenu = useCallback(() => {
    if (formatMenuTimerRef.current !== null) {
      window.clearTimeout(formatMenuTimerRef.current);
      formatMenuTimerRef.current = null;
    }

    closeFormatMenu();

    const editor = editorRef.current;
    const selection = window.getSelection();
    if (
      editor &&
      selection?.rangeCount &&
      selection.anchorNode &&
      editor.contains(selection.anchorNode) &&
      !selection.isCollapsed
    ) {
      const range = selection.getRangeAt(0);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }, [closeFormatMenu]);

  taskLoadHandlersRef.current = {
    hydrateFromTaskRecord,
    onTaskHasDetailsKnown,
    captureTaskSnapshotForSwitch,
    persistTaskContent,
    waitForSaveIdle,
    closeFormatMenu,
  };

  const rememberFormatSelection = useCallback(
    (editor: HTMLElement, range: Range) => {
      savedFormatSelectionRef.current = range.cloneRange();
      savedFormatLineIdsRef.current = getSelectedBlockLinesInRange(editor, range)
        .map((line) => line.dataset.lineId)
        .filter((lineId): lineId is string => Boolean(lineId));
    },
    [],
  );

  const captureFormatSelectionFromEditor = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const selection = window.getSelection();
    if (
      selection?.rangeCount &&
      selection.anchorNode &&
      editor.contains(selection.anchorNode)
    ) {
      rememberFormatSelection(editor, selection.getRangeAt(0));
    }
  }, [rememberFormatSelection]);

  /**
   * Restores the editor to the snapshot taken when the preview started (markers
   * included). Restoring the whole HTML avoids re-inserting cloned multi-line
   * fragments, which nested `.detail-line` elements and produced extra lines.
   */
  const restoreTextColorPreviewBaseline = useCallback((editor: HTMLElement) => {
    const baselineHtml = textColorPreviewBaselineRef.current;
    if (baselineHtml === null) return null;

    const scrollTop = editor.scrollTop;
    editor.innerHTML = baselineHtml;
    editor.scrollTop = scrollTop;
    return getTextColorPreviewContentRange(editor);
  }, []);

  const clearTextColorLivePreview = useCallback(
    (options?: { keepContent?: boolean }) => {
      setTextColorPreviewHoverActive(false);

      const editor = editorRef.current;
      if (!editor || !textColorPreviewMarkersPlacedRef.current) {
        textColorPreviewBaselineRef.current = null;
        textColorPreviewMarkersPlacedRef.current = false;
        return;
      }

      let contentRange = getTextColorPreviewContentRange(editor);
      if (!contentRange) {
        removeTextColorPreviewMarkers(editor);
        textColorPreviewBaselineRef.current = null;
        textColorPreviewMarkersPlacedRef.current = false;
        return;
      }

      if (!options?.keepContent && textColorPreviewBaselineRef.current !== null) {
        contentRange = restoreTextColorPreviewBaseline(editor) ?? contentRange;
      }

      const selectionRange = contentRange.cloneRange();
      removeTextColorPreviewMarkers(editor);
      textColorPreviewBaselineRef.current = null;
      textColorPreviewMarkersPlacedRef.current = false;

      try {
        rememberFormatSelection(editor, selectionRange);
        restoreEditorSelectionRange(selectionRange);
      } catch {
        captureFormatSelectionFromEditor();
      }

      getSelectedBlockLinesInRange(editor, selectionRange).forEach(
        syncListLineMarkerMetrics,
      );

      if (
        !options?.keepContent &&
        openFormatDropdownRef.current === "highlight"
      ) {
        setFormatMenuInlineFormats(getDetailSelectionInlineFormatState(editor));
      }
    },
    [
      captureFormatSelectionFromEditor,
      rememberFormatSelection,
      restoreTextColorPreviewBaseline,
    ],
  );

  const ensureTextColorPreviewSetup = useCallback(() => {
    const editor = editorRef.current;
    const rawSavedRange = savedFormatSelectionRef.current?.cloneRange();
    if (!editor || !rawSavedRange || rawSavedRange.collapsed) return null;

    if (textColorPreviewMarkersPlacedRef.current) {
      return getTextColorPreviewContentRange(editor);
    }

    const savedRange = normalizeFormatRangeBoundaries(editor, rawSavedRange);
    if (savedRange.collapsed) return null;

    const startMarker = createTextColorPreviewMarker("start");
    const endMarker = createTextColorPreviewMarker("end");
    const endInsertRange = savedRange.cloneRange();
    endInsertRange.collapse(false);
    endInsertRange.insertNode(endMarker);
    const startInsertRange = savedRange.cloneRange();
    startInsertRange.collapse(true);
    startInsertRange.insertNode(startMarker);
    normalizeTextColorPreviewEditorStructure(editor);

    textColorPreviewMarkersPlacedRef.current = true;
    const contentRange = getTextColorPreviewContentRange(editor);
    if (!contentRange) return null;

    textColorPreviewBaselineRef.current = editor.innerHTML;
    rememberFormatSelection(editor, contentRange);
    return contentRange;
  }, [rememberFormatSelection]);

  const previewTextColorOnSelection = useCallback(
    (color: string) => {
      const editor = editorRef.current;
      if (!editor) return;

      setTextColorPreviewHoverActive(true);

      const contentRange = ensureTextColorPreviewSetup();
      if (!contentRange || textColorPreviewBaselineRef.current === null) return;

      const previewRange = restoreTextColorPreviewBaseline(editor);
      if (!previewRange || previewRange.collapsed) return;

      const resolvedColor = resolveTextColorOption(color);
      if (
        !applyDetailTextColor(editor, resolvedColor, previewRange.cloneRange())
      ) {
        return;
      }
      normalizeTextColorPreviewEditorStructure(editor);

      const styledRange = getTextColorPreviewContentRange(editor);
      if (styledRange) {
        rememberFormatSelection(editor, styledRange);
      }

      setFormatMenuInlineFormats((current) => ({
        ...current,
        textColor: resolvedColor,
      }));
    },
    [
      ensureTextColorPreviewSetup,
      rememberFormatSelection,
      restoreTextColorPreviewBaseline,
    ],
  );

  const previewHighlightColorOnSelection = useCallback(
    (color: string) => {
      const editor = editorRef.current;
      if (!editor) return;

      const contentRange = ensureTextColorPreviewSetup();
      if (!contentRange || textColorPreviewBaselineRef.current === null) return;

      const previewRange = restoreTextColorPreviewBaseline(editor);
      if (!previewRange || previewRange.collapsed) return;

      editor.focus({ preventScroll: true });
      restoreEditorSelectionRange(previewRange);

      if (normalizeColorValue(color) === "#ffffff") {
        removeHighlightFromSelection(editor);
      } else {
        applyHighlight(editor, resolveHighlightColorOption(color));
      }
      normalizeTextColorPreviewEditorStructure(editor);

      const styledRange = getTextColorPreviewContentRange(editor);
      if (styledRange) {
        rememberFormatSelection(editor, styledRange);
      }

      const resolvedColor = resolveHighlightColorOption(color);
      setFormatMenuInlineFormats((current) => ({
        ...current,
        highlight: normalizeColorValue(color) !== "#ffffff",
        highlightColor: resolvedColor,
      }));
    },
    [
      ensureTextColorPreviewSetup,
      rememberFormatSelection,
      restoreTextColorPreviewBaseline,
    ],
  );

  const previewFontFamilyOnSelection = useCallback(
    (familyId: DetailFontFamilyId) => {
      const editor = editorRef.current;
      if (!editor) return;

      const contentRange = ensureTextColorPreviewSetup();
      if (!contentRange || textColorPreviewBaselineRef.current === null) return;

      const previewRange = restoreTextColorPreviewBaseline(editor);
      if (!previewRange || previewRange.collapsed) return;

      if (
        applyDetailFontFamily(
          editor,
          familyId,
          previewRange.cloneRange(),
        )
      ) {
        const styledRange = getTextColorPreviewContentRange(editor);
        if (styledRange) {
          rememberFormatSelection(editor, styledRange);
        }
      }
    },
    [
      ensureTextColorPreviewSetup,
      rememberFormatSelection,
      restoreTextColorPreviewBaseline,
    ],
  );

  const runFontSizeSelectionPreview = useCallback(
    (size: DetailFontSizeOption, live: boolean) => {
      const editor = editorRef.current;
      if (!editor) return;

      if (
        live &&
        fontSizeSliderDragActiveRef.current &&
        fontSizeLivePreviewLastAppliedRef.current === size
      ) {
        return;
      }

      setTextColorPreviewHoverActive(true);

      const contentRange = ensureTextColorPreviewSetup();
      if (!contentRange || textColorPreviewBaselineRef.current === null) {
        return;
      }

      let didApply = false;

      if (live) {
        didApply = applyDetailFontSizeLivePreview(editor, size, contentRange);
      } else {
        const previewRange = restoreTextColorPreviewBaseline(editor);
        if (!previewRange || previewRange.collapsed) return;

        didApply = applyDetailFontSize(editor, size, previewRange.cloneRange(), {
          animate: false,
        });
      }

      if (didApply) {
        if (live) {
          fontSizeLivePreviewLastAppliedRef.current = size;
        }

        if (!fontSizeSliderDragActiveRef.current) {
          normalizeTextColorPreviewEditorStructure(editor);
          const styledRange = getTextColorPreviewContentRange(editor);
          if (styledRange) {
            rememberFormatSelection(editor, styledRange);
          }
        }
      }
    },
    [
      ensureTextColorPreviewSetup,
      rememberFormatSelection,
      restoreTextColorPreviewBaseline,
    ],
  );

  const flushFontSizeLivePreview = useCallback(() => {
    if (fontSizeLivePreviewRafRef.current !== null) {
      window.cancelAnimationFrame(fontSizeLivePreviewRafRef.current);
      fontSizeLivePreviewRafRef.current = null;
    }

    const pending = fontSizeLivePreviewPendingRef.current;
    if (pending === null) return;

    fontSizeLivePreviewPendingRef.current = null;
    runFontSizeSelectionPreview(pending, true);
  }, [runFontSizeSelectionPreview]);

  const previewFontSizeOnSelection = useCallback(
    (size: DetailFontSizeOption, options?: { live?: boolean }) => {
      if (options?.live) {
        fontSizeLivePreviewPendingRef.current = size;
        if (fontSizeLivePreviewRafRef.current !== null) return;

        fontSizeLivePreviewRafRef.current = window.requestAnimationFrame(() => {
          fontSizeLivePreviewRafRef.current = null;
          const pending = fontSizeLivePreviewPendingRef.current;
          if (pending === null) return;

          fontSizeLivePreviewPendingRef.current = null;
          runFontSizeSelectionPreview(pending, true);
        });
        return;
      }

      flushFontSizeLivePreview();
      runFontSizeSelectionPreview(size, false);
    },
    [flushFontSizeLivePreview, runFontSizeSelectionPreview],
  );

  useEffect(
    () => () => {
      if (fontSizeLivePreviewRafRef.current !== null) {
        window.cancelAnimationFrame(fontSizeLivePreviewRafRef.current);
      }
    },
    [],
  );

  const setFormatDropdownOpen = useCallback(
    (dropdown: FormatToolbarDropdown, open: boolean) => {
      if (open) {
        setOpenHeaderFormatDropdown(null);
        captureFormatSelectionFromEditor();
        setOpenFormatDropdown(dropdown);

        const editor = editorRef.current;
        if (
          editor &&
          (dropdown === "textColor" || dropdown === "highlight")
        ) {
          setFormatMenuInlineFormats(getDetailSelectionInlineFormatState(editor));
        }

        if (
          dropdown === "fontFamily" ||
          dropdown === "typography" ||
          dropdown === "textColor" ||
          dropdown === "highlight"
        ) {
          ensureTextColorPreviewSetup();
        }

        return;
      }

      if (
        dropdown === "textColor" ||
        dropdown === "fontFamily" ||
        dropdown === "typography" ||
        dropdown === "highlight"
      ) {
        clearTextColorLivePreview();
      }

      setOpenFormatDropdown((current) => (current === dropdown ? null : current));
    },
    [
      captureFormatSelectionFromEditor,
      clearTextColorLivePreview,
      ensureTextColorPreviewSetup,
    ],
  );

  clearTextColorLivePreviewRef.current = clearTextColorLivePreview;

  const syncFormatMenuSelectionState = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const selection = window.getSelection();
    if (!selection?.rangeCount || !editor.contains(selection.anchorNode)) return;

    setFormatMenuInlineFormats(getDetailSelectionInlineFormatState(editor));
    setFormatMenuLineHeight(getDetailSelectionLineHeight(editor));

    if (skipFormatMenuTypographySyncCountRef.current > 0) {
      skipFormatMenuTypographySyncCountRef.current -= 1;
    } else {
      const fontState = getDetailSelectionFontState(editor);
      setFormatMenuFontSize(fontState.size);
      setFormatMenuFontFamily(fontState.familyId);
      setFormatMenuBlockType(getActiveTextBlockType(editor));
    }
    const activeLine = getActiveLineElement(editor);
    const activeListType = activeLine?.dataset.lineType;
    setFormatMenuListLineType(
      activeListType === "bullet" ||
        activeListType === "numbered" ||
        activeListType === "checklist"
        ? activeListType
        : null,
    );
    syncHeaderTypographyFormattingVisibility();
    syncHeaderClearFormattingState();
  }, [
    syncHeaderClearFormattingState,
    syncHeaderTypographyFormattingVisibility,
  ]);

  const handleFontSizeSliderDragChange = useCallback(
    (dragging: boolean) => {
      fontSizeSliderDragActiveRef.current = dragging;
      if (dragging) {
        fontSizeLivePreviewLastAppliedRef.current = null;
        formatMenuAnchorPositionLockedRef.current = true;
        ensureTextColorPreviewSetup();
        return;
      }

      fontSizeLivePreviewLastAppliedRef.current = null;
      syncFormatMenuSelectionState();
      syncEditorSelectionHighlights();
    },
    [ensureTextColorPreviewSetup, syncEditorSelectionHighlights, syncFormatMenuSelectionState],
  );

  const syncFormatMenuFontState = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const range = savedFormatSelectionRef.current
      ? savedFormatSelectionRef.current.cloneRange()
      : null;
    const selection = window.getSelection();
    let effectiveRange: Range | null = null;

    if (
      selection?.rangeCount &&
      selection.anchorNode &&
      editor.contains(selection.anchorNode)
    ) {
      const currentRange = selection.getRangeAt(0);
      if (!currentRange.collapsed && currentRange.toString().length > 0) {
        effectiveRange = currentRange.cloneRange();
      } else if (
        range &&
        editor.contains(range.commonAncestorContainer) &&
        !range.collapsed &&
        range.toString().length > 0
      ) {
        effectiveRange = range;
      } else {
        effectiveRange = currentRange.cloneRange();
      }
    } else if (
      range &&
      editor.contains(range.commonAncestorContainer)
    ) {
      effectiveRange = range;
    }

    if (!effectiveRange) return;

    const previousRange =
      selection?.rangeCount &&
      selection.anchorNode &&
      editor.contains(selection.anchorNode)
        ? selection.getRangeAt(0).cloneRange()
        : null;

    const selectionForRead = effectiveRange.cloneRange();
    const selectionObj = window.getSelection();
    selectionObj?.removeAllRanges();
    selectionObj?.addRange(selectionForRead);

    setFormatMenuLineHeight(getDetailSelectionLineHeight(editor));

    if (skipFormatMenuTypographySyncCountRef.current === 0) {
      const fontState = getDetailSelectionFontState(editor);
      setFormatMenuFontSize(fontState.size);
      setFormatMenuFontFamily(fontState.familyId);
      setFormatMenuBlockType(getActiveTextBlockType(editor));
    }

    if (
      !effectiveRange.collapsed &&
      effectiveRange.toString().trim().length > 0
    ) {
      rememberFormatSelection(editor, effectiveRange);
    }

    if (previousRange) {
      selectionObj?.removeAllRanges();
      selectionObj?.addRange(previousRange);
    }
  }, [rememberFormatSelection]);

  const setHeaderFormatDropdownOpen = useCallback(
    (dropdown: HeaderFormatDropdown, open: boolean) => {
      if (open) {
        if (formatMenuTimerRef.current !== null) {
          window.clearTimeout(formatMenuTimerRef.current);
          formatMenuTimerRef.current = null;
        }
        if (formatMenuRevealTimerRef.current !== null) {
          window.clearTimeout(formatMenuRevealTimerRef.current);
          formatMenuRevealTimerRef.current = null;
        }
        if (formatMenuRevealFrameRef.current !== null) {
          window.cancelAnimationFrame(formatMenuRevealFrameRef.current);
          formatMenuRevealFrameRef.current = null;
        }
        closeFormatMenu({
          clearSavedSelection: false,
          preserveToolbarDropdowns: true,
        });
        captureFormatSelectionFromEditor();
        syncFormatMenuFontState();
        ensureTextColorPreviewSetup();
      } else {
        const openDropdown = openHeaderFormatDropdownRef.current;
        // A delayed hover-close from one control must not tear down the
        // preview/menu of the sibling control the pointer already moved to.
        if (openDropdown !== null && openDropdown !== dropdown) return;
        clearTextColorLivePreview();
      }
      setOpenHeaderFormatDropdown(open ? dropdown : null);
    },
    [
      captureFormatSelectionFromEditor,
      clearTextColorLivePreview,
      closeFormatMenu,
      ensureTextColorPreviewSetup,
      syncFormatMenuFontState,
    ],
  );

  const setModalFormatDropdownOpen = useCallback(
    (dropdown: HeaderFormatDropdown, open: boolean) => {
      if (open) {
        captureFormatSelectionFromEditor();
        syncFormatMenuFontState();
        setOpenFormatDropdown(null);
        ensureTextColorPreviewSetup();
      } else {
        const openDropdown = openModalFormatDropdownRef.current;
        if (openDropdown !== null && openDropdown !== dropdown) return;
        clearTextColorLivePreview();
      }
      setOpenModalFormatDropdown(open ? dropdown : null);
    },
    [
      captureFormatSelectionFromEditor,
      clearTextColorLivePreview,
      ensureTextColorPreviewSetup,
      syncFormatMenuFontState,
    ],
  );

  const handleModalFormatToggle = useCallback(() => {
    setIsModalFormatToolbarOpen((current) => {
      const next = !current;
      if (next) {
        syncFormatMenuFontState();
        syncFormatMenuSelectionState();
      } else {
        setOpenModalFormatDropdown(null);
      }
      return next;
    });
  }, [syncFormatMenuFontState, syncFormatMenuSelectionState]);

  const handleDetailFontApplied = useCallback(() => {
    const editor = editorRef.current;
    if (editor) {
      syncEditorLineEmptyState(editor);
    }
    syncEditorContent();
    recordHistorySnapshot("Font");
    scheduleAutoSave();
    updateLineControls();
  }, [
    recordHistorySnapshot,
    scheduleAutoSave,
    syncEditorContent,
    updateLineControls,
  ]);

  const prepareFormatFontSizeStep = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    if (formatMenuVisibleRef.current) {
      formatMenuAnchorPositionLockedRef.current = true;
    }

    const saved = savedFormatSelectionRef.current;
    if (
      saved &&
      !saved.collapsed &&
      saved.toString().trim() &&
      editor.contains(saved.commonAncestorContainer)
    ) {
      try {
        restoreEditorSelectionRange(saved);
      } catch {
        savedFormatSelectionRef.current = null;
      }
      return;
    }

    captureFormatSelectionFromEditor();
  }, [captureFormatSelectionFromEditor]);

  const finalizeFormatFontSizeApply = useCallback(() => {
    const editor = editorRef.current;
    if (editor && textColorPreviewMarkersPlacedRef.current) {
      removeTextColorPreviewMarkers(editor);
    }
    textColorPreviewBaselineRef.current = null;
    textColorPreviewMarkersPlacedRef.current = false;
    setTextColorPreviewHoverActive(false);

    if (openFormatDropdownRef.current !== "typography") {
      closeFormatDropdowns();
    }
  }, [closeFormatDropdowns]);

  const isTypographyPresetBlockTypeDisabled = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return true;

    const line = getActiveLineElement(editor);
    if (!line || isCodeLine(line)) return true;

    return false;
  }, []);

  const applyFormatTypographyPreset = useCallback(
    (preset: DetailTypographyPreset) => {
      const editor = editorRef.current;
      if (!editor) return;

      clearTextColorLivePreview({ keepContent: false });

      let rangeToApply = resolveFormatMenuRange(
        editor,
        savedFormatSelectionRef.current,
      );

      if (!rangeToApply) {
        finalizeFormatFontSizeApply();
        setOpenFormatDropdown(null);
        return;
      }

      const selectionCoversFullLines = isTextLinesRangeFullySelected(
        editor,
        rangeToApply,
      );
      const linesInRange = getSelectedBlockLinesInRange(editor, rangeToApply);
      const hasHeadingLinesInRange = linesInRange.some((line) => {
        const type = line.dataset.lineType;
        return type === "h1" || type === "h2" || type === "h3";
      });
      const applyHeadingToWholeLines =
        isHeadingBlockType(preset.blockType) && selectionCoversFullLines;
      const applyBodyToWholeLines =
        preset.blockType === "text" &&
        hasHeadingLinesInRange &&
        selectionCoversFullLines;

      if (applyHeadingToWholeLines || applyBodyToWholeLines) {
        const wholeLineRange = getBlockLinesContentsRange(editor, rangeToApply);
        if (wholeLineRange) {
          rangeToApply = wholeLineRange;
        }
      }

      restoreEditorSelectionRange(rangeToApply);
      editor.focus({ preventScroll: true });

      const activeLine = getActiveLineElement(editor);
      if (!activeLine || isCodeLine(activeLine)) {
        finalizeFormatFontSizeApply();
        setOpenFormatDropdown(null);
        return;
      }
      if (isTitleLine(editor, activeLine) && preset.blockType !== "h1") {
        finalizeFormatFontSizeApply();
        setOpenFormatDropdown(null);
        return;
      }

      const currentBlockType = getActiveTextBlockType(editor);
      const hasListLinesInRange = linesInRange.some((line) =>
        isListBlockLine(line),
      );
      const needsBlockTypeApply =
        selectionCoversFullLines &&
        !hasListLinesInRange &&
        (preset.blockType !== currentBlockType ||
          (preset.blockType === "text" && hasHeadingLinesInRange));

      if (needsBlockTypeApply) {
        applyBlockTypeToSelection(editor, preset.blockType, rangeToApply);
        setFormatMenuBlockType(preset.blockType);
        captureFormatSelectionFromEditor();
        syncEditorContent();
      }

      let rangeForSize =
        applyHeadingToWholeLines || applyBodyToWholeLines
          ? rangeToApply.cloneRange()
          : (resolveFormatMenuRange(editor, savedFormatSelectionRef.current) ??
              captureLiveEditorFormatSelection(editor) ??
              rangeToApply.cloneRange());

      if (!rangeForSize || rangeForSize.collapsed) {
        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot(`Text style: ${preset.label}`);
        scheduleAutoSave();
        updateLineControls();
        finalizeFormatFontSizeApply();
        setOpenFormatDropdown(null);
        return;
      }

      restoreEditorSelectionRange(rangeForSize);
      applyDetailFontSize(editor, preset.size, rangeForSize);

      const selection = window.getSelection();
      if (selection?.rangeCount) {
        rememberFormatSelection(editor, selection.getRangeAt(0));
      }

      syncFormatMenuFontState();
      syncEditorLineEmptyState(editor);
      syncEditorContent();
      recordHistorySnapshot(`Text style: ${preset.label}`);
      scheduleAutoSave();
      updateLineControls();
      finalizeFormatFontSizeApply();
      setOpenFormatDropdown(null);
    },
    [
      captureFormatSelectionFromEditor,
      clearTextColorLivePreview,
      finalizeFormatFontSizeApply,
      recordHistorySnapshot,
      rememberFormatSelection,
      scheduleAutoSave,
      syncEditorContent,
      syncFormatMenuFontState,
      updateLineControls,
    ],
  );

  const applyFormatFontSize = useCallback(
    (size: DetailFontSizeOption) => {
      const editor = editorRef.current;
      if (!editor) return;

      prepareFormatFontSizeStep();

      // Hovering a size previews it directly in the editor. Remember whether the
      // preview already changed the content so the click doesn't re-wrap it.
      const previewBaseline = textColorPreviewBaselineRef.current;
      const previewChanged =
        textColorPreviewMarkersPlacedRef.current &&
        previewBaseline !== null &&
        editor.innerHTML !== previewBaseline;

      clearTextColorLivePreview({ keepContent: true });

      let rangeToApply = resolveFormatMenuRange(
        editor,
        savedFormatSelectionRef.current,
      );

      const savedRange = savedFormatSelectionRef.current;
      if (
        !rangeToApply &&
        savedRange &&
        !savedRange.collapsed &&
        editor.contains(savedRange.commonAncestorContainer)
      ) {
        rangeToApply = savedRange.cloneRange();
      }

      if (!rangeToApply || rangeToApply.collapsed) {
        finalizeFormatFontSizeApply();
        return;
      }

      restoreEditorSelectionRange(rangeToApply);
      editor.focus({ preventScroll: true });

      if (
        previewChanged &&
        getDetailSelectionFontState(editor).size === size
      ) {
        const selection = window.getSelection();
        if (selection?.rangeCount) {
          rememberFormatSelection(editor, selection.getRangeAt(0));
        }
        setFormatMenuFontSize(size);
        handleDetailFontApplied();
        finalizeFormatFontSizeApply();
        return;
      }

      if (applyDetailFontSize(editor, size, rangeToApply)) {
        const selection = window.getSelection();
        if (selection?.rangeCount) {
          rememberFormatSelection(editor, selection.getRangeAt(0));
        }
        setFormatMenuFontSize(size);
        handleDetailFontApplied();
      }

      finalizeFormatFontSizeApply();
    },
    [
      clearTextColorLivePreview,
      finalizeFormatFontSizeApply,
      handleDetailFontApplied,
      prepareFormatFontSizeStep,
      rememberFormatSelection,
    ],
  );

  const applyFormatFontFamily = useCallback(
    (familyId: DetailFontFamilyId) => {
      const editor = editorRef.current;
      if (!editor) return;

      clearTextColorLivePreview({ keepContent: true });

      const savedRange =
        savedFormatSelectionRef.current?.cloneRange() ??
        captureLiveEditorFormatSelection(editor);
      if (
        savedRange &&
        editor.contains(savedRange.commonAncestorContainer)
      ) {
        restoreEditorSelectionRange(savedRange);
      }

      const rangeToApply =
        savedFormatSelectionRef.current?.cloneRange() ??
        savedRange ??
        captureLiveEditorFormatSelection(editor);

      if (
        !rangeToApply ||
        rangeToApply.collapsed ||
        !rangeToApply.toString().trim()
      ) {
        closeFormatDropdowns();
        return;
      }

      editor.focus({ preventScroll: true });

      if (
        applyDetailFontFamily(
          editor,
          familyId,
          rangeToApply,
        )
      ) {
        const selection = window.getSelection();
        if (selection?.rangeCount) {
          rememberFormatSelection(editor, selection.getRangeAt(0));
        }
        setFormatMenuFontFamily(familyId);
        handleDetailFontApplied();
      }

      closeFormatDropdowns();
    },
    [
      captureFormatSelectionFromEditor,
      clearTextColorLivePreview,
      closeFormatDropdowns,
      handleDetailFontApplied,
      rememberFormatSelection,
    ],
  );

  const applyFormatLineHeight = useCallback(
    (lineHeight: DetailLineHeightOption) => {
    const editor = editorRef.current;
      if (!editor) return;

      const savedRange = savedFormatSelectionRef.current?.cloneRange() ?? null;
      if (
        savedRange &&
        editor.contains(savedRange.commonAncestorContainer)
      ) {
        restoreEditorSelectionRange(savedRange);
      }

      captureFormatSelectionFromEditor();
      const rangeToApply =
        savedFormatSelectionRef.current?.cloneRange() ?? savedRange;

      if (!applyDetailLineHeight(editor, lineHeight, rangeToApply)) {
        closeFormatDropdowns();
        return;
      }

      skipFormatMenuTypographySyncCountRef.current =
        FORMAT_MENU_TYPO_SYNC_SKIP_AFTER_LINE_HEIGHT;
      setFormatMenuLineHeight(lineHeight);

      const selection = window.getSelection();
      if (selection?.rangeCount) {
        rememberFormatSelection(editor, selection.getRangeAt(0));
      } else if (
        rangeToApply &&
        editor.contains(rangeToApply.commonAncestorContainer)
      ) {
        rememberFormatSelection(editor, rangeToApply);
      }

      syncEditorLineEmptyState(editor);
      syncEditorContent();
      recordHistorySnapshot("Line height");
      scheduleAutoSave();
      updateLineControls();
      closeFormatDropdowns();
    },
    [
      captureFormatSelectionFromEditor,
      closeFormatDropdowns,
      rememberFormatSelection,
      recordHistorySnapshot,
      scheduleAutoSave,
      syncEditorContent,
      updateLineControls,
    ],
  );

  const applyFormatBlockType = useCallback(
    (type: TextBlockType) => {
    const editor = editorRef.current;
    if (!editor) return;

      editor.focus({ preventScroll: true });

      const savedRange = savedFormatSelectionRef.current;
      const selection = window.getSelection();
      if (savedRange && selection) {
        selection.removeAllRanges();
        selection.addRange(savedRange.cloneRange());
      }

      const rangeToApply =
        selection?.rangeCount && selection.rangeCount > 0
          ? selection.getRangeAt(0).cloneRange()
          : savedRange?.cloneRange() ?? null;

      const activeLine = getActiveLineElement(editor);
      if (!activeLine || isCodeLine(activeLine)) return;
      if (isTitleLine(editor, activeLine) && type !== "h1") return;

      applyBlockTypeToSelection(editor, type, rangeToApply);
      setFormatMenuBlockType(type);
      syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot(blockTypeHistoryLabel(type));
        scheduleAutoSave();
      updateLineControls();
      closeFormatDropdowns();
    },
    [
      closeFormatDropdowns,
      recordHistorySnapshot,
      scheduleAutoSave,
      syncEditorContent,
      updateLineControls,
    ],
  );

  useEffect(() => {
    if (!formatMenu) return;

    function handleFormatMenuEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      const target = event.target as Node | null;
      if (!target || !panelRef.current?.contains(target)) return;

      event.preventDefault();
      event.stopPropagation();
      dismissFormatMenu();
    }

    document.addEventListener("keydown", handleFormatMenuEscape, true);
    return () => {
      document.removeEventListener("keydown", handleFormatMenuEscape, true);
    };
  }, [dismissFormatMenu, formatMenu]);

  const finalizePasteEditorState = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    ensureBlockLines(editor);
    splitBlockLinesOnBreaks(editor);
    ensureTitleLine(editor);
    repairPastedEditorStructure(editor);
    renumberNumberedLines(editor);
    normalizeLinks(editor);
    syncEditorLineEmptyState(editor);
    syncEditorContent();
    syncTitleToTaskList();
    recordHistorySnapshot("Paste");
    requestSave("immediate");
    updateLineControls();
    scheduleEditorHeightSync();
  }, [
    recordHistorySnapshot,
    requestSave,
    scheduleEditorHeightSync,
    syncEditorContent,
    syncTitleToTaskList,
    updateLineControls,
  ]);

  const restoreSavedLinkSelection = useCallback(() => {
    const editor = editorRef.current;
    const savedRange = savedLinkSelectionRef.current;
    const selection = window.getSelection();

    if (!editor || !savedRange || !selection) return;

    editor.focus();
    selection.removeAllRanges();
    selection.addRange(savedRange);
  }, []);

  const updateFormatMenu = useCallback((options?: { force?: boolean }) => {
    if (showLinkMenuRef.current) return;

    if (
      openFormatDropdownRef.current ||
      openHeaderFormatDropdownRef.current ||
      openModalFormatDropdownRef.current
    ) {
      syncFormatMenuSelectionState();
      return;
    }

    const selection = window.getSelection();
    const editor = editorRef.current;

    if (!editor) {
      closeFormatMenu();
      return;
    }

    if (
      selection?.rangeCount &&
      !selection.isCollapsed &&
      selection.anchorNode &&
      editor.contains(selection.anchorNode)
    ) {
      const liveRange = selection.getRangeAt(0);
      if (
        rangeIsAttachmentOnlySelection(editor, liveRange) ||
        getDetailImageWrappersInRange(editor, liveRange).length > 0
      ) {
        closeFormatMenu({ clearSavedSelection: true });
        syncHeaderClearFormattingState();
        return;
      }
    }

    if (
      selection?.rangeCount &&
      selection.anchorNode &&
      editor.contains(selection.anchorNode) &&
      !selection.isCollapsed &&
      rangeIsWithinTitleLine(editor, selection.getRangeAt(0))
    ) {
      closeFormatMenu({ clearSavedSelection: true });
      syncHeaderClearFormattingState();
      return;
    }

    if (
      selection?.rangeCount &&
      selection.anchorNode &&
      editor.contains(selection.anchorNode) &&
      selection.isCollapsed
    ) {
      const link = getLinkFromSelection(selection, editor);
      if (link) {
        const linkLine = link.closest(`.${DETAIL_LINE_CLASS}`);
        if (
          linkLine instanceof HTMLElement &&
          isTitleLine(editor, linkLine)
        ) {
        closeFormatMenu();
        return;
      }

      const linkRect = link.getBoundingClientRect();
        const linkState = getLinkEditorState(editor, selection);
        savedLinkSelectionRef.current = selection.getRangeAt(0).cloneRange();
        setLinkText(linkState.text);
        setLinkUrl(linkState.url);
        setLinkHasExisting(linkState.hasExistingLink);
        showLinkMenuRef.current = true;
        setShowLinkMenu(true);
      setFormatMenu({
        x: linkRect.left + linkRect.width / 2,
          y: linkRect.top - FORMAT_MENU_ABOVE_SELECTION_GAP,
          alignLeft: false,
          placement: "above",
          anchorBottom: linkRect.bottom,
        });
        formatMenuVisibleRef.current = true;

        requestAnimationFrame(() => {
          linkUrlInputRef.current?.focus();
          linkUrlInputRef.current?.select();
        });

        rememberFormatSelection(editor, selection.getRangeAt(0));
        const fontState = getDetailSelectionFontState(editor);
        setFormatMenuFontSize(fontState.size);
        setFormatMenuFontFamily(fontState.familyId);
        setFormatMenuLineHeight(getDetailSelectionLineHeight(editor));
        setFormatMenuBlockType(getActiveTextBlockType(editor));
        setFormatMenuInlineFormats(getDetailSelectionInlineFormatState(editor));
        closeFormatDropdowns();
        return;
      }
    }

    const range = resolveFormatMenuRange(
      editor,
      savedFormatSelectionRef.current,
    );
    if (!range || !rangeHasFormatableEditorContent(editor, range)) {
      const hasPendingSelection = editorHasLiveExtendedTextSelection(editor);
      const titleSelection =
        hasPendingSelection && editorSelectionIsWithinTitleLine(editor);
      if (hasPendingSelection) {
        syncFormatMenuSelectionState();
      }
      syncHeaderClearFormattingState();
      closeFormatMenu({
        clearSavedSelection: !hasPendingSelection || titleSelection,
      });
      return;
    }

    rememberFormatSelection(editor, range);
    setShowLinkMenu(false);
    showLinkMenuRef.current = false;
    // Hovering the toolbar (live previews, submenu open/close) mutates the
    // selection and fires `selectionchange`; keep the toolbar anchored instead
    // of letting it follow those transient changes.
    const keepToolbarAnchored =
      !options?.force &&
      formatMenuVisibleRef.current &&
      (formatMenuPointerInsideRef.current ||
        formatMenuAnchorPositionLockedRef.current ||
        openFormatDropdownRef.current === "typography" ||
        openFormatDropdownRef.current === "lineHeight" ||
        openHeaderFormatDropdownRef.current === "typography" ||
        openHeaderFormatDropdownRef.current === "lineHeight" ||
        openModalFormatDropdownRef.current === "typography");
    if (!keepToolbarAnchored) {
      setFormatMenu(getFormatMenuPositionFromRange(range, editor));
    }
    formatMenuVisibleRef.current = true;

    setFormatMenuLineHeight(getDetailSelectionLineHeight(editor));

    if (skipFormatMenuTypographySyncCountRef.current > 0) {
      skipFormatMenuTypographySyncCountRef.current -= 1;
    } else {
      const fontState = getDetailSelectionFontState(editor);
      setFormatMenuFontSize(fontState.size);
      setFormatMenuFontFamily(fontState.familyId);
      setFormatMenuBlockType(getActiveTextBlockType(editor));
    }

    setFormatMenuInlineFormats(getDetailSelectionInlineFormatState(editor));
    syncHeaderClearFormattingState();
    closeFormatDropdowns();
  }, [closeFormatDropdowns, closeFormatMenu, rememberFormatSelection, syncFormatMenuSelectionState, syncHeaderClearFormattingState]);

  const cancelPendingFormatMenuReveal = useCallback(() => {
    if (formatMenuRevealFrameRef.current !== null) {
      window.cancelAnimationFrame(formatMenuRevealFrameRef.current);
      formatMenuRevealFrameRef.current = null;
    }
    if (formatMenuRevealTimerRef.current !== null) {
      window.clearTimeout(formatMenuRevealTimerRef.current);
      formatMenuRevealTimerRef.current = null;
    }
    if (formatMenuTimerRef.current !== null) {
      window.clearTimeout(formatMenuTimerRef.current);
      formatMenuTimerRef.current = null;
    }
  }, []);

  const scheduleFormatMenuReveal = useCallback(() => {
    if (dragStateRef.current) {
      return;
    }

    cancelPendingFormatMenuReveal();

    let attempt = 0;

    const runAttempt = () => {
      attempt += 1;
      const editor = editorRef.current;
      if (!editor) return;

      if (editorSelectionIsWithinTitleLine(editor)) {
        closeFormatMenu({ clearSavedSelection: true });
        syncHeaderTypographyFormattingVisibility();
        return;
      }

      const liveRange = captureLiveEditorFormatSelection(editor);
      if (liveRange) {
        rememberFormatSelection(editor, liveRange);
      }

      updateFormatMenu();

      const resolvedRange = resolveFormatMenuRange(editor, null);
      const shouldHaveMenu = Boolean(
        resolvedRange &&
          rangeHasFormatableEditorContent(editor, resolvedRange),
      );

      if (shouldHaveMenu && !formatMenuVisibleRef.current && attempt < 5) {
        formatMenuRevealTimerRef.current = window.setTimeout(() => {
          formatMenuRevealTimerRef.current = null;
          runAttempt();
        }, attempt <= 1 ? 0 : 16);
      }
    };

    formatMenuRevealFrameRef.current = window.requestAnimationFrame(() => {
      formatMenuRevealFrameRef.current = null;
      runAttempt();
    });
  }, [
    cancelPendingFormatMenuReveal,
    closeFormatMenu,
    rememberFormatSelection,
    updateFormatMenu,
  ]);

  useEffect(() => {
    function handleDocumentMouseMove(event: MouseEvent) {
      if (!isEditorPointerDownRef.current || event.buttons !== 1) {
        return;
      }

      const editor = editorRef.current;
      if (!editor) {
        return;
      }

      if (
        editorPreferNativeDragSelectionRef.current ||
        editorHasLiveExtendedTextSelection(editor)
      ) {
        return;
      }

      let anchor = editorPointerDragAnchorRef.current;
      if (!anchor?.node || !editor.contains(anchor.node)) {
        const down = editorPointerDownClientRef.current;
        if (!down) return;

        anchor = captureEditorPointerDragAnchor(
          editor,
          down.clientX,
          down.clientY,
        );
        if (!anchor || !editor.contains(anchor.node)) {
          return;
        }
        editorPointerDragAnchorRef.current = anchor;
      }

      isRestoringEditorSelectionRef.current = true;
      try {
        const nextRange = extendEditorPointerDragSelection(
          editor,
          anchor,
          event.clientX,
          event.clientY,
        );
        if (nextRange) {
          pointerDragSelectionRangeRef.current = nextRange;
        }
      } finally {
        isRestoringEditorSelectionRef.current = false;
      }
    }

    function handleDocumentMouseUp() {
      finishEditorPointerInteraction();
      scheduleFormatMenuReveal();
    }

    document.addEventListener("mousemove", handleDocumentMouseMove);
    document.addEventListener("mouseup", handleDocumentMouseUp);
    return () => {
      document.removeEventListener("mousemove", handleDocumentMouseMove);
      document.removeEventListener("mouseup", handleDocumentMouseUp);
    };
  }, [scheduleFormatMenuReveal]);

  const applyFormat = useCallback(
    (
      command:
        | "bold"
        | "italic"
        | "underline"
        | "strikeThrough"
        | "highlight"
        | "superscript"
        | "subscript",
    ) => {
      const editor = editorRef.current;
      if (!editor) return;

      const activeLine = getActiveLineElement(editor);
      if (isCodeLine(activeLine)) return;

      const selectionBeforeApply = window.getSelection();
      const liveRange =
        selectionBeforeApply?.rangeCount &&
        selectionBeforeApply.anchorNode &&
        editor.contains(selectionBeforeApply.anchorNode)
          ? selectionBeforeApply.getRangeAt(0).cloneRange()
          : null;

      const isInlineTypingToggle =
        command === "bold" || command === "italic" || command === "underline";

      // Toolbar clicks move focus off the editor — fall back to the caret saved on mousedown.
      let collapsedCaretRange: Range | null =
        liveRange?.collapsed ? liveRange : null;
      if (
        !collapsedCaretRange &&
        isInlineTypingToggle &&
        savedFormatSelectionRef.current?.collapsed &&
        editor.contains(savedFormatSelectionRef.current.commonAncestorContainer)
      ) {
        collapsedCaretRange = savedFormatSelectionRef.current.cloneRange();
      }

      // No text selected: toggle the format for the next typed text only.
      if (collapsedCaretRange && isInlineTypingToggle) {
        restoreEditorSelectionRange(collapsedCaretRange);
        editor.focus({ preventScroll: true });
        const caret = window.getSelection();
        const anchorNode = caret?.anchorNode;
        if (
          !caret?.rangeCount ||
          !anchorNode ||
          !editor.contains(anchorNode)
        ) {
          return;
        }

        if (editorSelectionIsWithinTitleLine(editor)) return;

        const current = getPendingTypingFormat(editor) ?? {
          bold: document.queryCommandState("bold"),
          italic: document.queryCommandState("italic"),
          underline: document.queryCommandState("underline"),
        };
        const next = {
          bold: current.bold,
          italic: current.italic,
          underline: current.underline,
        };
        next[command] = !next[command];

        pendingTypingFormats.set(editor, {
          ...next,
          node: anchorNode,
          offset: caret.anchorOffset,
        });

        setFormatMenuInlineFormats(getDetailSelectionInlineFormatState(editor));
        return;
      }

      const savedRange =
        liveRange && !liveRange.collapsed
          ? (savedFormatSelectionRef.current?.cloneRange() ?? liveRange)
          : (savedFormatSelectionRef.current?.cloneRange() ??
            liveRange ??
            captureLiveEditorFormatSelection(editor));

      if (
        savedRange &&
        editor.contains(savedRange.commonAncestorContainer)
      ) {
        restoreEditorSelectionRange(savedRange);
      } else {
        const activeLine = getActiveLineElement(editor);
        if (activeLine && !isTitleLine(editor, activeLine)) {
          placeCaretInLine(activeLine);
        }
      }

      editor.focus({ preventScroll: true });

      if (command === "highlight") {
        applyHighlight(editor, DEFAULT_HIGHLIGHT_COLOR);
      } else {
        document.execCommand("styleWithCSS", false, "true");
        document.execCommand(command, false);
      }

      const selection = window.getSelection();
      if (selection?.rangeCount) {
        const appliedRange = selection.getRangeAt(0);
        rememberFormatSelection(editor, appliedRange);
        if (command === "strikeThrough") {
          reconcileStrikethroughTextColorsInRange(editor, appliedRange);
        }
      }

      syncEditorContent();
      recordHistorySnapshot(inlineFormatHistoryLabel(command));
      scheduleAutoSave();
      syncFormatMenuSelectionState();
      syncHeaderClearFormattingState();
    },
    [
      rememberFormatSelection,
      recordHistorySnapshot,
      scheduleAutoSave,
      syncEditorContent,
      syncFormatMenuSelectionState,
      syncHeaderClearFormattingState,
    ],
  );

  const handleModalInlineFormatApply = useCallback(
    (command: "bold" | "italic" | "underline") => {
      captureFormatSelectionFromEditor();
      applyFormat(command);
    },
    [applyFormat, captureFormatSelectionFromEditor],
  );

  const applyFormatIndent = useCallback(
    (delta: -1 | 1) => {
      const editor = editorRef.current;
      if (!editor) return;

      captureFormatSelectionFromEditor();

      const savedRange =
        savedFormatSelectionRef.current?.cloneRange() ??
        captureLiveEditorFormatSelection(editor);
      if (!savedRange) return;

      restoreEditorSelectionRange(savedRange);
      editor.focus({ preventScroll: true });

      const range = savedRange;
      const listLines = getSelectedListBlockLines(editor, range);
      if (listLines.length > 0) {
        if (!indentListLines(editor, listLines, delta)) return;

        renumberNumberedLines(editor);
        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot("List indent");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
        return;
      }

      let blockLines = getSelectedBlockIndentableLines(editor, range);
      if (blockLines.length === 0) {
        const activeLine =
          getActiveLineElement(editor) ??
          getDetailLineFromNode(range.startContainer, editor);
        if (activeLine && isBlockIndentableLine(editor, activeLine)) {
          blockLines = [activeLine];
        }
      }

      if (blockLines.length > 0) {
        if (!indentTextBlockLines(editor, blockLines, "start", delta)) return;

        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot("Paragraph indent");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
      }
    },
    [
      captureFormatSelectionFromEditor,
      recordHistorySnapshot,
      scheduleAutoSave,
      scheduleEditorHeightSync,
      syncEditorContent,
      updateLineControls,
    ],
  );

  const handleHeaderQuickFormatApply = handleModalInlineFormatApply;

  const clearFormatting = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const activeLine = getActiveLineElement(editor);
    if (isCodeLine(activeLine)) return;

    const savedRange =
      savedFormatSelectionRef.current?.cloneRange() ??
      captureLiveEditorFormatSelection(editor);

    if (!savedRange) {
      return;
    }

    let changedFormatting = stripFormattingInSelection(editor, savedRange);
    if (!changedFormatting) {
      changedFormatting =
        removeDetailBackgroundColor(editor, savedRange) ||
        removeDetailTextColor(editor, savedRange);
    }

    const selection = window.getSelection();
    if (
      selection?.rangeCount &&
      selection.anchorNode &&
      editor.contains(selection.anchorNode) &&
      !selection.isCollapsed
    ) {
      rememberFormatSelection(editor, selection.getRangeAt(0));
    }

    if (!changedFormatting) {
      syncHeaderClearFormattingState();
      return;
    }

    syncEditorLineEmptyState(editor);
    syncEditorContent();
    recordHistorySnapshot("Clear formatting");
    scheduleAutoSave();
    closeFormatDropdowns();
    setFormatMenuBlockType(getActiveTextBlockType(editor));
    setFormatMenuInlineFormats(DEFAULT_FORMAT_MENU_INLINE_FORMATS);
    setFormatMenuFontSize(getDefaultDetailFontSizeOption());
    setFormatMenuFontFamily(getAppFontFamilyId());
    setFormatMenuLineHeight(
      normalizeDetailLineHeight(getDefaultDetailLineHeight()) as DetailLineHeightOption,
    );
    syncHeaderClearFormattingState();
    updateLineControls();
    window.requestAnimationFrame(() => {
      syncHeaderClearFormattingState();
    });
  }, [
    rememberFormatSelection,
    recordHistorySnapshot,
    scheduleAutoSave,
    syncEditorContent,
    closeFormatDropdowns,
    updateLineControls,
    syncHeaderClearFormattingState,
  ]);

  const openLinkMenu = useCallback(() => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor) return;

    const activeLine = getActiveLineElement(editor);
    if (isCodeLine(activeLine)) return;

    if (selection && selection.rangeCount > 0) {
      savedLinkSelectionRef.current = selection.getRangeAt(0).cloneRange();
    } else {
      savedLinkSelectionRef.current = null;
    }

    const state = getLinkEditorState(editor, selection);
    setLinkText(state.text);
    setLinkUrl(state.url);
    setLinkHasExisting(state.hasExistingLink);
    showLinkMenuRef.current = true;
    setShowLinkMenu(true);
    closeFormatDropdowns();

    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (selection.isCollapsed) {
        const link = getLinkFromSelection(selection, editor);
        if (link) {
          const linkRect = link.getBoundingClientRect();
          setFormatMenu({
            x: linkRect.left + linkRect.width / 2,
            y: linkRect.top - FORMAT_MENU_ABOVE_SELECTION_GAP,
            alignLeft: false,
            placement: "above",
            anchorBottom: linkRect.bottom,
          });
        }
      } else if (range.toString().trim()) {
        setFormatMenu(getFormatMenuPositionFromRange(range, editor));
      }
    }

    requestAnimationFrame(() => {
      linkUrlInputRef.current?.focus();
      linkUrlInputRef.current?.select();
    });
  }, []);

  const applyLink = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const activeLine = getActiveLineElement(editor);
    if (isCodeLine(activeLine)) return;

    if (!linkUrl.trim()) {
      closeFormatMenu();
      return;
    }

    editor.focus();
    restoreSavedLinkSelection();
    const displayText = linkText.trim() || linkUrl.trim();
    const applied = applyLinkToSelection(editor, linkUrl, displayText);
    if (!applied) return;

    syncEditorContent();
    recordHistorySnapshot("Insert link");
    scheduleAutoSave();
    closeFormatMenu();
  }, [
    closeFormatMenu,
    linkText,
    linkUrl,
    recordHistorySnapshot,
    restoreSavedLinkSelection,
    scheduleAutoSave,
    syncEditorContent,
  ]);

  const unlinkSelection = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    restoreSavedLinkSelection();

    if (!removeLinkFromSelection(editor)) return;

    syncEditorContent();
    recordHistorySnapshot("Remove link");
    scheduleAutoSave();
    closeFormatMenu();
  }, [
    closeFormatMenu,
    recordHistorySnapshot,
    restoreSavedLinkSelection,
    scheduleAutoSave,
    syncEditorContent,
  ]);

  const toggleLinkFromEditorShortcut = useCallback(() => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection) return;

    const activeLine = getActiveLineElement(editor);
    if (isCodeLine(activeLine)) return;

    if (selection.rangeCount > 0) {
      savedLinkSelectionRef.current = selection.getRangeAt(0).cloneRange();
    } else {
      savedLinkSelectionRef.current = null;
    }

    if (getLinkFromSelection(selection, editor)) {
      unlinkSelection();
      return;
    }

    openLinkMenu();
  }, [openLinkMenu, unlinkSelection]);

  const applyTextColor = useCallback(
    (color: string) => {
      const editor = editorRef.current;
      if (!editor) return;

      const activeLine = getActiveLineElement(editor);
      if (isCodeLine(activeLine)) return;

      clearTextColorLivePreview({ keepContent: true });

      captureFormatSelectionFromEditor();
      const savedRange = savedFormatSelectionRef.current?.cloneRange() ?? null;

      editor.focus({ preventScroll: true });
      if (
        savedRange &&
        editor.contains(savedRange.commonAncestorContainer)
      ) {
        restoreEditorSelectionRange(savedRange);
      }

      const resolvedColor = resolveTextColorOption(color);
      if (!applyDetailTextColor(editor, resolvedColor, savedRange)) {
        return;
      }

      syncEditorLineEmptyState(editor);
      syncEditorContent();
      recordHistorySnapshot("Text color");
      scheduleAutoSave();
      setRecentFormatColors((current) =>
        rememberRecentFormatColor(current, {
          kind: "text",
          color: resolvedColor,
          label:
            TEXT_COLOR_OPTIONS.find((option) =>
              colorsEquivalent(option.value, resolvedColor),
            )?.label ?? "Custom color",
        }),
      );

      setFormatMenuInlineFormats((current) => ({
        ...current,
        textColor: resolvedColor,
      }));

      const selection = window.getSelection();
      if (
        selection?.rangeCount &&
        selection.anchorNode &&
        editor.contains(selection.anchorNode) &&
        !selection.isCollapsed
      ) {
        const range = selection.getRangeAt(0);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
      }

      if (!isFormatNativeColorPickerOpen()) {
        setOpenFormatDropdown((current) =>
          current === "textColor" ? null : current,
        );
        closeFormatMenu({ clearSavedSelection: true });
      }
    },
    [
      captureFormatSelectionFromEditor,
      clearTextColorLivePreview,
      closeFormatMenu,
      recordHistorySnapshot,
      scheduleAutoSave,
      syncEditorContent,
    ],
  );

  const applyHighlightColor = useCallback(
    (color: string) => {
      const editor = editorRef.current;
      if (!editor) return;

      const activeLine = getActiveLineElement(editor);
      if (isCodeLine(activeLine)) return;

      clearTextColorLivePreview({ keepContent: true });

      captureFormatSelectionFromEditor();
      const savedRange = savedFormatSelectionRef.current?.cloneRange() ?? null;

      editor.focus({ preventScroll: true });
      if (
        savedRange &&
        editor.contains(savedRange.commonAncestorContainer)
      ) {
        restoreEditorSelectionRange(savedRange);
      }

      if (normalizeColorValue(color) === "#ffffff") {
        removeHighlightFromSelection(editor);
      } else {
        applyHighlight(editor, resolveHighlightColorOption(color));
      }

      syncEditorLineEmptyState(editor);
      syncEditorContent();
      recordHistorySnapshot("Highlight color");
      scheduleAutoSave();

      const resolvedColor = resolveHighlightColorOption(color);
      const nextInlineFormats = getDetailSelectionInlineFormatState(editor);
      setFormatMenuInlineFormats(
        normalizeColorValue(color) === "#ffffff"
          ? nextInlineFormats
          : {
              ...nextInlineFormats,
              highlight: true,
              highlightColor: resolvedColor,
            },
      );

      if (normalizeColorValue(color) !== "#ffffff") {
        setRecentFormatColors((current) =>
          rememberRecentFormatColor(current, {
            kind: "highlight",
            color: resolvedColor,
            label:
              HIGHLIGHT_COLOR_OPTIONS.find((option) =>
                colorsEquivalent(option.value, resolvedColor),
              )?.label ?? "Highlight",
          }),
        );
      }

      const selection = window.getSelection();
      if (
        selection?.rangeCount &&
        selection.anchorNode &&
        editor.contains(selection.anchorNode) &&
        !selection.isCollapsed
      ) {
        const range = selection.getRangeAt(0);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
      }

      closeFormatMenu({ clearSavedSelection: true });
    },
    [
      captureFormatSelectionFromEditor,
      clearTextColorLivePreview,
      closeFormatMenu,
      recordHistorySnapshot,
      scheduleAutoSave,
      syncEditorContent,
    ],
  );

  const applyLineBlockType = useCallback(
    (type: "bullet" | "numbered" | "checklist") => {
      const editor = editorRef.current;
      if (!editor) return;

      splitBlockLinesOnBreaks(editor);

      editor.focus();

      const savedRange = savedFormatSelectionRef.current;
      const savedLineIds = savedFormatLineIdsRef.current;
      const selection = window.getSelection();
      if (savedRange && selection) {
        selection.removeAllRanges();
        selection.addRange(savedRange.cloneRange());
      }

      const rangeToApply =
        selection?.rangeCount && selection.rangeCount > 0
          ? selection.getRangeAt(0).cloneRange()
          : savedRange?.cloneRange() ?? null;

      const selectedLinesFromIds = savedLineIds
        .map((lineId) => getLineById(editor, lineId))
        .filter((line): line is HTMLElement => line !== null);

      const selectedLinesFromRange = rangeToApply
        ? getSelectedBlockLinesInRange(editor, rangeToApply)
        : [];

      const selectedLineIds = new Set<string>();
      for (const line of [...selectedLinesFromIds, ...selectedLinesFromRange]) {
        if (line.dataset.lineId) {
          selectedLineIds.add(line.dataset.lineId);
        }
      }

      const selectedLines = getLineElements(editor).filter(
        (line) => line.dataset.lineId && selectedLineIds.has(line.dataset.lineId),
      );

      applyBlockTypeToSelection(
        editor,
        type,
        rangeToApply,
        selectedLines.length > 0 ? selectedLines : undefined,
      );
      syncEditorContent();
      recordHistorySnapshot(blockTypeHistoryLabel(type));
      scheduleAutoSave();
      closeFormatMenu();
      updateLineControls();
    },
    [
      closeFormatMenu,
      recordHistorySnapshot,
      scheduleAutoSave,
      syncEditorContent,
      updateLineControls,
    ],
  );

  const handleHeaderChecklistApply = useCallback(() => {
    captureFormatSelectionFromEditor();
    applyLineBlockType("checklist");
    requestAnimationFrame(() => {
      syncFormatMenuSelectionState();
    });
  }, [
    applyLineBlockType,
    captureFormatSelectionFromEditor,
    syncFormatMenuSelectionState,
  ]);

  const rememberHeaderFormatSelectionOnPointerDown = useCallback(
    (event: React.MouseEvent) => {
      if (event.button !== 0) return;

      event.preventDefault();

      const editor = editorRef.current;
      if (!editor) return;

      const selection = window.getSelection();
      if (
        selection?.rangeCount &&
        selection.anchorNode &&
        editor.contains(selection.anchorNode)
      ) {
        rememberFormatSelection(editor, selection.getRangeAt(0));
      }
    },
    [rememberFormatSelection],
  );

  const restoreHistorySnapshot = useCallback(
    (index: number) => {
      const editor = editorRef.current;
      const entry = historyRef.current[index];

      if (!editor || entry === undefined) return;

      isApplyingHistoryRef.current = true;
      const restoredHtml = stripDetailTableLinesFromHtml(entry.html);
      editor.innerHTML = restoredHtml;
      ensureBlockLines(editor);
      ensureTitleLine(editor);
      stripDetailTableLines(editor);
      syncEditorLineEmptyState(editor);
      historyIndexRef.current = index;
      previousTextRef.current = editor.textContent ?? "";
      syncEditorContent();
      syncTitleToTaskList();
      updateHistoryAvailability();
      updateLineControls();
      closeFormatMenu();
      setAddBlockMenu(null);
      setSlashCommandMenu(null);
      scheduleAutoSave();
      scheduleEditorHeightSync();

      requestAnimationFrame(() => {
        isApplyingHistoryRef.current = false;
      });
    },
    [
      closeFormatMenu,
      scheduleAutoSave,
      scheduleEditorHeightSync,
      syncEditorContent,
      syncTitleToTaskList,
      updateHistoryAvailability,
      updateLineControls,
    ],
  );

  const handleUndo = useCallback(() => {
    if (
      isDateMenuOpenRef.current &&
      dateScheduleUndoStackRef.current.length > 0
    ) {
      void undoTaskScheduleChange();
      return;
    }

    if (historyIndexRef.current <= 0) return;
    restoreHistorySnapshot(historyIndexRef.current - 1);
  }, [restoreHistorySnapshot, undoTaskScheduleChange]);

  const clearImageEditToastTimer = useCallback(() => {
    if (imageEditToastTimerRef.current !== null) {
      window.clearTimeout(imageEditToastTimerRef.current);
      imageEditToastTimerRef.current = null;
    }
  }, []);

  const dismissImageEditToast = useCallback(() => {
    clearImageEditToastTimer();
    setImageEditToast(null);
  }, [clearImageEditToastTimer]);

  const showImageEditToast = useCallback(
    (message: string) => {
      clearImageEditToastTimer();
      setImageEditToast(message);
      imageEditToastTimerRef.current = window.setTimeout(() => {
        setImageEditToast(null);
        imageEditToastTimerRef.current = null;
      }, IMAGE_EDIT_TOAST_VISIBLE_MS);
    },
    [clearImageEditToastTimer],
  );

  useEffect(
    () => () => {
      clearImageEditToastTimer();
    },
    [clearImageEditToastTimer],
  );

  const handleImageEditToastUndo = useCallback(() => {
    dismissImageEditToast();
    handleUndo();
  }, [dismissImageEditToast, handleUndo]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    restoreHistorySnapshot(historyIndexRef.current + 1);
  }, [restoreHistorySnapshot]);

  const applyRestoredTaskVersion = useCallback(
    async ({ name, details }: { name: string; details: string }) => {
      await flushSave();

      const currentTaskId = taskIdRef.current;
      if (!currentTaskId) return;

      const normalizedDetails = normalizeDetails(details);
      const editorHtml = buildEditorHtmlFromTask(name, normalizedDetails);

      savedDetailsRef.current = normalizedDetails;
      detailsRef.current = editorHtml;
      isLargeContentRef.current =
        normalizedDetails.length > LARGE_CONTENT_THRESHOLD ||
        editorHtml.length > LARGE_CONTENT_THRESHOLD;
      taskNameRef.current = name;
      syncedTitleRef.current = name;
      clearPendingLocalSave(currentTaskId);

      setTask((current) => {
        if (!current) return current;

        taskDetailsCache.set(currentTaskId, {
          id: currentTaskId,
          name,
          completed: current.completed,
          isNote: current.isNote,
          details: normalizedDetails,
          dueDate: current.dueDate,
          dueTimeMinutes: current.dueTimeMinutes,
          dueDurationMinutes: current.dueDurationMinutes,
          dueTimeZone: current.dueTimeZone,
          recurrenceRule: current.recurrenceRule,
        });

        return { ...current, name };
      });

      const editor = editorRef.current;
      if (editor && isReadyRef.current) {
        editor.innerHTML = editorHtml;
        ensureBlockLines(editor);
        ensureTitleLine(editor);
        stripDetailTableLines(editor);
        syncEditorLineEmptyState(editor);
        refreshAnimatedDetailImages(editor);
        detailsRef.current = readEditorContent();
        previousTextRef.current = editor.textContent ?? "";
        hydratedTaskIdRef.current = currentTaskId;
        resetHistory(readEditorContent());
        updateLineControls();
        scheduleEditorHeightSync();
      } else {
        hydratedTaskIdRef.current = null;
      }

      onDetailsSaved(currentTaskId, normalizedDetails);
      onTaskRenamed(currentTaskId, name);
      onTaskHasDetailsKnown?.(
        currentTaskId,
        taskDetailsHasContent(normalizedDetails),
      );

      saveStatusRef.current = "saved";
      setSaveStatus("saved");
      lastSaveCompletedAtRef.current = Date.now();
      setLastSavedAt(new Date());
      closeFormatMenu();
      setSlashCommandMenu(null);
    },
    [
      clearPendingLocalSave,
      closeFormatMenu,
      flushSave,
      onDetailsSaved,
      onTaskHasDetailsKnown,
      onTaskRenamed,
      readEditorContent,
      resetHistory,
      scheduleEditorHeightSync,
      updateLineControls,
    ],
  );

  useEffect(() => {
    setIsVersionHistoryOpen(false);
    setIsModalFormatToolbarOpen(false);
    setOpenHeaderFormatDropdown(null);
    closeFormatMenu();
  }, [taskId, closeFormatMenu]);

  useLayoutEffect(() => {
    if (!isReadyRef.current || !task?.id) return;

    const editor = editorRef.current;
    if (!editor) return;
    if (shouldDeferEditorStructureSync(editor)) return;

    const targetHtml = detailsRef.current;
    const editorHtml = readEditorContent();
    const normalizedTargetHtml = normalizeDetails(targetHtml);
    if (
      hydratedTaskIdRef.current === task.id &&
      editorHtml === normalizedTargetHtml
    ) {
      return;
    }

    editor.innerHTML = targetHtml;
    ensureBlockLines(editor);
    ensureTitleLine(editor);
    stripDetailTableLines(editor);
    syncEditorLineEmptyState(editor);
    refreshAnimatedDetailImages(editor);
    detailsRef.current = readEditorContent();
    previousTextRef.current = editor.textContent ?? "";
    hydratedTaskIdRef.current = task.id;
    editor.scrollTop = 0;
    resetHistory(readEditorContent());
    if (modalCreateAction) {
      setModalCreateHasTitle(Boolean(getEditorTitle(editor)));
    }

    requestAnimationFrame(() => {
      refreshAnimatedDetailImages(editor);
      updateLineControls();
      syncEditorHeight();
      editor.scrollTop = 0;
      if (task.isNote) {
        syncFormatMenuFontState();
      }
      const pendingNoteFocusRequest = pendingFocusNoteAtEndRequestRef.current;
      if (pendingNoteFocusRequest) {
        applyFocusNoteAtEndIfReady(pendingNoteFocusRequest);
      } else if (isModalLayout && focusNoteAtEndRequest) {
        applyFocusNoteAtEndIfReady(focusNoteAtEndRequest);
      }
    });
  }, [
    applyFocusNoteAtEndIfReady,
    focusNoteAtEndRequest,
    isModalLayout,
    modalCreateAction,
    readEditorContent,
    resetHistory,
    syncEditorHeight,
    syncFormatMenuFontState,
    task?.details,
    task?.id,
    task?.isNote,
    updateLineControls,
  ]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !task?.id) return;

    function handlePanelPaste(event: ClipboardEvent) {
      if (!isReadyRef.current || !taskIdRef.current) return;

      const editor = editorRef.current;
      if (!editor) return;

      const target = event.target;
      if (target instanceof Node && editor.contains(target)) {
        return;
      }

      const clipboardData = event.clipboardData;
      if (!clipboardData) return;

      if (!hasImageFilesInDataTransfer(clipboardData)) return;

      event.preventDefault();
      event.stopPropagation();

      void (async () => {
        const imageFiles = await getClipboardImageFiles(clipboardData);
        if (imageFiles.length === 0) return;

        const activeLine = getActiveLineElement(editor);
        await insertImagesFromFiles(imageFiles, activeLine, {
          fromClipboard: true,
        });
      })();
    }

    panel.addEventListener("paste", handlePanelPaste);
    return () => {
      panel.removeEventListener("paste", handlePanelPaste);
    };
  }, [task?.id]);

  useLayoutEffect(() => {
    if (!task) return;

    scheduleEditorHeightSync();

    function handleViewportChange() {
      scheduleEditorHeightSync();
    }

    window.addEventListener("resize", handleViewportChange);
    window.visualViewport?.addEventListener("resize", handleViewportChange);

    const resizeObserver = new ResizeObserver(() => {
      scheduleEditorHeightSync();
    });
    const contentRoot = panelRef.current?.querySelector(
      "[data-task-details-content]",
    );
    if (contentRoot instanceof HTMLElement) {
      resizeObserver.observe(contentRoot);
    }
    const subtasksSection = contentRoot?.querySelector(
      "[data-task-details-subtasks]",
    );
    if (subtasksSection instanceof HTMLElement) {
      resizeObserver.observe(subtasksSection);
    }
    const footer = panelRef.current?.querySelector("footer");
    if (footer instanceof HTMLElement) {
      resizeObserver.observe(footer);
    }
    const editorWrapper = editorWrapperRef.current;
    if (isModalLayout && editorWrapper) {
      resizeObserver.observe(editorWrapper);
    }

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.visualViewport?.removeEventListener("resize", handleViewportChange);
      resizeObserver.disconnect();
    };
  }, [
    isModalLayout,
    scheduleEditorHeightSync,
    subtasks.length,
    task?.id,
  ]);

  useEffect(() => {
    if (!focusTaskTitleRequest) return;
    if (!applyFocusTaskTitleIfReady(focusTaskTitleRequest)) {
      pendingFocusTaskTitleRequestRef.current = focusTaskTitleRequest;
    }
  }, [applyFocusTaskTitleIfReady, focusTaskTitleRequest, task?.id]);

  useEffect(() => {
    if (!focusNoteAtEndRequest) return;
    if (!applyFocusNoteAtEndIfReady(focusNoteAtEndRequest)) {
      pendingFocusNoteAtEndRequestRef.current = focusNoteAtEndRequest;
    }
  }, [applyFocusNoteAtEndIfReady, focusNoteAtEndRequest, task?.id]);

  useEffect(() => {
    if (!isModalLayout) {
      setShowCalendarModalEditorScrollTopFade(false);
      return;
    }

    const editor = editorRef.current;
    if (!editor) return;

    const scrollContainer = getTaskDetailsEditorScrollContainer(editor);

    syncCalendarModalEditorScrollTopFade();

    const handleScroll = () => {
      syncCalendarModalEditorScrollTopFade();
    };

    scrollContainer.addEventListener("scroll", handleScroll, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      syncCalendarModalEditorScrollTopFade();
    });
    resizeObserver.observe(scrollContainer);
    if (scrollContainer !== editor) {
      resizeObserver.observe(editor);
    }

    return () => {
      scrollContainer.removeEventListener("scroll", handleScroll);
      resizeObserver.disconnect();
    };
  }, [
    isDetailsBodyLoading,
    isModalLayout,
    syncCalendarModalEditorScrollTopFade,
    task?.id,
  ]);

  useEffect(() => {
    if (!taskId || !taskSnapshot || !isReadyRef.current) return;
    if (taskId !== taskIdRef.current) return;

    syncExternalTaskName(taskSnapshot.name);

    if (isDateMenuOpen) return;

    setTask((current) => {
      if (!current) return current;

      const dueDateSame = current.dueDate === taskSnapshot.dueDate;
      const dueTimeSame =
        current.dueTimeMinutes === taskSnapshot.dueTimeMinutes &&
        current.dueDurationMinutes === taskSnapshot.dueDurationMinutes &&
        current.dueTimeZone === taskSnapshot.dueTimeZone;
      const recurrenceSame =
        current.recurrenceRule === taskSnapshot.recurrenceRule;

      if (dueDateSame && dueTimeSame && recurrenceSame) return current;

      return {
        ...current,
        dueDate: taskSnapshot.dueDate,
        dueTimeMinutes: taskSnapshot.dueTimeMinutes,
        dueDurationMinutes: taskSnapshot.dueDurationMinutes,
        dueTimeZone: taskSnapshot.dueTimeZone,
        recurrenceRule: taskSnapshot.recurrenceRule ?? null,
      };
    });
  }, [
    taskId,
    taskSnapshot?.name,
    taskSnapshot?.dueDate,
    taskSnapshot?.dueTimeMinutes,
    taskSnapshot?.dueDurationMinutes,
    taskSnapshot?.dueTimeZone,
    taskSnapshot?.recurrenceRule,
    isDateMenuOpen,
    syncExternalTaskName,
  ]);

  useEffect(() => {
    if (clipboardNoticeTimerRef.current !== null) {
      window.clearTimeout(clipboardNoticeTimerRef.current);
      clipboardNoticeTimerRef.current = null;
    }
    setShowClipboardNotice(false);
    setLastSavedAt(null);

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    if (!taskId) {
      isReadyRef.current = false;
      hydratedTaskIdRef.current = null;
      detailsUserModifiedRef.current = false;
      setIsDetailsBodyLoading(false);
      setTask(null);
      savedDetailsRef.current = "";
      detailsRef.current = "";
      isLargeContentRef.current = false;
      taskNameRef.current = "";
      syncedTitleRef.current = "";
      previousTextRef.current = "";
      taskIdRef.current = null;
      saveStatusRef.current = "idle";
      setSaveStatus("idle");
      if (clipboardNoticeTimerRef.current !== null) {
        window.clearTimeout(clipboardNoticeTimerRef.current);
        clipboardNoticeTimerRef.current = null;
      }
      setShowClipboardNotice(false);
      setLastSavedAt(null);
      closeFormatMenu();
      setLineControls([]);
      setAddBlockMenu(null);
      setSlashCommandMenu(null);
      setIsDateMenuOpen(false);
      setCanUndo(false);
      setCanRedo(false);
      historyRef.current = [];
      historyIndexRef.current = -1;
      return;
    }

    let cancelled = false;
    saveAbortRef.current = false;
    taskLoadHandlersRef.current?.closeFormatMenu();
    setLineControls([]);
    setAddBlockMenu(null);
    setSlashCommandMenu(null);
    setIsDateMenuOpen(false);

    const pendingLocal = localPendingByTaskRef.current.get(taskId);
    const cachedTask = taskDetailsCache.get(taskId);
    const snapshot = taskSnapshotRef.current;

    setIsDetailsBodyLoading(!cachedTask && Boolean(snapshot) && !pendingLocal);

    if (cachedTask) {
      taskLoadHandlersRef.current?.hydrateFromTaskRecord(cachedTask, pendingLocal);
    } else if (snapshot) {
      taskLoadHandlersRef.current?.hydrateFromTaskRecord(
        buildTaskDetailsFromSnapshot(taskId, snapshot),
        pendingLocal,
      );
    } else {
    isReadyRef.current = false;
    hydratedTaskIdRef.current = null;
      setTask(null);
    setSaveStatus("loading");
    saveStatusRef.current = "loading";
    }

    void fetchTaskById(taskId)
      .then((loadedTask) => {
        if (cancelled || taskIdRef.current !== taskId) return;

        setIsDetailsBodyLoading(false);

        if (!loadedTask) {
          if (!cachedTask && !snapshot) {
          setTask(null);
          savedDetailsRef.current = "";
          detailsRef.current = "";
          previousTextRef.current = "";
          setSaveStatus("error");
          }
          return;
        }

        const latestPendingLocal = localPendingByTaskRef.current.get(taskId);
        taskLoadHandlersRef.current?.hydrateFromTaskRecord(
          {
          ...loadedTask,
          dueDate: loadedTask.dueDate
            ? new Date(loadedTask.dueDate).toISOString()
            : null,
          },
          latestPendingLocal,
        );
        taskLoadHandlersRef.current?.onTaskHasDetailsKnown?.(
          loadedTask.id,
          taskDetailsHasContent(
            resolveTaskDetailsForLoad(
              latestPendingLocal?.details,
              normalizeDetails(loadedTask.details),
            ),
          ),
        );
      })
      .catch(() => {
        if (cancelled) return;
        setIsDetailsBodyLoading(false);
        if (!cachedTask && !snapshot) {
          isReadyRef.current = false;
          setSaveStatus("error");
        }
      });

    return () => {
      cancelled = true;
      saveAbortRef.current = true;
      saveQueuedRef.current = false;

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      const previousTaskId = taskIdRef.current;
      if (!previousTaskId) {
        isReadyRef.current = false;
        return;
      }

      const cleanupHandlers = taskLoadHandlersRef.current;
      const currentTask = taskStateRef.current;
      const snapshotForSwitch =
        cleanupHandlers?.captureTaskSnapshotForSwitch(previousTaskId) ?? {
          title: "",
          details: "",
        };
      const savedDetailsAtSwitch = savedDetailsRef.current;
      const taskNameAtSwitch = taskNameRef.current;

      if (currentTask || taskDetailsCache.has(previousTaskId)) {
        const existing = taskDetailsCache.get(previousTaskId);
        const detailsToCache =
          snapshotForSwitch.details !== savedDetailsAtSwitch
            ? snapshotForSwitch.details
            : savedDetailsAtSwitch;
        taskDetailsCache.set(previousTaskId, {
          id: previousTaskId,
          name: snapshotForSwitch.title.trim() || taskNameAtSwitch,
          completed: currentTask?.completed ?? existing?.completed ?? false,
          isNote: currentTask?.isNote ?? existing?.isNote ?? false,
          details: detailsToCache,
          dueDate: currentTask?.dueDate ?? existing?.dueDate ?? null,
          dueTimeMinutes:
            currentTask?.dueTimeMinutes ?? existing?.dueTimeMinutes ?? null,
          dueDurationMinutes:
            currentTask?.dueDurationMinutes ??
            existing?.dueDurationMinutes ??
            null,
          dueTimeZone: currentTask?.dueTimeZone ?? existing?.dueTimeZone ?? "UTC",
          recurrenceRule:
            currentTask?.recurrenceRule ?? existing?.recurrenceRule ?? null,
        });
      }

      isReadyRef.current = false;

      void (async () => {
        await cleanupHandlers?.waitForSaveIdle();

        const detailsToPersist = resolveTaskDetailsForSave(
          snapshotForSwitch.details,
          savedDetailsAtSwitch,
          { allowClear: detailsUserModifiedRef.current },
        );

        try {
          await cleanupHandlers?.persistTaskContent(
            previousTaskId,
            {
              title: snapshotForSwitch.title,
              details: detailsToPersist,
            },
            {
              details: savedDetailsAtSwitch,
              name: taskNameAtSwitch,
            },
          );
          } catch {
          if (detailsToPersist !== savedDetailsAtSwitch) {
              saveTaskDetailsKeepalive(previousTaskId, detailsToPersist);
          }
        }
      })();
    };
  }, [taskId]);

  useEffect(() => {
    function handlePageHide() {
      const currentTaskId = taskIdRef.current;
      if (!currentTaskId || !isReadyRef.current) return;

      const editorHtml = editorRef.current
        ? editorRef.current.innerHTML
        : detailsRef.current;
      const { title, details } = splitEditorContent(
        normalizeDetails(editorHtml),
      );
      const resolvedDetails = resolveTaskDetailsForSave(
        details,
        savedDetailsRef.current,
        { allowClear: detailsUserModifiedRef.current },
      );

      const detailsChanged = resolvedDetails !== savedDetailsRef.current;
      const titleChanged = Boolean(title) && title !== taskNameRef.current;

      if (!detailsChanged && !titleChanged) return;

      if (detailsChanged) {
        saveTaskDetailsKeepalive(currentTaskId, resolvedDetails);
      }

      if (titleChanged) {
        saveTaskNameKeepalive(currentTaskId, title);
      }
    }

    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }

      if (historyTimerRef.current !== null) {
        window.clearTimeout(historyTimerRef.current);
      }

      if (lineControlsTimerRef.current !== null) {
        window.clearTimeout(lineControlsTimerRef.current);
      }

      if (titleSyncTimerRef.current !== null) {
        window.clearTimeout(titleSyncTimerRef.current);
      }

      if (inputNormalizeFrameRef.current !== null) {
        window.cancelAnimationFrame(inputNormalizeFrameRef.current);
      }

      if (inputNormalizeTimerRef.current !== null) {
        window.clearTimeout(inputNormalizeTimerRef.current);
      }

      if (formatMenuTimerRef.current !== null) {
        window.clearTimeout(formatMenuTimerRef.current);
      }

      if (formatMenuRevealTimerRef.current !== null) {
        window.clearTimeout(formatMenuRevealTimerRef.current);
      }

      if (formatMenuRevealFrameRef.current !== null) {
        window.cancelAnimationFrame(formatMenuRevealFrameRef.current);
      }

      if (clipboardNoticeTimerRef.current !== null) {
        window.clearTimeout(clipboardNoticeTimerRef.current);
      }

      if (dateMenuCloseTimerRef.current !== null) {
        window.clearTimeout(dateMenuCloseTimerRef.current);
      }

      if (dateMenuHoverOpenTimerRef.current !== null) {
        window.clearTimeout(dateMenuHoverOpenTimerRef.current);
      }

      if (blockContextMenuHoverDismissTimerRef.current !== null) {
        window.clearTimeout(blockContextMenuHoverDismissTimerRef.current);
      }

      document.removeEventListener("pointermove", handleDragMove);
      document.removeEventListener("pointerup", handleDragEnd);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      const targetElement = target instanceof Element ? target : null;
      const editor = editorRef.current;

      if (
        targetElement?.closest(
          "[data-task-date-picker-root], [data-task-date-picker-menu], [data-task-time-menu]",
        )
      ) {
        return;
      }

      if (isFormatNativeColorPickerOpen()) {
        return;
      }

      if (targetElement?.closest("[data-format-custom-color-picker]")) {
        return;
      }

      // Toolbar dropdown menus (text color, highlight, …) are portaled to
      // document.body, so they are not inside `formatMenuRef`. Treating a click
      // on them as "outside" closed the toolbar and reverted the selection
      // before the swatch `click` could apply the color.
      if (targetElement?.closest("[data-format-toolbar-dropdown-portal]")) {
        return;
      }

      if (editor && editor.contains(target) && !event.shiftKey && !isMultiClickMouseEvent(event)) {
        savedFormatSelectionRef.current = null;
        savedFormatLineIdsRef.current = [];
        if (formatMenuTimerRef.current !== null) {
          window.clearTimeout(formatMenuTimerRef.current);
          formatMenuTimerRef.current = null;
        }
        closeFormatMenu();

        if (editorHasLiveExtendedTextSelection(editor)) {
          collapseEditorSelectionAtPoint(editor, event.clientX, event.clientY);
        }
      }

      if (formatMenuRef.current?.contains(target)) {
        return;
      }

      if (headerFormatControlsRef.current?.contains(target)) {
        return;
      }

      if (headerFormatActionsRef.current?.contains(target)) {
        return;
      }

      if (!editor?.contains(target)) {
        closeFormatMenu();
      }

      if (lineControlsRef.current?.contains(target)) {
        return;
      }

      if (addBlockMenuRef.current?.contains(target)) {
        return;
      }

      if (slashCommandMenuRef.current?.contains(target)) {
        return;
      }

      if (dateMenuRef.current?.contains(target)) {
        return;
      }

      if (dateButtonRef.current?.contains(target)) {
        return;
      }

      setAddBlockMenu(null);
      if (slashCommandMenuStateRef.current) {
        cancelSlashCommandRef.current();
      } else {
        setSlashCommandMenu(null);
      }
      if (dateMenuCloseTimerRef.current !== null) {
        window.clearTimeout(dateMenuCloseTimerRef.current);
        dateMenuCloseTimerRef.current = null;
      }
      setIsDateMenuOpen(false);
      scheduleLineControlsUpdate();

      if (!panelRef.current?.contains(target)) {
        requestSave("immediate");
      }
    }

    function handleSelectionChange() {
      const editor = editorRef.current;

      try {
      if (isRestoringEditorSelectionRef.current) {
        return;
      }

      if (isEditorPointerDownRef.current) {
        const pendingLine = pendingClickLineRef.current;
        if (
          editor &&
          pendingLine &&
          isEmptyEditableBodyLine(editor, pendingLine) &&
          editor.contains(pendingLine)
        ) {
        const selection = window.getSelection();
        if (
            selection?.isCollapsed &&
            !isCaretAtStartOfLine(pendingLine)
          ) {
            placeCaretInLine(pendingLine);
          }
        }
        if (editor) {
          clampEditorSelectionToTitleOrBody(editor);

          const liveRange = captureLiveEditorFormatSelection(editor);
          if (liveRange) {
            pointerDragSelectionRangeRef.current = liveRange;
            rememberFormatSelection(editor, liveRange);
          } else if (
            pointerDragSelectionRangeRef.current &&
            !editorPreferNativeDragSelectionRef.current
          ) {
            isRestoringEditorSelectionRef.current = true;
            try {
              restoreEditorSelectionRange(
                pointerDragSelectionRangeRef.current.cloneRange(),
              );
            } catch {
              pointerDragSelectionRangeRef.current = null;
            } finally {
              window.requestAnimationFrame(() => {
                isRestoringEditorSelectionRef.current = false;
              });
            }
          }
        }
        return;
      }

      if (!editor) return;

      const selection = window.getSelection();
      const selectionInEditor =
        Boolean(selection?.rangeCount) &&
        ((selection?.anchorNode != null &&
          editor.contains(selection.anchorNode)) ||
          (selection?.focusNode != null &&
            editor.contains(selection.focusNode)));

      const selectionLeftEditor =
        !selectionInEditor ||
        (selection?.anchorNode != null &&
          !editor.contains(selection.anchorNode)) ||
        (selection?.focusNode != null &&
          !editor.contains(selection.focusNode));

      if (
        !isEditorPointerDownRef.current &&
        !editorHasLiveExtendedTextSelection(editor) &&
        selectionLeftEditor
      ) {
        const savedRange = getRestorableSavedFormatRange(
          editor,
          savedFormatSelectionRef.current,
        );
        if (savedRange) {
          isRestoringEditorSelectionRef.current = true;
          try {
            restoreEditorSelectionRange(savedRange.cloneRange());
          } catch {
            savedFormatSelectionRef.current = null;
          } finally {
            window.requestAnimationFrame(() => {
              isRestoringEditorSelectionRef.current = false;
            });
          }
        }
      }

      if (selectionInEditor) {
        clampEditorSelectionToTitleOrBody(editor);

        if (!editorHasLiveExtendedTextSelection(editor)) {
          syncEditorLineEmptyState(editor);
        }

        const slashMenu = slashCommandMenuStateRef.current;
        if (slashMenu && editor) {
          const activeLine = getActiveLineElement(editor);
          const activeLineId = activeLine?.dataset.lineId;
          if (activeLineId && activeLineId !== slashMenu.lineId) {
            cancelSlashCommandRef.current();
          }
        }

        if (editorSelectionIsWithinTitleLine(editor)) {
          closeFormatMenu({ clearSavedSelection: true });
          syncHeaderTypographyFormattingVisibility();
          scheduleLineControlsUpdate();
          return;
        }

        if (!fontSizeSliderDragActiveRef.current) {
          const liveRange = captureLiveEditorFormatSelection(editor);
          if (liveRange) {
            rememberFormatSelection(editor, liveRange);
          }

          syncFormatMenuSelectionState();
        }
      }

      if (dragStateRef.current) {
        cancelPendingFormatMenuReveal();
        if (formatMenuVisibleRef.current) {
          closeFormatMenu({ clearSavedSelection: false });
        }
      } else if (
        !(
          formatMenuVisibleRef.current &&
          formatMenuAnchorPositionLockedRef.current
        ) &&
        !formatMenuRef.current?.contains(document.activeElement)
      ) {
        if (formatMenuTimerRef.current !== null) {
          window.clearTimeout(formatMenuTimerRef.current);
        }

        const shouldShowFormatMenuImmediately =
          !isEditorPointerDownRef.current &&
          editorHasLiveExtendedTextSelection(editor);

        if (shouldShowFormatMenuImmediately) {
          formatMenuTimerRef.current = null;
          scheduleFormatMenuReveal();
        } else {
        formatMenuTimerRef.current = window.setTimeout(() => {
          formatMenuTimerRef.current = null;
            scheduleFormatMenuReveal();
        }, FORMAT_MENU_DEBOUNCE_MS);
        }
      }

      scheduleLineControlsUpdate();
      } finally {
        syncEditorSelectionHighlights();
      }
    }

    document.addEventListener("mousedown", handleClickOutside, true);
    document.addEventListener("selectionchange", handleSelectionChange);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside, true);
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [
    cancelPendingFormatMenuReveal,
    closeFormatMenu,
    rememberFormatSelection,
    requestSave,
    scheduleFormatMenuReveal,
    scheduleLineControlsUpdate,
    syncEditorSelectionHighlights,
    syncFormatMenuSelectionState,
  ]);

  useLayoutEffect(() => {
    if (!formatMenu || !formatMenuRef.current) return;

    const rect = formatMenuRef.current.getBoundingClientRect();
    const clampBounds = isModalLayout
      ? getModalFormatMenuClampBounds(panelRef.current) ??
        getDefaultFormatMenuClampBounds()
      : getDefaultFormatMenuClampBounds();
    // The toolbar must not move when a submenu opens on hover; the submenu
    // picks its own side (see `FormatToolbarDropdownShell`) instead.
    const clamped = clampFormatMenuPosition(
      formatMenu,
      rect.width,
      rect.height,
      clampBounds,
    );

    if (
      clamped.x !== formatMenu.x ||
      clamped.y !== formatMenu.y ||
      clamped.placement !== formatMenu.placement
    ) {
      setFormatMenu(clamped);
    }
  }, [formatMenu, isModalLayout, showLinkMenu]);

  useEffect(() => {
    if (!formatMenu) return;

    const editor = editorRef.current;
    const reposition = () => {
      if (
        formatMenuAnchorPositionLockedRef.current ||
        formatMenuPointerInsideRef.current
      ) {
        return;
      }
      updateFormatMenu({ force: true });
    };

    editor?.addEventListener("scroll", reposition, { passive: true });
    window.addEventListener("scroll", reposition, { passive: true });
    window.addEventListener("resize", reposition, { passive: true });

    return () => {
      editor?.removeEventListener("scroll", reposition);
      window.removeEventListener("scroll", reposition);
      window.removeEventListener("resize", reposition);
    };
  }, [formatMenu, updateFormatMenu]);

  const hasTaskForEditor = Boolean(task);
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    function handleBeforeInput(event: InputEvent) {
      if (!editor) return;
      const pending = getPendingTypingFormat(editor);
      if (!pending) return;

      if (event.inputType !== "insertText" || !event.data || event.isComposing) {
        return;
      }

      // Apply the chosen format at the caret, then insert the typed text so it
      // picks the format up (the browser's own typing style may have been reset).
      event.preventDefault();
      pendingTypingFormats.delete(editor);

      document.execCommand("styleWithCSS", false, "true");
      for (const command of ["bold", "italic", "underline"] as const) {
        if (pending[command] !== document.queryCommandState(command)) {
          document.execCommand(command, false);
        }
      }
      document.execCommand("insertText", false, event.data);
    }

    function handleImageDeleteBeforeInput(event: InputEvent) {
      if (!editor) return;
      if (
        event.inputType !== "deleteContentBackward" &&
        event.inputType !== "deleteContentForward"
      ) {
        return;
      }
      if (imageDeleteConfirmRef.current) {
        event.preventDefault();
        return;
      }

      if (
        event.inputType === "deleteContentBackward" &&
        tryPlaceCaretAfterImageFromLineBelowOnBackspace(editor)
      ) {
        event.preventDefault();
        return;
      }

      const wrappers =
        event.inputType === "deleteContentBackward"
          ? getImageWrappersForBackspaceDelete(editor)
          : getImageWrappersForDeleteKeyDelete(editor);
      if (wrappers.length === 0) {
        if (editorSelectionHasTextForNativeDeletion(editor)) {
          return;
        }
        return;
      }

      event.preventDefault();
      openImageDeleteConfirmRef.current(wrappers);
    }

    editor.addEventListener("beforeinput", handleBeforeInput);
    editor.addEventListener("beforeinput", handleImageDeleteBeforeInput);
    return () => {
      editor.removeEventListener("beforeinput", handleBeforeInput);
      editor.removeEventListener("beforeinput", handleImageDeleteBeforeInput);
    };
  }, [hasTaskForEditor, taskId]);

  // After a font size / heading change the lines glide into place (FLIP); the
  // fixed-position selection highlight and line controls must be re-measured
  // once they have settled.
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    function handleFlipEnd() {
      updateLineControls();
      syncEditorSelectionHighlights();
    }

    editor.addEventListener(DETAIL_LINES_FLIP_END_EVENT, handleFlipEnd);
    return () =>
      editor.removeEventListener(DETAIL_LINES_FLIP_END_EVENT, handleFlipEnd);
  }, [hasTaskForEditor, syncEditorSelectionHighlights, taskId, updateLineControls]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (!taskIdRef.current || !panelRef.current) return;

      const target = event.target as Node | null;
      const inTaskDatePicker =
        target instanceof Element &&
        Boolean(
          target.closest(
            "[data-task-date-picker-menu], [data-task-date-picker-root], [data-task-time-menu]",
          ),
        );
      if (
        !target ||
        (!panelRef.current.contains(target) && !inTaskDatePicker)
      ) {
        return;
      }

      if (
        target instanceof HTMLElement &&
        target.matches("input[data-subtask-edit-input]")
      ) {
        return;
      }

      if (
        target instanceof HTMLElement &&
        (target.closest("[data-template-options-drawer]") ||
          target.closest("[data-template-color-popover]"))
      ) {
        return;
      }

      if (!(event.metaKey || event.ctrlKey)) return;

      const key = event.key.toLowerCase();

      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        handleUndo();
        return;
      }

      if (key === "y") {
        event.preventDefault();
        handleRedo();
        return;
      }

      if (key === "z" && event.shiftKey) {
        event.preventDefault();
        handleRedo();
        return;
      }

      if (key === "k") {
        const editor = editorRef.current;
        const isEditorTarget =
          target === editor ||
          (editor instanceof HTMLElement && editor.contains(target));
        if (!isEditorTarget) return;

        event.preventDefault();

        if (event.altKey) {
          toggleLinkFromEditorShortcut();
          return;
        }

        openLinkMenu();
        return;
      }
    }

    document.addEventListener("keydown", handleShortcut, true);
    return () => document.removeEventListener("keydown", handleShortcut, true);
  }, [handleUndo, handleRedo, openLinkMenu, toggleLinkFromEditorShortcut]);

  function updateSlashCommandMenu() {
    const editor = editorRef.current;
    if (!editor) {
      setSlashCommandMenu(null);
      return;
    }

    const activeLine = getActiveLineElement(editor);
    if (
      !activeLine ||
      isTitleLine(editor, activeLine) ||
      isCodeLine(activeLine) ||
      activeLine.querySelector(".detail-image-wrapper")
    ) {
      setSlashCommandMenu(null);
      return;
    }

    const lineId = activeLine.dataset.lineId;
    if (!lineId) {
      setSlashCommandMenu(null);
      return;
    }

    const parsed = parseSlashCommand(getLinePlainText(activeLine));
    if (!parsed) {
      setSlashCommandMenu((current) => {
        if (
          current?.fromContextMenu &&
          current.lineId === lineId &&
          isDetailLineEmpty(activeLine)
        ) {
          const position = getSlashCommandMenuPosition(activeLine);
          return {
            ...current,
            top: position.top,
            left: position.left,
          };
        }

        return null;
      });
      return;
    }

    const filtered = getSlashCommandOptions(parsed.query);
    if (filtered.length === 0) {
      setSlashCommandMenu(null);
      return;
    }

    const position = getSlashCommandMenuPosition(activeLine);
    setSlashCommandMenu((current) => ({
      top: position.top,
      left: position.left,
      lineId,
      query: parsed.query,
      selectedIndex:
        current?.lineId === lineId && current.query === parsed.query
          ? Math.min(current.selectedIndex, filtered.length - 1)
          : 0,
    }));
  }

  function clearBlockContextMenuHoverDismissTimer() {
    if (blockContextMenuHoverDismissTimerRef.current !== null) {
      window.clearTimeout(blockContextMenuHoverDismissTimerRef.current);
      blockContextMenuHoverDismissTimerRef.current = null;
    }
  }

  function scheduleBlockContextMenuHoverDismiss() {
    clearBlockContextMenuHoverDismissTimer();
    blockContextMenuHoverDismissTimerRef.current = window.setTimeout(() => {
      blockContextMenuHoverDismissTimerRef.current = null;
      setAddBlockMenu(null);
      if (slashCommandMenuStateRef.current?.fromContextMenu) {
        setSlashCommandMenu(null);
      }
      updateLineControls();
    }, 140);
  }

  function openBlockContextMenuFromPlus(
    line: HTMLElement,
    anchor: DOMRect | { top: number; left: number },
    options?: { focusLine?: boolean },
  ) {
    const editor = editorRef.current;
    if (!editor) return;

    const lineId = line.dataset.lineId;
    if (!lineId) return;

    clearBlockContextMenuHoverDismissTimer();
    activeLineControlsRef.current = line;

    const position =
      anchor instanceof DOMRect
        ? { top: anchor.bottom + 4, left: anchor.left }
        : anchor;

    const preferSlashMenu =
      isBodyPlaceholderLine(line) || isEmptyEditableBodyLine(editor, line);

    if (preferSlashMenu) {
      setAddBlockMenu(null);
      if (options?.focusLine) {
        focusDetailLine(editor, line);
      }
      setSlashCommandMenu({
        top: position.top,
        left: position.left,
        lineId,
        query: "",
        selectedIndex: 0,
        fromContextMenu: true,
      });
      return;
    }

    if (slashCommandMenuStateRef.current) {
      cancelSlashCommandRef.current();
    } else {
      setSlashCommandMenu(null);
    }
    if (options?.focusLine) {
      requestAnimationFrame(() => {
        editor.focus();
      });
    }
    setAddBlockMenu({
      top: position.top,
      left: position.left,
      selectedIndex: 0,
    });
  }

  function openSlashCommandMenuForLine(line: HTMLElement) {
    openBlockContextMenuFromPlus(line, getSlashCommandMenuPosition(line), {
      focusLine: true,
    });
  }

  function handlePlusHover(
    event: React.MouseEvent<HTMLButtonElement>,
    lineId: string,
  ) {
    const editor = editorRef.current;
    if (!editor) return;

    const line = getLineById(editor, lineId);
    if (!line) return;

    const slashMenu = slashCommandMenuStateRef.current;
    if (slashMenu?.fromContextMenu && slashMenu.lineId === lineId) {
      clearBlockContextMenuHoverDismissTimer();
      return;
    }

    openBlockContextMenuFromPlus(
      line,
      event.currentTarget.getBoundingClientRect(),
    );
    updateLineControls();
  }

  function handlePlusHoverLeave() {
    scheduleBlockContextMenuHoverDismiss();
  }

  const cancelSlashCommand = useCallback(() => {
    const editor = editorRef.current;
    const menu = slashCommandMenuStateRef.current;

    if (editor && menu && !menu.fromContextMenu) {
      const line = getLineById(editor, menu.lineId);
      if (line && lineHasSlashCommand(line)) {
        clearSlashCommandText(line);
        placeCaretInLine(line);
        syncEditorContent();
        syncEditorLineEmptyState(editor);
        scheduleAutoSave();
        updateLineControls();
      }
    }

    setSlashCommandMenu(null);
  }, [
    scheduleAutoSave,
    syncEditorContent,
    syncEditorLineEmptyState,
    updateLineControls,
  ]);

  cancelSlashCommandRef.current = cancelSlashCommand;

  function handleApplySlashCommand(type: LineBlockType) {
    const editor = editorRef.current;
    if (!editor) return;

    const line = slashCommandMenu
      ? getLineById(editor, slashCommandMenu.lineId)
      : getActiveLineElement(editor);
    if (!line || isTitleLine(editor, line)) return;

    editor.focus();

    if (lineHasSlashCommand(line)) {
      clearSlashCommandText(line);

      const selection = window.getSelection();
      if (selection) {
        const range = document.createRange();
        range.selectNodeContents(line);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }

    applyBlockTypeToSelection(editor, type);
    setSlashCommandMenu(null);
    syncEditorContent();
    syncEditorLineEmptyState(editor);
    recordHistorySnapshot(blockTypeHistoryLabel(type));
    scheduleAutoSave();
    updateLineControls();
    scheduleEditorHeightSync();
  }

  function handleApplySlashLink() {
    const editor = editorRef.current;
    if (!editor) return;

    const line = slashCommandMenu
      ? getLineById(editor, slashCommandMenu.lineId)
      : getActiveLineElement(editor);
    if (!line || isTitleLine(editor, line) || isCodeLine(line)) return;

    editor.focus();

    if (lineHasSlashCommand(line)) {
      clearSlashCommandText(line);
    }

    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(line);
      if (!getLinePlainText(line)) {
        range.collapse(true);
      }
      selection.removeAllRanges();
      selection.addRange(range);
      savedLinkSelectionRef.current = range.cloneRange();
    }

    const state = getLinkEditorState(editor, selection);
    setLinkText(state.text);
    setLinkUrl(state.url);
    setLinkHasExisting(state.hasExistingLink);
    showLinkMenuRef.current = true;
    setShowLinkMenu(true);
    closeFormatDropdowns();
    setSlashCommandMenu(null);

    const lineRect = line.getBoundingClientRect();
    setFormatMenu({
      x: lineRect.left + lineRect.width / 2,
      y: lineRect.top - FORMAT_MENU_ABOVE_SELECTION_GAP,
      alignLeft: false,
      placement: "above",
      anchorBottom: lineRect.bottom,
    });

    syncEditorLineEmptyState(editor);

    requestAnimationFrame(() => {
      linkUrlInputRef.current?.focus();
      linkUrlInputRef.current?.select();
    });
  }

  function handleApplySlashCommandOption(option: SlashCommandOption) {
    if (option.kind === "link") {
      handleApplySlashLink();
      return;
    }

    handleApplySlashCommand(option.type);
  }

  function handleEditorInput(event: React.FormEvent<HTMLDivElement>) {
    if (editorRef.current) {
      const nativeEvent = event.nativeEvent as InputEvent;
      logEditorEnterDebug("input event (native edit)", editorRef.current, {
        inputType: nativeEvent.inputType,
        data: nativeEvent.data,
        isComposing: nativeEvent.isComposing,
      });
    }
    if (editorRef.current && isReadyRef.current) {
      detailsUserModifiedRef.current = true;
      detailsRef.current = readEditorContent();
      rememberPendingLocalSave();
    }

    scheduleEditorHeightSync({ scrollActiveLineIntoView: true });
    scheduleInputNormalization();
    updateSlashCommandMenu();
  }

  async function insertImagesFromFiles(
    files: File[],
    referenceLine?: HTMLElement | null,
    options?: { fromClipboard?: boolean },
  ) {
    const editor = editorRef.current;
    const currentTaskId = taskIdRef.current;

    if (!editor || files.length === 0 || !currentTaskId) return;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    try {
      markSavePending();
      await waitForSaveIdle();

      const sources = await uploadImageFiles(currentTaskId, files);

      if (taskIdRef.current !== currentTaskId || !editorRef.current) {
        return;
      }

      await insertImagesIntoEditor(editor, sources, referenceLine, {
        fromClipboard: options?.fromClipboard,
        displayNames: files.map((file) => file.name),
      });
      syncEditorContent();
      recordHistorySnapshot(
        options?.fromClipboard ? "Paste image" : "Insert image",
      );
      if (options?.fromClipboard) {
        showClipboardSaveNotice();
      }
      requestSave("immediate");
      updateLineControls();
      scheduleEditorHeightSync();
    } catch (error) {
      rememberPendingLocalSave();
      saveStatusRef.current = "error";
      setSaveStatus("error");
      setSaveErrorMessage(
        error instanceof Error && error.message.includes("too large")
          ? "Image is too large (max 8 MB)."
          : "Image upload failed.",
      );
      scheduleAutoSave();
    }
  }

  async function insertPdfsFromFiles(
    files: File[],
    referenceLine?: HTMLElement | null,
  ) {
    const editor = editorRef.current;
    const currentTaskId = taskIdRef.current;

    if (!editor || files.length === 0 || !currentTaskId) return;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    try {
      markSavePending();
      await waitForSaveIdle();

      const attachments = await uploadPdfFiles(currentTaskId, files);

      if (taskIdRef.current !== currentTaskId || !editorRef.current) {
        return;
      }

      await insertPdfAttachmentsIntoEditor(editor, attachments, referenceLine);
      syncEditorContent();
      recordHistorySnapshot("Insert PDF");
      requestSave("immediate");
      updateLineControls();
      scheduleEditorHeightSync();
    } catch (error) {
      rememberPendingLocalSave();
      saveStatusRef.current = "error";
      setSaveStatus("error");
      setSaveErrorMessage(
        error instanceof Error && error.message.includes("too large")
          ? "PDF is too large (max 25 MB)."
          : "PDF upload failed.",
      );
      scheduleAutoSave();
    }
  }

  function writeEditorSelectionToClipboard(
    event: React.ClipboardEvent<HTMLDivElement>,
  ) {
    const editor = editorRef.current;
    if (!editor) return false;

    const selection = window.getSelection();
    if (!selection?.rangeCount) return false;

    const range = selection.getRangeAt(0);
    if (range.collapsed || !editor.contains(range.commonAncestorContainer)) {
      return false;
    }

    const payload = serializeEditorSelectionForClipboard(editor, range);
    if (!payload) return false;

    event.preventDefault();
    event.clipboardData.setData("text/plain", payload.plainText);
    event.clipboardData.setData("text/html", payload.html);
    for (const file of payload.imageFiles ?? []) {
      try {
        event.clipboardData.items.add(file);
      } catch {
        // Some browsers reject multiple clipboard items on copy.
      }
    }
    return true;
  }

  function handleEditorCopy(event: React.ClipboardEvent<HTMLDivElement>) {
    writeEditorSelectionToClipboard(event);
  }

  function resolveEmptyLineCutTarget(editor: HTMLElement): HTMLElement | null {
    const selection = window.getSelection();
    if (!selection?.isCollapsed) return null;

    const activeLine = getActiveLineElement(editor);
    if (activeLine && isEmptyEditableBodyLine(editor, activeLine)) {
      return activeLine;
    }

    if (
      isMouseOverEditorRef.current &&
      hoveredLineRef.current &&
      editor.contains(hoveredLineRef.current) &&
      isEmptyEditableBodyLine(editor, hoveredLineRef.current)
    ) {
      return hoveredLineRef.current;
    }

    return null;
  }

  function handleEditorCut(event: React.ClipboardEvent<HTMLDivElement>) {
    const editor = editorRef.current;
    if (!editor) return;

    if (writeEditorSelectionToClipboard(event)) {
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;

      selection.getRangeAt(0).deleteContents();
      syncEditorLineEmptyState(editor);
      syncEditorContent();
      recordHistorySnapshot("Cut");
      scheduleAutoSave();
      updateLineControls();
      return;
    }

    const cutLine = resolveEmptyLineCutTarget(editor);
    if (!cutLine) return;

    event.preventDefault();
    if (!removeEmptyEditableBodyLineOnCut(editor, cutLine)) return;

    syncEditorLineEmptyState(editor);
    syncEditorContent();
    recordHistorySnapshot("Delete line");
    scheduleAutoSave();
    updateLineControls();
    scheduleEditorHeightSync();
  }

  function handleEditorPaste(event: React.ClipboardEvent<HTMLDivElement>) {
    const editor = editorRef.current;
    if (!editor) return;

    const savedPasteRange = captureEditorSelectionRange(editor);
    const activeLine = getActiveLineElement(editor);
    let plainText = event.clipboardData.getData("text/plain");
    const html = event.clipboardData.getData("text/html");

    if (plainText) {
      const clamped = clampPastePlainText(plainText);
      plainText = clamped.text;
      if (clamped.truncated) {
        showClipboardSaveNotice("Paste truncated to 512 KB");
      }
    }

    if (isTitleLine(editor, activeLine)) {
      event.preventDefault();
      if (!plainText && html) {
        const temp = document.createElement("div");
        temp.innerHTML = sanitizePastedHtml(html);
        plainText = temp.textContent ?? "";
      }
      if (!plainText) return;

      editor.focus();
      if (savedPasteRange) {
        restoreEditorSelectionRange(savedPasteRange);
      }
      insertTitleLinePaste(editor, plainText);
      requestAnimationFrame(() => {
        finalizePasteEditorState();
      });
      return;
    }

    if (isCodeLine(activeLine)) {
      event.preventDefault();
      if (!plainText) return;

      editor.focus();
      if (savedPasteRange) {
        restoreEditorSelectionRange(savedPasteRange);
      }
      document.execCommand("insertText", false, plainText);
      requestAnimationFrame(() => {
        finalizePasteEditorState();
      });
      return;
    }

    const htmlIsDetailLinesClipboard = isDetailLinesClipboardHtml(html);
    const hasPasteHtml = Boolean(html.trim());
    const hasPasteText = Boolean(plainText.trim());
    const preferFullHtmlPaste =
      htmlIsDetailLinesClipboard || (hasPasteHtml && hasPasteText);

    const clipboardData = event.clipboardData;
    const clipboardLooksLikeStandaloneImage =
      !preferFullHtmlPaste &&
      (hasImageFilesInDataTransfer(clipboardData) ||
        (/<img\b/i.test(html) && !hasPasteText));

    if (clipboardLooksLikeStandaloneImage) {
      event.preventDefault();
      void (async () => {
        const imageFiles = await getClipboardImageFiles(clipboardData);
        if (imageFiles.length === 0) return;
        await insertImagesFromFiles(imageFiles, activeLine, {
          fromClipboard: true,
        });
      })();
      return;
    }

    if (html.trim()) {
      event.preventDefault();
    }

    const htmlHasListStructure = /<(ul|ol)\b/i.test(html);
    const htmlHasExternalRich =
      Boolean(html) && pastedHtmlHasExternalRichContent(html);
    const htmlHasClipboardTextColor =
      Boolean(html) && pastedClipboardHtmlHasTextColor(html);
    const htmlHasFormatting =
      Boolean(html) &&
      (pastedHtmlHasFormatting(html) ||
        htmlHasExternalRich ||
        htmlHasClipboardTextColor);

    logEditorPasteDebug("paste-clipboard-snapshot", {
      hasPasteHtml,
      hasPasteText,
      htmlHasClipboardTextColor,
      htmlHasExternalRich,
      htmlHasFormatting,
      htmlHasListStructure,
      htmlIsDetailLinesClipboard,
      isTitleLine: isTitleLine(editor, activeLine),
      isCodeLine: isCodeLine(activeLine),
    });

    if (htmlIsDetailLinesClipboard && hasPasteHtml) {
      event.preventDefault();
      const currentTaskId = taskIdRef.current;

      void (async () => {
        let htmlToPaste = html;

        if (currentTaskId && html.includes("<img")) {
          try {
            saveStatusRef.current = "pending";
            setSaveStatus("pending");
            htmlToPaste = await uploadEmbeddedImagesInHtml(html, currentTaskId);
          } catch {
            htmlToPaste = html;
          }
        }

        const currentEditor = editorRef.current;
        if (!currentEditor || taskIdRef.current !== currentTaskId) return;

        currentEditor.focus();
        if (
          savedPasteRange &&
          currentEditor.contains(savedPasteRange.commonAncestorContainer)
        ) {
          restoreEditorSelectionRange(savedPasteRange);
        }

        if (
          !insertHtmlAtSelection(
            currentEditor,
            htmlToPaste,
            undefined,
            savedPasteRange,
            plainText || null,
          )
        ) {
          if (plainText) {
            if (savedPasteRange) {
              restoreEditorSelectionRange(savedPasteRange);
            }
            document.execCommand("insertText", false, plainText);
          }
        }

        requestAnimationFrame(() => {
          finalizePasteEditorState();
        });
      })();
      return;
    }

    if (
      plainText &&
      shouldPreferPlainTextPaste(plainText, html) &&
      !htmlHasListStructure &&
      !htmlHasFormatting &&
      !htmlIsDetailLinesClipboard
    ) {
      if (htmlHasExternalRich || htmlHasClipboardTextColor) {
        logEditorPasteDebug("plain-text-route-despite-rich-html", {
          htmlLength: html.length,
          plainTextLength: plainText.length,
          shouldPreferPlainTextPaste: shouldPreferPlainTextPaste(plainText, html),
          htmlHasListStructure,
          htmlHasFormatting,
          htmlHasClipboardTextColor,
        });
      }

      if (!insertPlainTextAtSelection(editor, plainText, savedPasteRange)) {
        editor.focus();
        if (savedPasteRange) {
          restoreEditorSelectionRange(savedPasteRange);
        }
        document.execCommand("insertText", false, plainText);
      }
      requestAnimationFrame(() => {
        finalizePasteEditorState();
      });
      return;
    }

    if (html && htmlHasFormatting) {
      logEditorPasteDebug("route-html-formatting", {
        htmlLength: html.length,
        plainTextLength: plainText?.length ?? 0,
        htmlHasClipboardTextColor,
      });

      const currentTaskId = taskIdRef.current;

      void (async () => {
        let htmlToPaste = html;

        if (currentTaskId && html.includes("<img")) {
          try {
            saveStatusRef.current = "pending";
            setSaveStatus("pending");
            htmlToPaste = await uploadEmbeddedImagesInHtml(html, currentTaskId);
          } catch {
            htmlToPaste = html;
          }
        }

        const currentEditor = editorRef.current;
        if (!currentEditor || taskIdRef.current !== currentTaskId) return;

        currentEditor.focus();
        if (
          savedPasteRange &&
          currentEditor.contains(savedPasteRange.commonAncestorContainer)
        ) {
          restoreEditorSelectionRange(savedPasteRange);
        }

        if (
          !insertHtmlAtSelection(
            currentEditor,
            htmlToPaste,
            undefined,
            savedPasteRange,
            plainText || null,
          )
        ) {
          if (plainText) {
            if (savedPasteRange) {
              restoreEditorSelectionRange(savedPasteRange);
            }
            document.execCommand("insertText", false, plainText);
          }
        }

        requestAnimationFrame(() => {
          finalizePasteEditorState();
        });
      })();
      return;
    }

    if (html && plainText) {
      if (
        !insertHtmlAtSelection(
          editor,
          html,
          undefined,
          savedPasteRange,
          plainText,
        )
      ) {
        editor.focus();
        if (savedPasteRange) {
          restoreEditorSelectionRange(savedPasteRange);
        }
        document.execCommand("insertText", false, plainText);
      }

      requestAnimationFrame(() => {
        finalizePasteEditorState();
      });
      return;
    }

    if (plainText) {
      event.preventDefault();
      if (!insertPlainTextAtSelection(editor, plainText, savedPasteRange)) {
        editor.focus();
        if (savedPasteRange) {
          restoreEditorSelectionRange(savedPasteRange);
        }
        document.execCommand("insertText", false, plainText);
      }
      requestAnimationFrame(() => {
        finalizePasteEditorState();
      });
      return;
    }

    requestAnimationFrame(() => {
      finalizePasteEditorState();
    });
  }

  function handleEditorDragEnter(event: React.DragEvent<HTMLDivElement>) {
    const dropKind = getEditorDropFileKind(event.dataTransfer);
    if (!dropKind) return;

    event.preventDefault();
    editorFileDropDepthRef.current += 1;
    setEditorDropKind(dropKind);
  }

  function handleEditorDragOver(event: React.DragEvent<HTMLDivElement>) {
    const dropKind = getEditorDropFileKind(event.dataTransfer);
    if (!dropKind) return;

    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setEditorDropKind(dropKind);
  }

  function handleEditorDragLeave(event: React.DragEvent<HTMLDivElement>) {
    const relatedTarget = event.relatedTarget as Node | null;
    if (relatedTarget && event.currentTarget.contains(relatedTarget)) return;

    editorFileDropDepthRef.current -= 1;
    if (editorFileDropDepthRef.current <= 0) {
      editorFileDropDepthRef.current = 0;
      setEditorDropKind(null);
    }
  }

  function handleEditorDrop(event: React.DragEvent<HTMLDivElement>) {
    editorFileDropDepthRef.current = 0;
    setEditorDropKind(null);

    const imageFiles = getImageFilesFromDataTransfer(event.dataTransfer);
    const pdfFiles = getPdfFilesFromDataTransfer(event.dataTransfer);
    if (imageFiles.length === 0 && pdfFiles.length === 0) return;

    event.preventDefault();

    const editor = editorRef.current;
    if (!editor) return;

    const targetLine = getLineElementAtPoint(editor, event.clientY);
    if (imageFiles.length > 0) {
      void insertImagesFromFiles(imageFiles, targetLine);
    }
    if (pdfFiles.length > 0) {
      void insertPdfsFromFiles(pdfFiles, targetLine);
    }
  }

  function handleEditorBlur(event: React.FocusEvent<HTMLDivElement>) {
    const nextTarget = event.relatedTarget;
    if (
      nextTarget instanceof Node &&
      (lineControlsRef.current?.contains(nextTarget) ||
        addBlockMenuRef.current?.contains(nextTarget) ||
        formatMenuRef.current?.contains(nextTarget) ||
        headerFormatControlsRef.current?.contains(nextTarget))
    ) {
      return;
    }

    const editor = editorRef.current;
    if (editor) {
      if (!editorHasLiveExtendedTextSelection(editor)) {
        syncEditorLineEmptyState(editor);
      }
    }

    if (inputNormalizeTimerRef.current !== null) {
      window.clearTimeout(inputNormalizeTimerRef.current);
      inputNormalizeTimerRef.current = null;
    }

    if (inputNormalizeFrameRef.current !== null) {
      window.cancelAnimationFrame(inputNormalizeFrameRef.current);
      inputNormalizeFrameRef.current = null;
    }

    if (!editor || !editorHasLiveExtendedTextSelection(editor)) {
    runEditorNormalization("full");
    }

    flushHistorySnapshot();
    requestSave("immediate");
    scheduleLineControlsUpdate();
  }

  function handleEditorWrapperMouseMove(
    event: React.MouseEvent<HTMLDivElement>,
  ) {
    const editor = editorRef.current;
    if (!editor || dragStateRef.current) return;

    if (!isEditorPointerDownRef.current) {
    ensureBlockLines(editor);
    }

    const line = getLineElementAtPoint(editor, event.clientY);
    const previousHoveredLine = hoveredLineRef.current;
    if (line !== previousHoveredLine) {
      lineControlsFollowCaretRef.current = false;
    }
    hoveredLineRef.current = line;
    pointerInGutterRef.current = isPointerInLineControlsGutter(
      event.clientX,
      editor,
    );
    if (!shouldDeferEditorStructureSync(editor)) {
      if (line !== previousHoveredLine) {
        syncEditorLineEmptyState(editor);
      } else {
        syncEditorBodyPlaceholderVisibility(editor, { hoveredLine: line });
      }
      updateLineControls();
    }
  }

  function handleEditorWrapperMouseEnter(
    event: React.MouseEvent<HTMLDivElement>,
  ) {
    isMouseOverEditorRef.current = true;
    lineControlsFollowCaretRef.current = false;

    const editor = editorRef.current;
    if (!editor || dragStateRef.current) return;

    hoveredLineRef.current = getLineElementAtPoint(editor, event.clientY);
    pointerInGutterRef.current = isPointerInLineControlsGutter(
      event.clientX,
      editor,
    );
    if (!shouldDeferEditorStructureSync(editor)) {
      syncEditorLineEmptyState(editor);
      updateLineControls();
    }
  }

  function handleEditorWrapperMouseLeave(
    event: React.MouseEvent<HTMLDivElement>,
  ) {
    const relatedTarget = event.relatedTarget;
    if (
      relatedTarget instanceof Node &&
      (lineControlsRef.current?.contains(relatedTarget) ||
        addBlockMenuRef.current?.contains(relatedTarget) ||
        slashCommandMenuRef.current?.contains(relatedTarget))
    ) {
      return;
    }

    isMouseOverEditorRef.current = false;
    hoveredLineRef.current = null;
    pointerInGutterRef.current = false;
    const editor = editorRef.current;
    if (editor) {
      syncEditorLineEmptyState(editor);
    }
    updateLineControls();
  }

  function handleEditorFocus() {
    const editor = editorRef.current;
    const activeLine = editor ? getActiveLineElement(editor) : null;

    if (
      editor &&
      activeLine &&
      shouldPlaceCaretAtLineStart(editor, activeLine) &&
      !isEditorPointerDownRef.current
    ) {
      focusDetailLine(editor, activeLine);
    }

    if (editor && !shouldDeferEditorStructureSync(editor)) {
      syncEditorLineEmptyState(editor);
    }

    if (task?.isNote) {
      syncFormatMenuFontState();
    }

    updateLineControls();
  }

  function handleEditorDragStart(event: React.DragEvent<HTMLDivElement>) {
    // Prevent the browser from drag-moving selected contenteditable text.
    event.preventDefault();
  }

  function handleEditorMouseDown(event: React.MouseEvent<HTMLDivElement>) {
    lineControlsFollowCaretRef.current = false;
    const editor = editorRef.current;
    if (!editor) return;

    if (isDetailImageControlPointerTarget(event.target)) {
      return;
    }

    const pdfWrapper = resolvePdfAttachmentWrapper(event.target, editor);
    if (pdfWrapper && editor.contains(pdfWrapper)) {
      // Always prevent contenteditable caret/selection on the PDF preview so
      // it stays a click target after the modal closes.
      event.preventDefault();
      window.getSelection()?.removeAllRanges();
      if (event.metaKey || event.ctrlKey) {
        const fileLink = pdfWrapper.querySelector("a.detail-file-attachment");
        if (fileLink instanceof HTMLAnchorElement && fileLink.href) {
          event.stopPropagation();
          window.open(fileLink.href, "_blank", "noopener,noreferrer");
        }
      }
      return;
    }

    const link = findDetailLinkFromTarget(event.target, editor);
    if (link) {
      if (event.metaKey || event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        openDetailLinkInNewTab(link);
      }
      return;
    }

    const checklistLine = getDetailLineFromNode(event.target as Node, editor);
    if (
      checklistLine &&
      shouldToggleChecklistLine(checklistLine, event.clientX, event.target)
    ) {
      event.preventDefault();
    }

    const imageInteractionTarget = getImageDragTarget(event.target);
    if (imageInteractionTarget) {
      event.preventDefault();
      beginEditorPointerInteraction(event.clientX, event.clientY);
      if (event.shiftKey) {
        editor.focus();
        selectDetailImageWrapper(imageInteractionTarget.wrapper);
        editorPointerDragAnchorRef.current = getDetailImageDragAnchorFromPointer(
          imageInteractionTarget.wrapper,
          event.clientX,
        );
        closeFormatMenu();
        return;
      }
      editorPointerDragAnchorRef.current = getDetailImageDragAnchorFromPointer(
        imageInteractionTarget.wrapper,
        event.clientX,
      );
      closeFormatMenu();
      return;
    }

    beginEditorPointerInteraction(event.clientX, event.clientY);
    pendingLineEndClickRef.current = null;

    if (
      isPointerInEditorSurroundDeadZone(
        editor,
        event.clientX,
        event.clientY,
        event.target,
      )
    ) {
      event.preventDefault();
      window.getSelection()?.removeAllRanges();
      return;
    }

    const isMultiClick = isMultiClickMouseEvent(event);
    const preferNativeTextSelection =
      shouldPreferNativeTextSelectionAtPoint(
        editor,
        event.clientX,
        event.clientY,
      ) ||
      shouldAllowNativeTextSelectionBesideFloatedImage(
        editor,
        event.clientX,
        event.clientY,
      );
    editorPreferNativeDragSelectionRef.current = preferNativeTextSelection;

    if (!event.shiftKey && !isMultiClick) {
      savedFormatSelectionRef.current = null;
      savedFormatLineIdsRef.current = [];
      if (formatMenuTimerRef.current !== null) {
        window.clearTimeout(formatMenuTimerRef.current);
        formatMenuTimerRef.current = null;
      }
      closeFormatMenu();

      if (editorHasLiveExtendedTextSelection(editor)) {
        collapseEditorSelectionAtPoint(editor, event.clientX, event.clientY);
      }
    }

    const pointerDragAnchor = captureEditorPointerDragAnchor(
      editor,
      event.clientX,
      event.clientY,
    );
    editorPointerDragAnchorRef.current = pointerDragAnchor;
    if (
      pointerDragAnchor &&
      !event.shiftKey &&
      !isMultiClick &&
      preferNativeTextSelection
    ) {
      primeEditorPointerDragAnchor(pointerDragAnchor);
    }

    const markerBandLine = getLineElementAtPoint(editor, event.clientY);
    if (
      markerBandLine &&
      isPointerInListLineMarkerBand(
        markerBandLine,
        event.clientX,
        event.clientY,
      )
    ) {
      editorPreferNativeDragSelectionRef.current = false;
      const markerAnchor = getListLineMarkerBandSelectionAnchor(markerBandLine);
      editorPointerDragAnchorRef.current = markerAnchor;
      if (!event.shiftKey && !isMultiClick) {
        primeEditorPointerDragAnchor(markerAnchor);
      }
    }

    const hoverLine = getLineElementAtPoint(editor, event.clientY);
    if (hoverLine) {
      hoveredLineRef.current = hoverLine;
    }
    pointerInGutterRef.current = isPointerInLineControlsGutter(
      event.clientX,
      editor,
    );

    const clickResult = handleClickBelowLastLine(editor, event.clientY);
    if (clickResult) {
      if (clickResult === "inserted") {
        syncEditorContent();
        recordHistorySnapshot("New line");
        scheduleAutoSave();
      }
      syncEditorLineEmptyState(editor);
      const activeLine = getActiveLineElement(editor);
      if (activeLine && !isTitleLine(editor, activeLine)) {
        clickedLineRef.current = activeLine;
        pendingClickLineRef.current = activeLine;
      }
      updateLineControls();
      requestAnimationFrame(() => {
        updateLineControls();
      });
      return;
    }

    const gapWrapper =
      !event.shiftKey && !isMultiClick
        ? getImageGapCaretWrapper(editor, event.clientX, event.clientY)
        : null;
    if (gapWrapper) {
      // Click between two images: put the caret between them.
      event.preventDefault();
      window.getSelection()?.removeAllRanges();
      editor.focus();
      placeCaretBelowWrapper(gapWrapper);
      const gapLine = gapWrapper.closest(".detail-line");
      if (gapLine instanceof HTMLElement) {
        clickedLineRef.current = gapLine;
      }
      pendingClickLineRef.current = null;
      updateLineControls();
      requestAnimationFrame(() => {
        updateLineControls();
      });
      return;
    }

    if (
      !event.shiftKey &&
      !isMultiClick &&
      tryPlaceCaretAboveAttachmentAtPoint(editor, event.clientX, event.clientY)
    ) {
      event.preventDefault();
      editor.focus();
      const pdfLine = getLineElementAtPoint(editor, event.clientY);
      if (pdfLine) {
        clickedLineRef.current = pdfLine;
      }
      pendingClickLineRef.current = null;
      updateLineControls();
      requestAnimationFrame(() => {
        updateLineControls();
      });
      return;
    }

    const line = getLineElementAtPoint(editor, event.clientY);
    if (
      event.detail === 2 &&
      !event.shiftKey &&
      line &&
      !line.querySelector(".detail-image-wrapper") &&
      !isCodeLine(line) &&
      shouldPlaceCaretAtLineEnd(line, event.clientX, event.clientY)
    ) {
      event.preventDefault();
      editor.focus();
      selectWholeDetailLine(line);
      pendingLineEndClickRef.current = null;
      clickedLineRef.current = line;
      pendingClickLineRef.current = null;
      updateLineControls();
      requestAnimationFrame(() => {
        scheduleFormatMenuReveal();
        updateLineControls();
      });
      return;
    }

    if (line && !isTitleLine(editor, line) && !isCodeLine(line)) {
      if (
        !event.shiftKey &&
        !isMultiClick &&
        !preferNativeTextSelection &&
        !shouldAllowNativeTextSelectionBesideFloatedImage(
          editor,
          event.clientX,
          event.clientY,
        )
      ) {
        const placedCaretBesideImage = tryPlaceCaretAsideFloatedImageAtPoint(
          editor,
          event.clientX,
          event.clientY,
        );
        if (placedCaretBesideImage) {
          event.preventDefault();
          editor.focus();
          clickedLineRef.current = line;
          pendingClickLineRef.current = null;
          updateLineControls();
          requestAnimationFrame(() => {
            updateLineControls();
          });
          return;
        }
      }
    }

    if (!line || line.querySelector(".detail-image-wrapper") || isCodeLine(line)) {
      return;
    }

    if (isTitleLine(editor, line)) {
      if (
        !event.shiftKey &&
        !isMultiClick &&
        shouldPlaceCaretAtLineEnd(line, event.clientX, event.clientY)
      ) {
        pendingLineEndClickRef.current = {
          line,
          clientX: event.clientX,
          clientY: event.clientY,
        };
        clickedLineRef.current = line;
        pendingClickLineRef.current = line;
        updateLineControls();
      }
      return;
    }

    if (
      isListBlockLine(line) &&
      isEmptyEditableBodyLine(editor, line) &&
      !(
        isChecklistLine(line) &&
        shouldToggleChecklistLine(line, event.clientX, event.target)
      ) &&
      !isPointerInListLineMarkerBand(line, event.clientX, event.clientY) &&
      !event.shiftKey &&
      !isMultiClick
    ) {
      event.preventDefault();
      focusDetailLine(editor, line);
      clickedLineRef.current = line;
      pendingClickLineRef.current = line;
      updateLineControls();
      requestAnimationFrame(() => {
        updateLineControls();
      });
      return;
    }

    if (
      !event.shiftKey &&
      !isMultiClick &&
      shouldPlaceCaretAtLineEnd(line, event.clientX, event.clientY)
    ) {
      pendingLineEndClickRef.current = {
        line,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      clickedLineRef.current = line;
      pendingClickLineRef.current = line;
      updateLineControls();
      requestAnimationFrame(() => {
        updateLineControls();
      });
      return;
    }

    if (
      isEmptyEditableBodyLine(editor, line) &&
      !isPointerInListLineMarkerBand(line, event.clientX, event.clientY) &&
      !event.shiftKey &&
      !isMultiClick
    ) {
      event.preventDefault();
      focusDetailLine(editor, line);
      clickedLineRef.current = line;
      pendingClickLineRef.current = line;
      syncEditorBodyPlaceholderVisibility(editor, {
        hoveredLine: line,
        focusedLine: line,
      });
      updateLineControls();
      requestAnimationFrame(() => {
        updateLineControls();
      });
      return;
    }

    clickedLineRef.current = line;
    pendingClickLineRef.current = line;

    updateLineControls();
    requestAnimationFrame(() => {
      updateLineControls();
    });
  }

  function handlePlusClick(
    event: React.MouseEvent<HTMLButtonElement>,
    lineId: string,
  ) {
    event.stopPropagation();

    const editor = editorRef.current;
    if (!editor) return;

    const line = getLineById(editor, lineId);
    if (!line) return;

    clearBlockContextMenuHoverDismissTimer();

    if (isBodyPlaceholderLine(line) || isEmptyEditableBodyLine(editor, line)) {
      if (
        slashCommandMenu?.lineId === lineId &&
        slashCommandMenu.fromContextMenu
      ) {
        cancelSlashCommand();
      } else {
        openBlockContextMenuFromPlus(
          line,
          event.currentTarget.getBoundingClientRect(),
          { focusLine: true },
        );
      }
      updateLineControls();
      return;
    }

    if (addBlockMenu) {
      setAddBlockMenu(null);
      return;
    }

    openBlockContextMenuFromPlus(
      line,
      event.currentTarget.getBoundingClientRect(),
      { focusLine: true },
    );
  }

  function handleInsertBlockType(type: LineBlockType) {
    const editor = editorRef.current;
    if (!editor) return;

    const line =
      activeLineControlsRef.current ?? getActiveLineElement(editor);
    if (!line) return;

    insertTypedLineBelowLine(editor, line, type);
    hoveredLineRef.current = line;
    setAddBlockMenu(null);
    syncEditorContent();
    recordHistorySnapshot(blockTypeHistoryLabel(type));
    scheduleAutoSave();
    updateLineControls();
    scheduleEditorHeightSync();
  }

  function handleDragMove(event: PointerEvent) {
    const editor = editorRef.current;
    const wrapper = editorWrapperRef.current;
    const dragState = dragStateRef.current;

    if (!editor || !wrapper || !dragState) return;

    const lines = getLineElements(editor);
    const isBlockDrag = dragState.sourceEndIndex > dragState.sourceIndex;
    const dropIndex = Math.max(
      1,
      getDropIndex(
        event.clientY,
        lines,
        dragState.sourceIndex,
        isBlockDrag ? dragState.sourceEndIndex : dragState.sourceIndex,
      ),
    );
    dragState.dropIndex = dropIndex;

    const wrapperRect = wrapper.getBoundingClientRect();
    let indicatorTop: number;

    if (dropIndex >= lines.length) {
      const lastLine = lines[lines.length - 1];
      if (!lastLine) return;
      const rect = lastLine.getBoundingClientRect();
      indicatorTop = rect.bottom - wrapperRect.top;
    } else {
      const targetLine = lines[dropIndex];
      const rect = targetLine.getBoundingClientRect();
      indicatorTop = rect.top - wrapperRect.top;
    }

    setDropIndicator({ top: indicatorTop });
  }

  function handleDragEnd() {
    const editor = editorRef.current;
    const dragState = dragStateRef.current;

    document.removeEventListener("pointermove", handleDragMove);
    document.removeEventListener("pointerup", handleDragEnd);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";

    dragState?.sourceLines.forEach((sourceLine) => {
      sourceLine.classList.remove("opacity-50");
    });
    setDropIndicator(null);

    if (editor && dragState) {
      const isBlockDrag = dragState.sourceEndIndex > dragState.sourceIndex;
      const changed = isBlockDrag
        ? reorderLineBlock(
            editor,
            dragState.sourceIndex,
            dragState.sourceEndIndex,
            dragState.dropIndex,
          )
        : reorderLine(
            editor,
            dragState.sourceIndex,
            dragState.dropIndex,
          );

      if (changed) {
        syncEditorContent();
        recordHistorySnapshot(
          dragState.sourceEndIndex > dragState.sourceIndex
            ? "Move lines"
            : "Move line",
        );
        scheduleAutoSave();
      }

      updateLineControls();
    }

    dragStateRef.current = null;
  }

  function beginLineReorderDrag(linesToMove: HTMLElement[]) {
    const editor = editorRef.current;
    if (!editor || linesToMove.length === 0) return;

    ensureBlockLines(editor);

    const sourceIndices = linesToMove
      .map((line) => getLineIndex(editor, line))
      .filter((index) => index > 0);
    if (sourceIndices.length === 0) return;

    const sourceIndex = Math.min(...sourceIndices);
    const sourceEndIndex = Math.max(...sourceIndices);
    const orderedSourceLines = getLineElements(editor).slice(
      sourceIndex,
      sourceEndIndex + 1,
    );

    dragStateRef.current = {
      sourceLine: orderedSourceLines[0],
      sourceLines: orderedSourceLines,
      sourceIndex,
      sourceEndIndex,
      dropIndex: sourceIndex,
    };

    orderedSourceLines.forEach((line) => {
      line.classList.add("opacity-50");
    });

    document.body.style.cursor = "grabbing";
    document.body.style.userSelect = "none";
    document.addEventListener("pointermove", handleDragMove);
    document.addEventListener("pointerup", handleDragEnd);
  }

  function handleLineDragStart(
    event: React.PointerEvent<HTMLButtonElement>,
    lineId: string,
  ) {
    event.preventDefault();
    cancelPendingFormatMenuReveal();
    closeFormatMenu({ clearSavedSelection: false });

    const editor = editorRef.current;
    if (!editor) return;

    const line = getLineById(editor, lineId);
    if (!line) return;

    activeLineControlsRef.current = line;

    const selection = window.getSelection();
    let linesToMove = [line];
    if (
      selection &&
      selection.rangeCount > 0 &&
      !selection.isCollapsed &&
      editor.contains(selection.anchorNode)
    ) {
      const selectedLines = getSelectedBlockLinesInRange(
        editor,
        selection.getRangeAt(0),
      ).filter(
        (selectedLine) =>
          !isTitleLine(editor, selectedLine) &&
          !selectedLine.querySelector(".detail-image-wrapper") &&
          !isCodeLine(selectedLine) &&
          !isDetailLineEmpty(selectedLine),
      );
      if (
        selectedLines.length >= 2 &&
        selectedLines.some((selectedLine) => selectedLine === line)
      ) {
        linesToMove = selectedLines;
      }
    }

    beginLineReorderDrag(linesToMove);
  }

  function handleEditorKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== "Shift" &&
      event.key !== "Meta" &&
      event.key !== "Control" &&
      event.key !== "Alt"
    ) {
      lineControlsFollowCaretRef.current = true;
    }

    if (
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === "a" &&
      !event.shiftKey
    ) {
      const editor = editorRef.current;
      if (editor) {
        event.preventDefault();
        if (selectAllDetailEditorContent(editor)) {
          scheduleFormatMenuReveal();
        }
      }
      return;
    }

    if ((event.metaKey || event.ctrlKey) && event.shiftKey && !event.altKey) {
      if (event.key.toLowerCase() === "x") {
        const editor = editorRef.current;
        if (editor && !editorSelectionIsWithinTitleLine(editor)) {
          const activeLine = getActiveLineElement(editor);
          if (!isCodeLine(activeLine)) {
            event.preventDefault();
            applyFormat("strikeThrough");
          }
        }
        return;
      }
    }

    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
      const formatKey = event.key.toLowerCase();
      const isBulletListShortcut = event.key === ".";
      const isChecklistShortcut = event.key === "1";
      const isClearFormattingShortcut =
        event.key === "\\" || event.code === "Backslash";
      if (
        formatKey === "b" ||
        formatKey === "i" ||
        isBulletListShortcut ||
        isChecklistShortcut ||
        isClearFormattingShortcut
      ) {
        const editor = editorRef.current;
        if (editor && !editorSelectionIsWithinTitleLine(editor)) {
          const activeLine = getActiveLineElement(editor);
          if (!isCodeLine(activeLine)) {
            event.preventDefault();
            if (formatKey === "b" || formatKey === "i") {
              applyFormat(formatKey === "b" ? "bold" : "italic");
            } else if (isClearFormattingShortcut) {
              captureFormatSelectionFromEditor();
              clearFormatting();
            } else if (isBulletListShortcut) {
              captureFormatSelectionFromEditor();
              applyLineBlockType("bullet");
              requestAnimationFrame(() => {
                syncFormatMenuSelectionState();
              });
            } else if (isChecklistShortcut) {
              captureFormatSelectionFromEditor();
              applyLineBlockType("checklist");
              requestAnimationFrame(() => {
                syncFormatMenuSelectionState();
              });
            }
          }
        }
        return;
      }
    }

    if (addBlockMenu) {
      const count = ADD_BLOCK_OPTIONS.length;
      const selectedIndex = Math.min(
        addBlockMenu.selectedIndex,
        Math.max(count - 1, 0),
      );

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setAddBlockMenu((current) =>
          current
            ? {
                ...current,
                selectedIndex: Math.min(selectedIndex + 1, count - 1),
              }
            : null,
        );
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        setAddBlockMenu((current) =>
          current
            ? {
                ...current,
                selectedIndex: Math.max(selectedIndex - 1, 0),
              }
            : null,
        );
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        const option = ADD_BLOCK_OPTIONS[selectedIndex];
        if (option) {
          handleInsertBlockType(option.type);
        }
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        setAddBlockMenu(null);
        return;
      }
    }

    if (slashCommandMenu) {
      const filtered = getSlashCommandOptions(slashCommandMenu.query);
      const selectedIndex = Math.min(
        slashCommandMenu.selectedIndex,
        Math.max(filtered.length - 1, 0),
      );

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSlashCommandMenu((current) =>
          current
            ? {
                ...current,
                selectedIndex: Math.min(selectedIndex + 1, filtered.length - 1),
              }
            : null,
        );
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashCommandMenu((current) =>
          current
            ? {
                ...current,
                selectedIndex: Math.max(selectedIndex - 1, 0),
              }
            : null,
        );
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        const option = filtered[selectedIndex];
        if (option) {
          handleApplySlashCommandOption(option);
        }
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        cancelSlashCommand();
        return;
      }
    }

    if (event.key === "Escape" && formatMenu) {
      event.preventDefault();
      dismissFormatMenu();
      return;
    }

    if (
      (event.key === "ArrowUp" ||
        event.key === "ArrowDown" ||
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight") &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.shiftKey
    ) {
      const editor = editorRef.current;
      if (editor && editorHasLiveExtendedTextSelection(editor)) {
        savedFormatSelectionRef.current = null;
        savedFormatLineIdsRef.current = [];
        if (formatMenuTimerRef.current !== null) {
          window.clearTimeout(formatMenuTimerRef.current);
          formatMenuTimerRef.current = null;
        }
        closeFormatMenu({ clearSavedSelection: true });
      }
    }

    if (event.key === "Tab") {
      const editor = editorRef.current;
      if (!editor) return;

      const selection = window.getSelection();
      if (!selection?.rangeCount) return;

      const range = selection.getRangeAt(0);
      const delta = event.shiftKey ? -1 : 1;
      const listLines = getSelectedListBlockLines(editor, range);
      if (listLines.length > 0) {
        event.preventDefault();
        if (!indentListLines(editor, listLines, delta)) return;

        renumberNumberedLines(editor);
        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot("List indent");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
        return;
      }

      const activeLine =
        getActiveLineElement(editor) ??
        getDetailLineFromNode(range.startContainer, editor);
      if (activeLine && isCodeLine(activeLine)) {
        event.preventDefault();
        if (event.shiftKey) {
          return;
        }

        editor.focus();
        const inserted = document.execCommand("insertText", false, "\t");
        if (!inserted) {
          const tabNode = document.createTextNode("\t");
          range.deleteContents();
          range.insertNode(tabNode);
          const afterTab = document.createRange();
          afterTab.setStartAfter(tabNode);
          afterTab.collapse(true);
          selection.removeAllRanges();
          selection.addRange(afterTab);
        }

        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot("Insert tab");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
        return;
      }

      let blockLines = getSelectedBlockIndentableLines(editor, range);
      if (blockLines.length === 0 && activeLine) {
        if (isBlockIndentableLine(editor, activeLine)) {
          blockLines = [activeLine];
        }
      }

      if (blockLines.length > 0) {
        event.preventDefault();
        if (!indentTextBlockLines(editor, blockLines, "start", delta)) return;

        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot("Paragraph indent");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
        return;
      }

      if (!event.shiftKey) {
        event.preventDefault();
      }
      return;
    }

    if (event.key === "Backspace") {
      const editor = editorRef.current;
      if (!editor) return;

      if (imageDeleteConfirm) {
        event.preventDefault();
        return;
      }

      if (tryPlaceCaretAfterImageFromLineBelowOnBackspace(editor)) {
        event.preventDefault();
        return;
      }

      const wrappers = getImageWrappersForBackspaceDelete(editor);
      if (wrappers.length > 0) {
        event.preventDefault();
        openImageDeleteConfirm(wrappers);
        return;
      }

      if (removeFullySelectedListLinesOnDelete(editor)) {
        event.preventDefault();
        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot("Delete line");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
        return;
      }

      if (editorSelectionHasTextForNativeDeletion(editor)) {
        return;
      }

      if (removeLeadingEmptyBodyLineOnBackspace(editor)) {
        event.preventDefault();
        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot("Delete line");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
        return;
      }

      if (removeEmptyLineAboveOnBackspace(editor)) {
        event.preventDefault();
        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot("Delete line");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
        return;
      }
    }

    if (event.key === "Delete") {
      const editor = editorRef.current;
      if (!editor) return;

      if (imageDeleteConfirm) {
        event.preventDefault();
        return;
      }

      const wrappers = getImageWrappersForDeleteKeyDelete(editor);
      if (wrappers.length > 0) {
        event.preventDefault();
        openImageDeleteConfirm(wrappers);
        return;
      }

      if (removeFullySelectedListLinesOnDelete(editor)) {
        event.preventDefault();
        syncEditorLineEmptyState(editor);
        syncEditorContent();
        recordHistorySnapshot("Delete line");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
        return;
      }

      if (editorSelectionHasTextForNativeDeletion(editor)) {
        return;
      }
    }

    if (event.key === "Enter" && !event.shiftKey) {
      if (event.nativeEvent.isComposing) {
        return;
      }

      const editor = editorRef.current;
      if (!editor) return;

      if (inputNormalizeTimerRef.current !== null) {
        window.clearTimeout(inputNormalizeTimerRef.current);
        inputNormalizeTimerRef.current = null;
      }
      if (inputNormalizeFrameRef.current !== null) {
        window.cancelAnimationFrame(inputNormalizeFrameRef.current);
        inputNormalizeFrameRef.current = null;
      }

      beginEditorEnterDebugSession(editor);
      logEditorEnterDebug("Enter keydown: before", editor, {
        isComposing: event.nativeEvent.isComposing,
        repeat: event.repeat,
      });

      let activeLine = getActiveLineElement(editor);
      if (!activeLine) {
        const selection = window.getSelection();
        if (selection?.rangeCount) {
          const range = selection.getRangeAt(0);
          activeLine =
            getDetailLineFromNode(range.startContainer, editor) ??
            getDetailLineFromNode(range.endContainer, editor);
          if (activeLine) {
            placeCaretInLine(activeLine);
          }
        }
      }
      if (
        !activeLine &&
        clickedLineRef.current &&
        editor.contains(clickedLineRef.current)
      ) {
        activeLine = clickedLineRef.current;
        placeCaretInLine(activeLine);
      }
      if (!activeLine) {
        const lines = getLineElements(editor);
        const lastLine = lines[lines.length - 1];
        if (lastLine && isBodyPlaceholderLine(lastLine)) {
          activeLine = lastLine;
          placeCaretInLine(lastLine);
        }
      }
      if (!activeLine) {
        event.preventDefault();
        ensureBlockLines(editor);
        insertLineBelow(editor);
        runEditorLineEmptyStateSync(editor, { force: true });
        syncEditorContent();
        recordHistorySnapshot("New line");
        scheduleAutoSave();
        updateLineControls();
        scheduleEditorHeightSync();
        return;
      }

      event.preventDefault();

      enterScrollAnchorRef.current =
        captureTaskDetailsEditorEnterScrollAnchor(editor);

      if (isTitleLine(editor, activeLine)) {
        enterFromTitleLine(editor);
      } else if (isTextBodyPlaceholderLine(activeLine)) {
        logEditorEnterDebug("Enter: insertLineBeforeBodyPlaceholder", editor);
        editor.focus();
        insertLineBeforeBodyPlaceholder(editor, activeLine);
      } else {
        editor.focus();
        ensureSelectionInDetailLine(editor, activeLine);
        splitLineAtCursor(editor);
      }
      logEditorEnterDebug("Enter keydown: after split", editor);
      setSlashCommandMenu(null);
      activeLine = getActiveLineElement(editor);
      if (activeLine && isEmptyEditableBodyLine(editor, activeLine)) {
        hoveredLineRef.current = activeLine;
      }
      runEditorLineEmptyStateSync(editor, { force: true });
      activeLine = getActiveLineElement(editor);
      if (activeLine && isEmptyEditableBodyLine(editor, activeLine)) {
        syncEditorBodyPlaceholderVisibility(editor, {
          hoveredLine: activeLine,
          focusedLine: activeLine,
        });
      }
      logEditorEnterDebug("Enter keydown: after syncEditorLineEmptyState", editor);
      syncEditorContent();
      recordHistorySnapshot("New line");
      scheduleAutoSave();
      updateLineControls();
      scheduleEditorHeightSync();
      return;
    }
  }

  function handleEditorKeyUp() {
    if (formatMenuTimerRef.current !== null) {
      window.clearTimeout(formatMenuTimerRef.current);
    }

    formatMenuTimerRef.current = window.setTimeout(() => {
      formatMenuTimerRef.current = null;
      scheduleFormatMenuReveal();
    }, FORMAT_MENU_DEBOUNCE_MS);

    if (task?.isNote) {
      syncFormatMenuFontState();
    }

    scheduleLineControlsUpdate();
  }

  function handleEditorMouseUp() {
    const editor = editorRef.current;
    const pendingLine = pendingClickLineRef.current;
    pendingClickLineRef.current = null;
    const pendingLineEndClick = pendingLineEndClickRef.current;
    pendingLineEndClickRef.current = null;

    finishEditorPointerInteraction();
    scheduleFormatMenuReveal();

    if (
      editor &&
      pendingLineEndClick &&
      !editorHasLiveExtendedTextSelection(editor) &&
      shouldPlaceCaretAtLineEnd(
        pendingLineEndClick.line,
        pendingLineEndClick.clientX,
        pendingLineEndClick.clientY,
      )
    ) {
      editor.focus();
      placeCaretAtEndOfLine(pendingLineEndClick.line);
    } else if (
      editor &&
      pendingLine &&
      !isTitleLine(editor, pendingLine) &&
      shouldPlaceCaretAtLineStart(editor, pendingLine) &&
      !editorHasLiveExtendedTextSelection(editor)
    ) {
      scheduleCaretAtLineStart(editor, pendingLine);
    } else if (
      editor &&
      pendingLine &&
      isEmptyEditableBodyLine(editor, pendingLine)
    ) {
      syncEditorBodyPlaceholderVisibility(editor, { focusedLine: pendingLine });
    }

    updateLineControls();
  }

  function handleEditorContextMenu(event: React.MouseEvent<HTMLDivElement>) {
    const editor = editorRef.current;
    if (!editor) return;

    setAddBlockMenu(null);
    setSlashCommandMenu(null);
    closeFormatMenu();

    const clickedLine = (event.target as HTMLElement).closest(".detail-line");
    if (clickedLine instanceof HTMLElement && isTitleLine(editor, clickedLine)) {
      event.preventDefault();
      return;
    }

    const activeLine =
      (clickedLine instanceof HTMLElement ? clickedLine : null) ??
      getActiveLineElement(editor) ??
      getLineElementAtPoint(editor, event.clientY);

    if (
      !activeLine ||
      isTitleLine(editor, activeLine) ||
      isCodeLine(activeLine) ||
      activeLine.querySelector(".detail-image-wrapper")
    ) {
      event.preventDefault();
    }
  }

  function handleEditorWrapperPointerDownCapture(
    event: React.PointerEvent<HTMLDivElement>,
  ) {
    const target = event.target as HTMLElement;
    const editorElement = editorRef.current;

    if (isDetailImageControlPointerTarget(target)) {
      return;
    }

    if (editorElement) {
      repairPdfAttachmentPreviews(editorElement);
    }

    if (isPdfPreviewResizeHandle(target)) {
      const previewHost = target.closest(".detail-file-attachment-preview");
      if (previewHost instanceof HTMLElement) {
        startPdfPreviewResize(event.nativeEvent, previewHost, () => {
          armPdfPreviewClickSuppress();
          syncEditorContent();
          recordHistorySnapshot("Resize PDF preview");
          requestSave("flush");
          scheduleEditorHeightSync();
        });
      }
      return;
    }

    const handle = getImageResizeHandle(target);
    if (handle) {
      const wrapper = target.closest(".detail-image-wrapper");
      if (!(wrapper instanceof HTMLElement)) return;

      startImageResize(event.nativeEvent, handle, wrapper, () => {
        syncEditorContent();
        recordHistorySnapshot("Resize image");
        requestSave("flush");
        scheduleEditorHeightSync();
      });
      return;
    }

    const dragTarget = getImageDragTarget(target);
    if (!dragTarget) return;

    if (event.shiftKey) {
      return;
    }

    if (!editorElement) return;
    const editorForImagePointer: HTMLElement = editorElement;

    const { wrapper, line } = dragTarget;
    const isPdfPreviewWrapper = isDetailPdfPreviewWrapper(wrapper);

    if (event.metaKey || event.ctrlKey) {
      if (!isPdfPreviewWrapper) return;

      const fileLink = wrapper.querySelector("a.detail-file-attachment");
      if (fileLink instanceof HTMLAnchorElement && fileLink.href) {
        event.preventDefault();
        window.open(fileLink.href, "_blank", "noopener,noreferrer");
      }
      return;
    }

    event.preventDefault();

    const nativeEvent = event.nativeEvent;
    const startX = nativeEvent.clientX;
    const startY = nativeEvent.clientY;
    const pointerId = nativeEvent.pointerId;
    let pointerGestureWasSelection = false;

  function cleanupDeferredImagePointerListeners() {
      document.removeEventListener("pointermove", handleDeferredImagePointerMove);
      document.removeEventListener("pointerup", handleDeferredImagePointerUp);
      document.removeEventListener("pointercancel", handleDeferredImagePointerUp);
    }

    function handleDeferredImagePointerMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;

      const anchor = editorPointerDragAnchorRef.current;
      if (anchor) {
        const nextRange = extendEditorPointerDragSelection(
          editorForImagePointer,
          anchor,
          moveEvent.clientX,
          moveEvent.clientY,
        );
        if (
          nextRange &&
          editorRangeHasSelectionContent(editorForImagePointer, nextRange)
        ) {
          pointerGestureWasSelection = true;
        }
      }

      if (pointerGestureWasSelection) {
        return;
      }

      const distance = Math.hypot(
        moveEvent.clientX - startX,
        moveEvent.clientY - startY,
      );
      if (distance < DETAIL_IMAGE_DRAG_THRESHOLD_PX) return;

      cleanupDeferredImagePointerListeners();

      const hit = getDetailDraggableWrapperAtClientPoint(
        editorForImagePointer,
        moveEvent.clientX,
        moveEvent.clientY,
      );
      if (hit === wrapper) {
        startImagePointerInteraction(
          nativeEvent,
          wrapper,
          line,
          editorForImagePointer,
          () => {
            if (isPdfPreviewWrapper) {
              armPdfPreviewClickSuppress();
            } else {
              suppressImageLightboxClickRef.current = true;
            }
            syncEditorContent();
            recordHistorySnapshot(
              isPdfPreviewWrapper ? "Move PDF preview" : "Move image",
            );
            requestSave("flush");
            scheduleEditorHeightSync();
          },
          () => {
            if (isPdfPreviewWrapper) {
              if (openDetailPdfPreviewFromWrapper(wrapper)) {
                armPdfPreviewClickSuppress();
              }
            } else {
              openDetailImageLightboxFromWrapper(wrapper);
            }
          },
        );
        return;
      }
    }

    function handleDeferredImagePointerUp(upEvent: PointerEvent) {
      if (upEvent.pointerId !== pointerId) return;

      cleanupDeferredImagePointerListeners();

      if (
        pointerGestureWasSelection ||
        editorHasLiveExtendedTextSelection(editorForImagePointer)
      ) {
        scheduleFormatMenuReveal();
        return;
      }

      const distance = Math.hypot(
        upEvent.clientX - startX,
        upEvent.clientY - startY,
      );
      if (distance < DETAIL_IMAGE_DRAG_THRESHOLD_PX) {
        if (isPdfPreviewWrapper) {
          if (openDetailPdfPreviewFromWrapper(wrapper)) {
            armPdfPreviewClickSuppress();
          }
        } else {
          const imageRect = wrapper.getBoundingClientRect();
          const tappedBesideImage =
            upEvent.clientX > imageRect.left + imageRect.width * 0.55;
          if (tappedBesideImage) {
            placeCaretAfterImageWrapper(wrapper);
            editorForImagePointer.focus();
            const caretLine = wrapper.closest(".detail-line");
            if (caretLine instanceof HTMLElement) {
              clickedLineRef.current = caretLine;
            }
            pendingClickLineRef.current = null;
            updateLineControls();
            return;
          }
          if (!suppressImageLightboxClickRef.current) {
            openDetailImageLightboxFromWrapper(wrapper);
          } else {
            suppressImageLightboxClickRef.current = false;
          }
        }
      }
    }

    document.addEventListener("pointermove", handleDeferredImagePointerMove);
    document.addEventListener("pointerup", handleDeferredImagePointerUp);
    document.addEventListener("pointercancel", handleDeferredImagePointerUp);
  }

  function openDetailPdfPreviewFromWrapper(
    wrapper: HTMLElement,
    options?: {
      startInAnnotateMode?: boolean;
      startInExtractTextMode?: boolean;
    },
  ): boolean {
    const editor = editorRef.current;
    if (!editor?.contains(wrapper)) return false;

    const attachment = getPdfAttachmentFromWrapper(wrapper);
    if (!attachment) return false;

    const now = Date.now();
    // pointerup + click (or pointercancel re-entry) can fire open twice in one
    // gesture and leave a stuck overlay that eats later preview clicks.
    if (now - lastPdfPreviewOpenAtRef.current < 400) {
      return true;
    }
    lastPdfPreviewOpenAtRef.current = now;

    window.getSelection()?.removeAllRanges();
    // Blur after the pointer gesture ends so blur-driven pointercancel cannot
    // re-enter drag/tap handlers and stack a second blocking modal session.
    window.setTimeout(() => {
      editorRef.current?.blur();
    }, 0);
    pdfPreviewSessionIdRef.current += 1;
    const sessionId = `detail-pdf-preview-${pdfPreviewSessionIdRef.current}`;
    setPdfPreviewSessions((current) => [
      // Replace any existing session for this URL (including orphans).
      ...current.filter((session) => session.url !== attachment.url),
      {
        id: sessionId,
        url: attachment.url,
        displayName: attachment.displayName,
        startInAnnotateMode: options?.startInAnnotateMode === true,
        startInExtractTextMode: options?.startInExtractTextMode === true,
      },
    ]);
    return true;
  }

  function closeDetailPdfPreviewSession(sessionId: string) {
    clearPdfPreviewClickSuppress();
    lastPdfPreviewOpenAtRef.current = 0;
    setPdfPreviewSessions((current) => {
      const closed = current.find((session) => session.id === sessionId);
      if (!closed) {
        return current.filter((session) => session.id !== sessionId);
      }
      // Drop the closed session and any duplicate overlays for the same file.
      return current.filter(
        (session) =>
          session.id !== sessionId && session.url !== closed.url,
      );
    });
    window.getSelection()?.removeAllRanges();
  }

  function openDetailImageLightboxFromWrapper(wrapper: HTMLElement) {
    const editor = editorRef.current;
    if (!editor?.contains(wrapper)) return;

    window.getSelection()?.removeAllRanges();
    editor.blur();

    const items = collectDetailImageLightboxItems(editor);
    const index = items.findIndex((item) => item.wrapper === wrapper);
    if (index < 0) return;

    const image = wrapper.querySelector("img.detail-image");
    const originRect =
      image instanceof HTMLImageElement
        ? readLightboxOriginRect(image)
        : readLightboxOriginRect(wrapper);

    setImageLightbox({ items, index, originRect });
  }

  function getActiveDetailImageOriginRect(): LightboxOriginRect | null {
    const current = imageLightbox?.items[imageLightbox.index];
    if (!current) return null;
    const image = current.wrapper.querySelector("img.detail-image");
    if (!(image instanceof HTMLImageElement)) {
      return readLightboxOriginRect(current.wrapper);
    }
    return readLightboxOriginRect(image);
  }

  function stepImageLightbox(delta: -1 | 1) {
    setImageLightbox((prev) => {
      if (!prev) return prev;

      const editor = editorRef.current;
      const items = editor ? collectDetailImageLightboxItems(editor) : prev.items;
      if (items.length === 0) return null;

      const currentItem = prev.items[prev.index];
      let index = currentItem
        ? items.findIndex((item) => item.wrapper === currentItem.wrapper)
        : -1;
      if (index < 0) {
        index = Math.min(prev.index, items.length - 1);
      }

      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= items.length) {
        return { items, index, originRect: null };
      }

      return { items, index: nextIndex, originRect: null };
    });
  }

  function getTaskTitleForImageLightbox() {
    const editor = editorRef.current;
    const editorTitle = editor ? getEditorTitle(editor).trim() : "";
    return editorTitle || task?.name?.trim() || "";
  }

  function handleImageLightboxCrop() {
    const current = imageLightbox?.items[imageLightbox.index];
    if (!current || !isCroppableImageSrc(current.src)) return;

    const { wrapper, src } = current;
    const editor = editorRef.current;
    if (!editor?.contains(wrapper)) {
      setImageLightbox(null);
      return;
    }

    setImageLightbox(null);
    setImageCrop({ wrapper, src });
  }

  function handleImageLightboxAnnotate() {
    const current = imageLightbox?.items[imageLightbox.index];
    if (!current || !isAnnotatableImageSrc(current.src)) return;

    const { wrapper, src } = current;
    const editor = editorRef.current;
    if (!editor?.contains(wrapper)) {
      setImageLightbox(null);
      return;
    }

    setImageLightbox(null);
    setImageAnnotate({ wrapper, src });
  }

  function refreshImageLightboxItemFromDom() {
    setImageLightbox((prev) => {
      if (!prev) return prev;
      const item = prev.items[prev.index];
      if (!item) return prev;
      const image = findControlledDetailImage(item.wrapper);
      if (!(image instanceof HTMLImageElement)) return prev;
      const src = image.currentSrc || image.getAttribute("src") || "";
      const alt = image.alt?.trim() || "Task image";
      const items = [...prev.items];
      items[prev.index] = { ...item, src, alt };
      return { ...prev, items };
    });
  }

  function handleImageLightboxGifToggle() {
    const current = imageLightbox?.items[imageLightbox.index];
    if (!current) return;
    const image = findControlledDetailImage(current.wrapper);
    if (!(image instanceof HTMLImageElement)) return;
    if (!isAnimatedDetailImage(image)) return;

    const pausing = !isDetailImageGifPaused(current.wrapper);
    toggleDetailGifPlayback(image);

    const refresh = () => refreshImageLightboxItemFromDom();
    if (pausing) {
      image.addEventListener("load", refresh, { once: true });
      window.setTimeout(refresh, 50);
      window.setTimeout(refresh, 300);
    } else {
      refresh();
      image.addEventListener("load", refresh, { once: true });
    }
  }

  function handleImageLightboxExtractText() {
    const current = imageLightbox?.items[imageLightbox.index];
    if (!current || !isOcrExtractableImageSrc(current.src)) return;

    const { wrapper, src } = current;
    const editor = editorRef.current;
    if (!editor?.contains(wrapper)) {
      setImageLightbox(null);
      return;
    }

    setImageLightbox(null);
    setImageExtractText({ wrapper, src });
  }

  function handleEditorDoubleClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (
      target.closest(".detail-image-delete") ||
      target.closest(".detail-image-crop") ||
      target.closest(".detail-image-annotate") ||
      target.closest(".detail-image-extract-text") ||
      target.closest(".detail-image-gif-toggle") ||
      target.closest(".detail-image-more") ||
      target.closest(".detail-image-controls-toolbar") ||
      target.closest("[data-resize]") ||
      target.closest("[data-pdf-preview-resize]")
    ) {
      scheduleFormatMenuReveal();
      updateLineControls();
      return;
    }

    const editor = editorRef.current;
    const imageWrapper = target.closest(".detail-image-wrapper");
    if (
      imageWrapper instanceof HTMLElement &&
      editor?.contains(imageWrapper)
    ) {
      event.preventDefault();
      openDetailImageLightboxFromWrapper(imageWrapper);
      return;
    }

    if (editor) {
      const line =
        getDetailLineFromNode(event.target as Node, editor) ??
        getLineElementAtPoint(editor, event.clientY);
      if (
        line &&
        !line.querySelector(".detail-image-wrapper") &&
        !isCodeLine(line) &&
        shouldPlaceCaretAtLineEnd(line, event.clientX, event.clientY)
      ) {
        event.preventDefault();
        editor.focus();
        selectWholeDetailLine(line);
        pendingLineEndClickRef.current = null;
        scheduleFormatMenuReveal();
        updateLineControls();
        return;
      }
    }

    scheduleFormatMenuReveal();
    updateLineControls();
  }

  async function handleImageCropApply(result: RenderedCrop) {
    const cropTarget = imageCrop;
    const currentTaskId = taskIdRef.current;
    if (!cropTarget || !currentTaskId) {
      setImageCrop(null);
      return;
    }

    const image = findControlledDetailImage(cropTarget.wrapper);
    if (!image) {
      setImageCrop(null);
      return;
    }

    const pdfPreview = isPdfPreviewImage(image);

    // Displayed size before the swap, so the visible scale is preserved.
    const displayedRect = image.getBoundingClientRect();
    const extension =
      result.blob.type === "image/png"
        ? "png"
        : result.blob.type === "image/webp"
          ? "webp"
          : "jpg";
    const file = new File([result.blob], `cropped.${extension}`, {
      type: result.blob.type,
    });

    // Throws on failure so the crop dialog can show the error and stay open.
    const url = await uploadImageFile(currentTaskId, file);

    const editor = editorRef.current;
    if (
      taskIdRef.current !== currentTaskId ||
      !editor ||
      !editor.contains(cropTarget.wrapper)
    ) {
      setImageCrop(null);
      return;
    }

    const preCropSrc = image.getAttribute("src")?.trim() ?? "";
    const restoreWidth = image.style.width;
    const restoreHeight = image.style.height;
    const canKeepOriginalReference =
      !pdfPreview && Boolean(preCropSrc)
        ? await fetchUserCanStoreAdditionalBytes(0)
        : false;

    const line = cropTarget.wrapper.closest(".detail-line");
    const maxWidth =
      line instanceof HTMLElement
        ? Math.max(
            1,
            line.clientWidth - (parseFloat(cropTarget.wrapper.style.marginLeft) || 0),
          )
        : Infinity;

    let nextWidth = Math.max(1, displayedRect.width * result.fractionX);
    let nextHeight = Math.max(1, displayedRect.height * result.fractionY);
    if (nextWidth > maxWidth) {
      nextHeight *= maxWidth / nextWidth;
      nextWidth = maxWidth;
    }

    image.removeAttribute("srcset");
    image.setAttribute("src", url);
    syncPdfPreviewSource(image, url);

    if (canKeepOriginalReference) {
      image.setAttribute("data-original-src", preCropSrc);
      image.setAttribute("data-can-restore-original", "true");
      if (restoreWidth) {
        image.setAttribute("data-restore-width", restoreWidth);
      } else {
        image.removeAttribute("data-restore-width");
      }
      if (restoreHeight) {
        image.setAttribute("data-restore-height", restoreHeight);
      } else {
        image.removeAttribute("data-restore-height");
      }
    } else if (!pdfPreview) {
      image.setAttribute("data-can-restore-original", "false");
    }

    if (!pdfPreview) {
      image.style.width = `${Math.round(nextWidth)}px`;
      image.style.height = `${Math.round(nextHeight)}px`;
      image.style.maxWidth = "100%";
    }

    setImageCrop(null);
    syncDetailImageControlLayout(cropTarget.wrapper);
    syncEditorContent();
    recordHistorySnapshot("Crop image");
    requestSave("flush");
    scheduleEditorHeightSync();
    updateLineControls();
    showImageEditToast("Image cropped");
  }

  async function handleImageExtractText(text: string) {
    const extractTarget = imageExtractText;
    const editor = editorRef.current;
    if (!extractTarget || !editor) {
      setImageExtractText(null);
      return;
    }

    if (!editor.contains(extractTarget.wrapper)) {
      setImageExtractText(null);
      return;
    }

    const pdfAttachment = getPdfAttachmentFromWrapper(extractTarget.wrapper);
    const inserted = insertPlainTextBelowImageWrapper(
      editor,
      extractTarget.wrapper,
      text,
    );
    setImageExtractText(null);
    if (pdfAttachment) {
      setPdfPreviewSessions((current) =>
        current.filter((session) => session.url !== pdfAttachment.url),
      );
    }
    syncEditorContent();
    recordHistorySnapshot("Extract text");
    requestSave("flush");
    scheduleEditorHeightSync(
      inserted ? { scrollActiveLineIntoView: true } : undefined,
    );
    if (inserted) {
      revealInsertedExtractText(editor);
    }
    updateLineControls();
  }

  async function handlePdfAnnotateApply(
    sessionId: string,
    sourceUrl: string,
    result: RenderedAnnotatedPdf,
  ) {
    const currentTaskId = taskIdRef.current;
    const editor = editorRef.current;
    if (!currentTaskId || !editor) {
      throw new Error("Could not save the annotated PDF.");
    }

    const wrapper = findPdfAttachmentWrapperByUrl(editor, sourceUrl);
    if (!wrapper) {
      throw new Error("Could not find this PDF in the note.");
    }

    const attachment = getPdfAttachmentFromWrapper(wrapper);
    if (!attachment) {
      throw new Error("Could not find this PDF in the note.");
    }

    const file = new File([result.blob], result.fileName || "document.pdf", {
      type: "application/pdf",
    });
    const uploaded = await uploadPdfFile(currentTaskId, file);

    if (
      taskIdRef.current !== currentTaskId ||
      !editorRef.current ||
      !editorRef.current.contains(wrapper)
    ) {
      throw new Error("The note changed while saving the PDF.");
    }

    const link = attachment.link;
    if (!link.getAttribute("data-original-href")) {
      const previousHref = link.getAttribute("href");
      if (previousHref) {
        link.setAttribute("data-original-href", previousHref);
      }
    }
    link.setAttribute("href", uploaded.url);
    if (uploaded.previewUrl) {
      link.setAttribute("data-detail-file-preview", uploaded.previewUrl);
      const previewImage = wrapper.querySelector(
        "img.detail-file-attachment-preview-image",
      );
      if (previewImage instanceof HTMLImageElement) {
        if (!previewImage.getAttribute("data-original-src")) {
          const previousPreview = previewImage.getAttribute("src");
          if (previousPreview) {
            previewImage.setAttribute("data-original-src", previousPreview);
          }
        }
        previewImage.removeAttribute("srcset");
        previewImage.setAttribute("src", uploaded.previewUrl);
      }
    }

    setPdfPreviewSessions((current) =>
      current.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              url: uploaded.url,
              displayName: uploaded.displayName || session.displayName,
            }
          : session,
      ),
    );

    syncEditorContent();
    recordHistorySnapshot("Add text to PDF");
    requestSave("flush");
    scheduleEditorHeightSync();
    updateLineControls();
    showImageEditToast("PDF annotated");
  }

  function handlePdfAnnotateRemoveApplied(
    sessionId: string,
    sourceUrl: string,
  ) {
    const editor = editorRef.current;
    if (!editor) return;

    const wrapper = findPdfAttachmentWrapperByUrl(editor, sourceUrl);
    if (!wrapper) return;

    const attachment = getPdfAttachmentFromWrapper(wrapper);
    if (!attachment) return;

    const originalHref = attachment.link.getAttribute("data-original-href")?.trim();
    if (!originalHref) return;

    let restoredUrl = originalHref;
    try {
      restoredUrl = new URL(originalHref, window.location.href).href;
    } catch {
      // Keep trimmed href as stored.
    }

    attachment.link.setAttribute("href", originalHref);
    attachment.link.removeAttribute("data-original-href");

    const previewImage = wrapper.querySelector(
      "img.detail-file-attachment-preview-image",
    );
    const originalPreview =
      previewImage instanceof HTMLImageElement
        ? previewImage.getAttribute("data-original-src")?.trim()
        : null;
    if (previewImage instanceof HTMLImageElement && originalPreview) {
      previewImage.removeAttribute("srcset");
      previewImage.setAttribute("src", originalPreview);
      previewImage.removeAttribute("data-original-src");
      attachment.link.setAttribute("data-detail-file-preview", originalPreview);
    }

    setPdfPreviewSessions((current) =>
      current.map((session) =>
        session.id === sessionId
          ? { ...session, url: restoredUrl }
          : session,
      ),
    );

    syncEditorContent();
    recordHistorySnapshot("Remove text from PDF");
    requestSave("flush");
    scheduleEditorHeightSync();
    updateLineControls();
    showImageEditToast("PDF annotations removed");
  }

  async function handleImageAnnotateApply(result: RenderedAnnotation) {
    const annotateTarget = imageAnnotate;
    const currentTaskId = taskIdRef.current;
    if (!annotateTarget || !currentTaskId) {
      setImageAnnotate(null);
      return;
    }

    const image = findControlledDetailImage(annotateTarget.wrapper);
    if (!image) {
      setImageAnnotate(null);
      return;
    }

    const extension =
      result.blob.type === "image/png"
        ? "png"
        : result.blob.type === "image/webp"
          ? "webp"
          : "jpg";
    const file = new File([result.blob], `annotated.${extension}`, {
      type: result.blob.type,
    });

    // Throws on failure so the annotate dialog can show the error and stay open.
    const url = await uploadImageFile(currentTaskId, file);

    const editor = editorRef.current;
    if (
      taskIdRef.current !== currentTaskId ||
      !editor ||
      !editor.contains(annotateTarget.wrapper)
    ) {
      setImageAnnotate(null);
      return;
    }

    // Same pixel dimensions as before, so the displayed size is left untouched.
    // Keep the very first un-annotated image so the text can be removed later.
    if (!image.getAttribute("data-original-src")) {
      const previousSrc = image.getAttribute("src");
      if (previousSrc) image.setAttribute("data-original-src", previousSrc);
    }
    image.removeAttribute("srcset");
    image.setAttribute("src", url);
    syncPdfPreviewSource(image, url);

    setImageAnnotate(null);
    syncDetailImageControlLayout(annotateTarget.wrapper);
    syncEditorContent();
    recordHistorySnapshot("Annotate image");
    requestSave("flush");
    scheduleEditorHeightSync();
    updateLineControls();
    showImageEditToast("Image annotated");
  }

  function handleImageAnnotateRemoveApplied() {
    const annotateTarget = imageAnnotate;
    const editor = editorRef.current;
    setImageAnnotate(null);
    if (!annotateTarget || !editor?.contains(annotateTarget.wrapper)) return;

    restoreDetailImageFromOriginalReference(annotateTarget.wrapper, {
      historyLabel: "Remove text from image",
    });
  }

  function restoreDetailImageFromOriginalReference(
    wrapper: HTMLElement,
    options?: {
      historyLabel?: string;
      toastMessage?: string;
    },
  ) {
    const editor = editorRef.current;
    if (!editor?.contains(wrapper)) return;

    const image = findControlledDetailImage(wrapper);
    if (!image) return;

    const originalSrc = image.getAttribute("data-original-src")?.trim();
    if (!originalSrc) return;
    if (image.getAttribute("data-can-restore-original") === "false") return;

    image.removeAttribute("srcset");
    image.setAttribute("src", originalSrc);
    syncPdfPreviewSource(image, originalSrc);

    const restoreWidth = image.getAttribute("data-restore-width");
    const restoreHeight = image.getAttribute("data-restore-height");
    if (restoreWidth) {
      image.style.width = restoreWidth;
    } else {
      image.style.removeProperty("width");
    }
    if (restoreHeight) {
      image.style.height = restoreHeight;
    } else {
      image.style.removeProperty("height");
    }

    image.removeAttribute("data-original-src");
    image.removeAttribute("data-restore-width");
    image.removeAttribute("data-restore-height");
    image.removeAttribute("data-can-restore-original");

    syncDetailImageControlLayout(wrapper);
    syncEditorContent();
    recordHistorySnapshot(options?.historyLabel ?? "Restore original image");
    requestSave("flush");
    scheduleEditorHeightSync();
    updateLineControls();
    if (options?.toastMessage) {
      showImageEditToast(options.toastMessage);
    }
  }

  function buildImageDeleteConfirmTargets(wrappers: HTMLElement[]) {
    const currentTaskId = taskIdRef.current;
    return wrappers.map((wrapper) => {
      if (wrapper.classList.contains("detail-file-attachment-wrapper")) {
        const link = wrapper.querySelector("a.detail-file-attachment");
        const href =
          link instanceof HTMLAnchorElement ? link.getAttribute("href") ?? "" : "";
        const displayName =
          link?.getAttribute("data-detail-file-name")?.trim() || "File";
        const previewSrc =
          link?.getAttribute("data-detail-file-preview")?.trim() ||
          wrapper.querySelector<HTMLImageElement>(
            ".detail-file-attachment-preview-image",
          )?.getAttribute("src")?.trim() ||
          "";
        const filename =
          currentTaskId && href
            ? extractTaskFileFilename(currentTaskId, href)
            : null;
        const previewImageFilename =
          currentTaskId && previewSrc
            ? extractTaskImageFilename(currentTaskId, previewSrc)
            : null;
        const isPdf = link?.getAttribute("data-detail-file") === "pdf";
        return {
          wrapper,
          filename,
          previewImageFilename,
          previewSrc,
          kind: "file" as const,
          displayName,
          isPdf,
        };
      }

      const image = wrapper.querySelector("img.detail-image");
      const imageSrc =
        image instanceof HTMLImageElement ? image.getAttribute("src") ?? "" : "";
      const previewSrc =
        image instanceof HTMLImageElement
          ? image.dataset.gifPlaySrc ||
            image.currentSrc ||
            imageSrc
          : "";
      const filenameSource =
        image instanceof HTMLImageElement
          ? image.dataset.gifPlaySrc || imageSrc
          : imageSrc;
      const filename =
        currentTaskId && filenameSource
          ? extractTaskImageFilename(currentTaskId, filenameSource)
          : null;
      return {
        wrapper,
        filename,
        previewSrc,
        kind: "image" as const,
      };
    });
  }

  function openImageDeleteConfirm(wrappers: HTMLElement[]) {
    if (wrappers.length === 0) return;
    setImageDeleteConfirm({
      targets: buildImageDeleteConfirmTargets(wrappers),
    });
  }
  openImageDeleteConfirmRef.current = openImageDeleteConfirm;

  function confirmPendingImageDelete() {
    const pending = imageDeleteConfirm;
    const editor = editorRef.current;
    setImageDeleteConfirm(null);
    if (!pending?.targets.length || !editor) return;

    const currentTaskId = taskIdRef.current;
    const imageFilenames: string[] = [];
    const fileFilenames: string[] = [];
    let removedAny = false;

    for (const target of pending.targets) {
      if (!editor.contains(target.wrapper)) continue;

      const removed = removeImageWrapper(editor, target.wrapper);
      if (!removed) continue;

      removedAny = true;
      if (target.kind === "file") {
        if (target.filename) {
          fileFilenames.push(target.filename);
        }
        if (target.previewImageFilename) {
          imageFilenames.push(target.previewImageFilename);
        }
      } else if (target.filename) {
        imageFilenames.push(target.filename);
      }
    }

    if (!removedAny) return;

    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) {
      selection.removeAllRanges();
    }

    syncEditorContent();
    const removedImages = pending.targets.some(
      (target) => target.kind === "image",
    );
    const removedFiles = pending.targets.some((target) => target.kind === "file");
    recordHistorySnapshot(
      pending.targets.length > 1
        ? removedImages && removedFiles
          ? "Remove attachments"
          : removedFiles
            ? "Remove files"
            : "Remove images"
        : removedFiles
          ? "Remove file"
          : "Remove image",
    );
    requestSave("flush");
    updateLineControls();

    if (currentTaskId) {
      if (imageFilenames.length > 0 || fileFilenames.length > 0) {
        void (async () => {
          await waitForSaveIdle();
          if (taskIdRef.current !== currentTaskId) return;
          for (const imageFilename of imageFilenames) {
            try {
              await deleteUploadedTaskImage(currentTaskId, imageFilename);
            } catch {
              // File cleanup is best-effort; content save is the source of truth.
            }
          }
          for (const fileFilename of fileFilenames) {
            try {
              await deleteUploadedTaskFile(currentTaskId, fileFilename);
            } catch {
              // File cleanup is best-effort; content save is the source of truth.
            }
          }
        })();
      }
    }
  }

  function runDetailImageControlAction(
    action: DetailImageControlAction,
    wrapper: HTMLElement,
  ) {
    const editor = editorRef.current;

    if (action === "more") {
      toggleDetailImageControlsExpanded(wrapper);
      return;
    }

    if (editor) {
      collapseDetailImageControlsExpanded(editor);
    }

    if (action === "annotate") {
      const image = findControlledDetailImage(wrapper);
      if (!image) return;

      const imageSrc = image.currentSrc || image.getAttribute("src") || "";
      if (!imageSrc || !isAnnotatableImageSrc(imageSrc)) return;

      setImageAnnotate({ wrapper, src: imageSrc });
      return;
    }

    if (action === "extract-text") {
      if (getPdfAttachmentFromWrapper(wrapper)) {
        openDetailPdfPreviewFromWrapper(wrapper, {
          startInExtractTextMode: true,
        });
        return;
      }

      const image = findControlledDetailImage(wrapper);
      if (!image) return;

      const imageSrc = image.currentSrc || image.getAttribute("src") || "";
      if (!imageSrc || !isOcrExtractableImageSrc(imageSrc)) return;

      setImageExtractText({ wrapper, src: imageSrc });
      return;
    }

    if (action === "pdf-open-tab") {
      const attachment = getPdfAttachmentFromWrapper(wrapper);
      if (attachment) {
        window.open(attachment.url, "_blank", "noopener,noreferrer");
      }
      return;
    }

    if (action === "pdf-annotate") {
      openDetailPdfPreviewFromWrapper(wrapper, { startInAnnotateMode: true });
      return;
    }

    if (action === "pdf-download") {
      const attachment = getPdfAttachmentFromWrapper(wrapper);
      if (!attachment) return;
      void downloadFileFromUrl(attachment.url, attachment.displayName);
      return;
    }

    if (action === "crop") {
      const image = findControlledDetailImage(wrapper);
      if (!image) return;

      const imageSrc = image.currentSrc || image.getAttribute("src") || "";
      if (!imageSrc || !isCroppableImageSrc(imageSrc)) return;

      setImageCrop({ wrapper, src: imageSrc });
      return;
    }

    if (action === "restore-original") {
      restoreDetailImageFromOriginalReference(wrapper, {
        toastMessage: "Original image restored",
      });
      return;
    }

    if (action === "gif-toggle") {
      const image = wrapper.querySelector("img.detail-image");
      if (!(image instanceof HTMLImageElement)) return;

      toggleDetailGifPlayback(image);
      return;
    }

    if (action === "delete") {
      openImageDeleteConfirm([wrapper]);
    }
  }

  const runDetailImageControlActionRef = useRef(runDetailImageControlAction);
  runDetailImageControlActionRef.current = runDetailImageControlAction;

  useEffect(() => {
    setDetailImageControlDispatch((action, { wrapper }) => {
      runDetailImageControlActionRef.current(action, wrapper);
    });
    return () => setDetailImageControlDispatch(null);
  }, []);

  function handleEditorClick(event: React.MouseEvent<HTMLDivElement>) {
    const editor = editorRef.current;
    if (!editor) return;

    if (isDetailImageControlPointerTarget(event.target)) {
      // Fallback for toolbar controls inside contenteditable: the dedicated
      // button listener may be missing after HTML hydrate/clone.
      event.preventDefault();
      event.stopPropagation();
      dispatchDetailImageControlFromEventTarget(event.target);
      return;
    }

    const insideExpandedImageToolbar = (event.target as HTMLElement).closest(
      '.detail-image-wrapper[data-image-controls-expanded="true"] .detail-image-controls-toolbar',
    );
    if (!insideExpandedImageToolbar) {
      collapseDetailImageControlsExpanded(editor);
    }

    const clickedLine = (event.target as HTMLElement).closest(".detail-line");
    if (
      clickedLine instanceof HTMLElement &&
      shouldToggleChecklistLine(clickedLine, event.clientX, event.target)
    ) {
      event.preventDefault();
      toggleChecklistLine(clickedLine);
      syncEditorContent();
      recordHistorySnapshot("Checklist item");
      scheduleAutoSave();
      return;
    }

    const link = findDetailLinkFromTarget(event.target, editor);
    if (link && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      openDetailLinkInNewTab(link);
      return;
    }

    const pdfWrapper = resolvePdfAttachmentWrapper(event.target, editor);
    if (pdfWrapper && editor.contains(pdfWrapper)) {
      if (
        (event.target as HTMLElement).closest(
          "[data-pdf-preview-resize], .detail-pdf-preview-resize-handle",
        )
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (suppressPdfPreviewClickRef.current) {
        clearPdfPreviewClickSuppress();
        return;
      }
      openDetailPdfPreviewFromWrapper(pdfWrapper);
      return;
    }

    const imageWrapperClick = (event.target as HTMLElement).closest(
      ".detail-image-wrapper",
    );
    if (
      imageWrapperClick instanceof HTMLElement &&
      !(event.target as HTMLElement).closest("[data-resize]") &&
      !(event.target as HTMLElement).closest(".detail-file-attachment-wrapper")
    ) {
      const legacyPdfWrapper =
        resolvePdfAttachmentWrapper(imageWrapperClick, editor) ??
        resolvePdfAttachmentWrapper(event.target, editor);
      if (legacyPdfWrapper && editor.contains(legacyPdfWrapper)) {
        event.preventDefault();
        event.stopPropagation();
        if (!suppressPdfPreviewClickRef.current) {
          openDetailPdfPreviewFromWrapper(legacyPdfWrapper);
        } else {
          clearPdfPreviewClickSuppress();
        }
        return;
      }

      if (suppressImageLightboxClickRef.current) {
        suppressImageLightboxClickRef.current = false;
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      openDetailImageLightboxFromWrapper(imageWrapperClick);
      return;
    }

    if (
      clickedLine instanceof HTMLElement &&
      !isTitleLine(editor, clickedLine) &&
      shouldPlaceCaretAtLineStart(editor, clickedLine)
    ) {
      scheduleCaretAtLineStart(editor, clickedLine);
    }

    if (task?.isNote) {
      syncFormatMenuFontState();
    }
  }

  function clearDateMenuHoverOpenTimer() {
    if (dateMenuHoverOpenTimerRef.current !== null) {
      window.clearTimeout(dateMenuHoverOpenTimerRef.current);
      dateMenuHoverOpenTimerRef.current = null;
    }
  }

  function clearDateMenuCloseTimer() {
    if (dateMenuCloseTimerRef.current !== null) {
      window.clearTimeout(dateMenuCloseTimerRef.current);
      dateMenuCloseTimerRef.current = null;
    }
    disarmTaskDatePickerHoverDismiss();
  }

  function openDateMenu() {
    if (!task) return;

    clearDateMenuHoverOpenTimer();
    clearDateMenuCloseTimer();
    dateMenuOpenFromClickRef.current = false;
    if (isModalLayout && dateButtonRef.current) {
      setDateMenuPosition(
        computeTaskDatePickerMenuPosition(dateButtonRef.current),
      );
    }
    setIsDateMenuOpen(true);
  }

  function handleDatePickerDateInputFocusChange(focused: boolean) {
    isDatePickerDateInputFocusedRef.current = focused;
    if (focused) {
      clearDateMenuCloseTimer();
    }
  }

  function scheduleDateMenuClose(
    initialClientX?: number,
    initialClientY?: number,
  ) {
    if (
      isRecurrenceMenuOpenRef.current ||
      isReminderMenuOpenRef.current ||
      isTimeMenuOpenRef.current
    ) {
      return;
    }

    clearDateMenuCloseTimer();

    armTaskDatePickerHoverDismiss(
      () => {
        blurTaskDatePickerDateInput();
        isDatePickerDateInputFocusedRef.current = false;
        setIsDateMenuOpen(false);
      },
      {
        extraElements: () => [dateButtonRef.current],
        shouldDismiss: () =>
          !isRecurrenceMenuOpenRef.current &&
          !isReminderMenuOpenRef.current &&
          !isTimeMenuOpenRef.current,
        initialClientX,
        initialClientY,
      },
    );
  }

  function isMovingWithinDateMenuSurface(relatedTarget: EventTarget | null) {
    if (!(relatedTarget instanceof Node)) return false;

    return (
      dateMenuRef.current?.contains(relatedTarget) === true ||
      dateButtonRef.current?.contains(relatedTarget) === true ||
      (relatedTarget instanceof Element &&
        (relatedTarget.closest("[data-task-time-menu]") !== null ||
          relatedTarget.closest("[data-task-date-picker-menu]") !== null ||
          relatedTarget.closest("[data-task-date-picker-root]") !== null))
    );
  }

  function handleDateMenuMouseLeave(event: React.MouseEvent) {
    clearDateMenuHoverOpenTimer();
    if (isMovingWithinDateMenuSurface(event.relatedTarget)) return;

    dateMenuHoverDismissedRef.current = false;
    scheduleDateMenuClose(event.clientX, event.clientY);
  }

  function handleDatePickerMouseLeave(event: React.MouseEvent) {
    if (isMovingWithinDateMenuSurface(event.relatedTarget)) return;
    scheduleDateMenuClose(event.clientX, event.clientY);
  }

  function handleDateMenuMouseEnter() {
    if (isModalLayout) {
      if (isDateMenuOpen) {
        clearDateMenuCloseTimer();
        return;
      }

      clearDateMenuHoverOpenTimer();
      dateMenuHoverOpenTimerRef.current = window.setTimeout(() => {
        dateMenuHoverOpenTimerRef.current = null;
        openDateMenu();
      }, DATE_MENU_MODAL_HOVER_OPEN_MS);
      return;
    }

    if (dateMenuHoverDismissedRef.current) return;
    openDateMenu();
  }

  function handleDateMenuPointerEnter() {
    handleDateMenuMouseEnter();
  }

  function handleDateButtonClick() {
    if (!task) return;

    clearDateMenuCloseTimer();
    setIsDateMenuOpen((open) => {
      if (open) {
        // Prevent an immediate reopen while the pointer is still over the button.
        if (!isModalLayout) {
          dateMenuHoverDismissedRef.current = true;
        }
        dateMenuOpenFromClickRef.current = false;
      } else {
        dateMenuHoverDismissedRef.current = false;
        dateMenuOpenFromClickRef.current = true;
      }
      return !open;
    });
  }

  async function handleClearDueDateAndTime() {
    if (!task) return;

    recordTaskScheduleUndoSnapshot();
    try {
      const updated = await updateTaskDueDate(task.id, null);
      let dueTimeMinutes = updated.dueTimeMinutes;
      let dueDurationMinutes = updated.dueDurationMinutes;
      let dueTimeZone = normalizeDueTimeZone(updated.dueTimeZone);

      if (dueTimeMinutes !== null) {
        const timeUpdated = await updateTaskDueTime(task.id, {
          dueTimeMinutes: null,
          dueDurationMinutes: null,
          dueTimeZone: "floating",
        });
        dueTimeMinutes = timeUpdated.dueTimeMinutes;
        dueDurationMinutes = timeUpdated.dueDurationMinutes;
        dueTimeZone = normalizeDueTimeZone(timeUpdated.dueTimeZone);
      }

      if (task.recurrenceRule) {
        await handleSaveRecurrence(null, { skipUndoRecord: true });
      } else {
        onRecurrenceUpdated?.(task.id, null);
      }

      setTask((current) => {
        if (!current) return current;

        taskDetailsCache.set(task.id, {
          id: task.id,
          name: current.name,
          completed: current.completed,
          isNote: current.isNote,
          details: savedDetailsRef.current,
          dueDate: null,
          dueTimeMinutes,
          dueDurationMinutes,
          dueTimeZone,
          recurrenceRule: null,
        });

        return {
          ...current,
          dueDate: null,
          dueTimeMinutes,
          dueDurationMinutes,
          dueTimeZone,
          recurrenceRule: null,
        };
      });

      onDueDateUpdated(task.id, null, {
        dueTimeMinutes,
        dueDurationMinutes,
        dueTimeZone,
      });
      taskReminderByIdRef.current.delete(task.id);
      setTaskReminderOptionId(null);
      clearDateMenuCloseTimer();
      setIsDateMenuOpen(false);
      setMetadataError(null);
    } catch {
      setMetadataError("Could not clear the date and time.");
    }
  }

  async function handleSelectDueDate(dateValue: string | null) {
    if (!task) return;

    recordTaskScheduleUndoSnapshot();
    try {
      const updated = await updateTaskDueDate(task.id, dateValue);
      const dueDate = updated.dueDate
        ? new Date(updated.dueDate).toISOString()
        : null;

      setTask((current) =>
        current
          ? {
              ...current,
              dueDate,
              dueTimeMinutes: updated.dueTimeMinutes,
              dueDurationMinutes: updated.dueDurationMinutes,
              dueTimeZone: updated.dueTimeZone,
            }
          : current,
      );
      onDueDateUpdated(task.id, dueDate, {
        dueTimeMinutes: updated.dueTimeMinutes,
        dueDurationMinutes: updated.dueDurationMinutes,
        dueTimeZone: updated.dueTimeZone,
      });
      if (dateValue === null) {
        clearDateMenuCloseTimer();
        setIsDateMenuOpen(false);
      } else {
        clearDateMenuCloseTimer();
      }
      setMetadataError(null);
    } catch {
      setMetadataError("Could not update the due date.");
    }
  }

  async function handleSaveRecurrence(
    rule: TaskRecurrenceRule | null,
    options?: { skipUndoRecord?: boolean },
  ) {
    if (!task) return;

    if (!options?.skipUndoRecord) {
      recordTaskScheduleUndoSnapshot();
    }
    try {
      if (onSaveTaskRecurrence) {
        await onSaveTaskRecurrence(task.id, rule);
      } else {
        const updated = await updateTaskRecurrence(task.id, rule);
        onRecurrenceUpdated?.(task.id, updated.recurrenceRule);
      }

      const nextRecurrenceRule = serializeRecurrenceRule(rule);
      invalidateTaskDetailsFetchCache(task.id);
      setTask((current) => {
        if (!current) return current;

        taskDetailsCache.set(task.id, {
          id: task.id,
          name: current.name,
          completed: current.completed,
          isNote: current.isNote,
          details: savedDetailsRef.current,
          dueDate: current.dueDate,
          dueTimeMinutes: current.dueTimeMinutes,
          dueDurationMinutes: current.dueDurationMinutes,
          dueTimeZone: current.dueTimeZone,
          recurrenceRule: nextRecurrenceRule,
        });

        return {
          ...current,
          recurrenceRule: nextRecurrenceRule,
        };
      });
      if (!onSaveTaskRecurrence) {
        onRecurrenceUpdated?.(task.id, nextRecurrenceRule);
      }
      setMetadataError(null);
    } catch {
      setMetadataError("Could not update repeat settings.");
    }
  }

  async function handleSaveDueTime(
    dueTime: TaskDueTime,
    options?: { keepOpen?: boolean },
  ) {
    if (!task) return;

    recordTaskScheduleUndoSnapshot();
    try {
      const implicitDateKey = implicitDueDateKeyWhenSchedulingTime(
        task.dueDate,
        dueTime.dueTimeMinutes,
      );

      if (implicitDateKey) {
        const updated = await updateTaskDueDateAndTime(
          task.id,
          implicitDateKey,
          dueTime,
        );
        const dueDate = updated.dueDate
          ? new Date(updated.dueDate).toISOString()
          : null;

        setTask((current) =>
          current
            ? {
                ...current,
                dueDate,
                dueTimeMinutes: updated.dueTimeMinutes,
                dueDurationMinutes: updated.dueDurationMinutes,
                dueTimeZone: updated.dueTimeZone,
              }
            : current,
        );
        onDueDateUpdated(task.id, dueDate, {
          dueTimeMinutes: updated.dueTimeMinutes,
          dueDurationMinutes: updated.dueDurationMinutes,
          dueTimeZone: updated.dueTimeZone,
        });
      } else {
        const updated = await updateTaskDueTime(task.id, dueTime);

        setTask((current) =>
          current
            ? {
                ...current,
                dueTimeMinutes: updated.dueTimeMinutes,
                dueDurationMinutes: updated.dueDurationMinutes,
                dueTimeZone: updated.dueTimeZone,
              }
            : current,
        );
        onDueDateUpdated(task.id, task.dueDate, {
          dueTimeMinutes: updated.dueTimeMinutes,
          dueDurationMinutes: updated.dueDurationMinutes,
          dueTimeZone: updated.dueTimeZone,
        });
      }
      if (!options?.keepOpen) {
        clearDateMenuCloseTimer();
      setIsDateMenuOpen(false);
      }
      setMetadataError(null);
    } catch {
      setMetadataError("Could not update the due time.");
    }
  }

  const dueDateLabel = task ? formatDueDateLabel(task.dueDate) : null;
  const dueTimeLabel = task
    ? formatDueTimeRange(
        task.dueTimeMinutes,
        task.dueDurationMinutes,
        timeFormatPreference,
      )
    : null;
  const hasScheduleButtonValue = Boolean(dueDateLabel || dueTimeLabel);
  const dueTimeOnlyOnButton = Boolean(dueTimeLabel && !dueDateLabel);
  const recurringModalDateTimeButton =
    isModalLayout &&
    isRecurringCalendarModal &&
    Boolean(dueDateLabel) &&
    Boolean(dueTimeLabel);
  const taskRepeats = task
    ? Boolean(parseRecurrenceRule(task.recurrenceRule))
    : false;
  const showModalMarkComplete =
    isModalLayout &&
    !modalCreateAction &&
    Boolean(
      (onMarkTaskComplete || onToggleTask) &&
        task &&
        !task.completed &&
        !task.isNote,
    );
  const showModalFormatToggle =
    isModalLayout &&
    Boolean(task && !task.isNote) &&
    !hideModalFormatToggle;
  const showTaskDatePickerHeader = Boolean(task);
  const showNoteActionsMenu = Boolean(
    !isModalLayout &&
      task?.isNote &&
      noteMenu &&
      noteMenu.task.id === task.id,
  );

  const notePdfDownloadLabel = useMemo(() => {
    if (!task?.isNote) return "Download PDF";
    const editor = editorRef.current;
    if (!editor) return "Export as PDF";
    const attachmentCount = collectNotePdfAttachments(editor).length;
    if (attachmentCount > 1) return `Download PDFs (${attachmentCount})`;
    if (attachmentCount === 1) return "Download PDF";
    return "Export as PDF";
  }, [noteMenuView, task?.id, task?.isNote]);

  const clearNoteMenuOpenTimer = useCallback(() => {
    if (noteMenuOpenTimerRef.current !== null) {
      window.clearTimeout(noteMenuOpenTimerRef.current);
      noteMenuOpenTimerRef.current = null;
    }
  }, []);

  const clearNoteMenuCloseTimer = useCallback(() => {
    if (noteMenuCloseTimerRef.current !== null) {
      window.clearTimeout(noteMenuCloseTimerRef.current);
      noteMenuCloseTimerRef.current = null;
    }
  }, []);

  const closeNoteActionsMenu = useCallback(() => {
    clearNoteMenuOpenTimer();
    clearNoteMenuCloseTimer();
    hoverOpenedNoteMenuRef.current = false;
    setNoteMenuView(null);
    setNoteMenuMoveQuery("");
    setNoteMenuLabelQuery("");
    setIsNoteMenuLabelSubmitting(false);
  }, [clearNoteMenuCloseTimer, clearNoteMenuOpenTimer]);

  const handleNoteDownloadPdf = useCallback(async () => {
    if (!task?.isNote) return;
    const editor = editorRef.current;
    if (!editor) return;

    const attachments = collectNotePdfAttachments(editor);
    try {
      if (attachments.length > 0) {
        await downloadNotePdfAttachments(attachments);
      } else {
        exportNoteEditorAsPdf(task.name, editor.innerHTML);
      }
      closeNoteActionsMenu();
    } catch (error) {
      console.warn("Failed to download or export PDF:", error);
    }
  }, [closeNoteActionsMenu, task?.id, task?.isNote, task?.name]);

  const openNoteActionsMenu = useCallback(
    (options?: { fromHover?: boolean }) => {
      const button = noteMenuButtonRef.current;
      if (!button || !noteMenu) return;
      if (noteMenuView !== null) return;

      setNoteMenuAssignedLabelIds(
        noteMenu.task.labels.map((label) => label.id),
      );
      setNoteMenuMoveQuery("");
      setNoteMenuLabelQuery("");
      setNoteMenuView("main");
      hoverOpenedNoteMenuRef.current = options?.fromHover === true;
    },
    [noteMenu, noteMenuView],
  );

  const hoverOpenNoteActionsMenu = useCallback(() => {
    clearNoteMenuCloseTimer();
    if (noteMenuView !== null) return;

    clearNoteMenuOpenTimer();
    noteMenuOpenTimerRef.current = window.setTimeout(() => {
      noteMenuOpenTimerRef.current = null;
      openNoteActionsMenu({ fromHover: true });
    }, NOTE_ACTIONS_MENU_HOVER_OPEN_MS);
  }, [clearNoteMenuCloseTimer, clearNoteMenuOpenTimer, noteMenuView, openNoteActionsMenu]);

  const scheduleCloseNoteActionsMenu = useCallback(() => {
    clearNoteMenuOpenTimer();
    clearNoteMenuCloseTimer();
    if (!hoverOpenedNoteMenuRef.current) return;

    noteMenuCloseTimerRef.current = window.setTimeout(() => {
      noteMenuCloseTimerRef.current = null;
      if (!hoverOpenedNoteMenuRef.current) return;
      closeNoteActionsMenu();
    }, NOTE_ACTIONS_MENU_HOVER_CLOSE_MS);
  }, [clearNoteMenuCloseTimer, clearNoteMenuOpenTimer, closeNoteActionsMenu]);

  const pinHoverOpenedNoteActionsMenu = useCallback(() => {
    clearNoteMenuOpenTimer();
    clearNoteMenuCloseTimer();
    hoverOpenedNoteMenuRef.current = false;
  }, [clearNoteMenuCloseTimer, clearNoteMenuOpenTimer]);

  const toggleNoteActionsMenu = useCallback(() => {
    const button = noteMenuButtonRef.current;
    if (!button || !noteMenu) return;

    if (noteMenuView !== null) {
      if (hoverOpenedNoteMenuRef.current) {
        pinHoverOpenedNoteActionsMenu();
        return;
      }
      closeNoteActionsMenu();
      return;
    }

    openNoteActionsMenu({ fromHover: false });
  }, [
    closeNoteActionsMenu,
    noteMenu,
    noteMenuView,
    openNoteActionsMenu,
    pinHoverOpenedNoteActionsMenu,
  ]);

  const handleNoteMenuToggleLabel = useCallback(
    async (labelId: string) => {
      if (!noteMenu) return;

      let nextAssigned = false;
      setNoteMenuAssignedLabelIds((current) => {
        const isAssigned = current.includes(labelId);
        nextAssigned = !isAssigned;
        return isAssigned
          ? current.filter((id) => id !== labelId)
          : [...current, labelId];
      });
      setIsNoteMenuLabelSubmitting(true);

      try {
        const updatedTags = await noteMenu.onToggleTaskLabel(
          labelId,
          nextAssigned,
        );
        if (updatedTags) {
          setNoteMenuAssignedLabelIds(updatedTags.map((tag) => tag.id));
        }
      } catch {
        setNoteMenuAssignedLabelIds((current) =>
          nextAssigned
            ? current.filter((id) => id !== labelId)
            : current.includes(labelId)
              ? current
              : [...current, labelId],
        );
      } finally {
        setIsNoteMenuLabelSubmitting(false);
      }
    },
    [noteMenu],
  );

  const handleNoteMenuCreateLabel = useCallback(
    async (label: string, color: string) => {
      if (!noteMenu) return;

      setIsNoteMenuLabelSubmitting(true);
      try {
        await noteMenu.onCreateLabel(label, color);
        setNoteMenuLabelQuery("");
      } catch {
        return;
      } finally {
        setIsNoteMenuLabelSubmitting(false);
      }
    },
    [noteMenu],
  );

  useEffect(() => {
    closeNoteActionsMenu();
  }, [taskId, closeNoteActionsMenu]);

  useEffect(() => {
    if (!showNoteActionsMenu || noteMenuView === null) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (noteMenuRef.current?.contains(target)) return;
      if (noteMenuButtonRef.current?.contains(target)) return;
      closeNoteActionsMenu();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeNoteActionsMenu();
      }
    }

    document.addEventListener("mousedown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [closeNoteActionsMenu, noteMenuView, showNoteActionsMenu]);

  useEffect(() => {
    if (!detailsFullscreen || !onExitDetailsFullscreen) return;
    const exitDetailsFullscreen: () => void = onExitDetailsFullscreen;

    function hasOpenFullscreenEscapeOverlay() {
      if (isVersionHistoryOpen) return true;
      if (isImageLightboxOpen) return true;
      if (isDateMenuOpen) return true;
      if (isRecurrenceMenuOpenRef.current) return true;
      if (isReminderMenuOpenRef.current) return true;
      if (isTimeMenuOpenRef.current) return true;
      if (formatMenu) return true;
      if (addBlockMenu) return true;
      if (slashCommandMenu) return true;
      if (showNoteActionsMenu && noteMenuView !== null) return true;
      return false;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (hasOpenFullscreenEscapeOverlay()) return;

      event.preventDefault();
      exitDetailsFullscreen();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    addBlockMenu,
    detailsFullscreen,
    formatMenu,
    isDateMenuOpen,
    isImageLightboxOpen,
    isVersionHistoryOpen,
    noteMenuView,
    onExitDetailsFullscreen,
    showNoteActionsMenu,
    slashCommandMenu,
  ]);

  const openNoteMenuLabelView = useCallback(() => {
    if (!noteMenu) return;

    setNoteMenuAssignedLabelIds(
      noteMenu.task.labels.map((label) => label.id),
    );
    setNoteMenuView("label");
  }, [noteMenu]);

  function renderModalTaskNavigationButtons() {
    if (!isModalLayout || !modalTaskNavigation) return null;

    const {
      canGoPrevious,
      canGoNext,
      previousTaskTitle,
      nextTaskTitle,
      previousTaskId,
      nextTaskId,
      onNavigationPreviewChange,
      onPrevious,
      onNext,
    } = modalTaskNavigation;

    function showNavigationPreview(
      targetTaskId: string | null,
      anchorElement: HTMLElement,
    ) {
      if (!targetTaskId || !onNavigationPreviewChange) return;
      onNavigationPreviewChange(
        targetTaskId,
        anchorElement.getBoundingClientRect(),
      );
    }

    return (
      <div
        className={`flex items-center gap-0.5 ${isRecurringCalendarModal ? "mr-2" : "mr-3"}`}
      >
        <div
          className="group/prev-task relative"
          onPointerEnter={(event) => {
            if (canGoPrevious && previousTaskId) {
              showNavigationPreview(previousTaskId, event.currentTarget);
            }
          }}
          onPointerLeave={() => onNavigationPreviewChange?.(null)}
        >
          <button
            type="button"
            aria-label={
              previousTaskTitle
                ? `Previous task: ${previousTaskTitle}`
                : "Previous task"
            }
            disabled={!canGoPrevious}
            onClick={() => onPrevious?.()}
            onMouseEnter={(event) => {
              if (canGoPrevious && previousTaskId) {
                showNavigationPreview(previousTaskId, event.currentTarget);
              }
            }}
            onFocus={(event) => {
              if (canGoPrevious && previousTaskId) {
                showNavigationPreview(previousTaskId, event.currentTarget);
              }
            }}
            onBlur={() => onNavigationPreviewChange?.(null)}
            className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} rounded-full text-zinc-500 transition-colors hover:text-zinc-800 disabled:pointer-events-none disabled:opacity-35 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS} ${
              canGoPrevious ? "cursor-pointer" : "cursor-not-allowed"
            }`}
          >
            <MdKeyboardArrowUp className="size-[21px] text-[#858585]"/>
          </button>
        </div>
        <div
          className="group/next-task relative"
          onPointerEnter={(event) => {
            if (canGoNext && nextTaskId) {
              showNavigationPreview(nextTaskId, event.currentTarget);
            }
          }}
          onPointerLeave={() => onNavigationPreviewChange?.(null)}
        >
          <button
            type="button"
            aria-label={
              nextTaskTitle ? `Next task: ${nextTaskTitle}` : "Next task"
            }
            disabled={!canGoNext}
            onClick={() => onNext?.()}
            onMouseEnter={(event) => {
              if (canGoNext && nextTaskId) {
                showNavigationPreview(nextTaskId, event.currentTarget);
              }
            }}
            onFocus={(event) => {
              if (canGoNext && nextTaskId) {
                showNavigationPreview(nextTaskId, event.currentTarget);
              }
            }}
            onBlur={() => onNavigationPreviewChange?.(null)}
            className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} rounded-full text-zinc-500 transition-colors hover:text-zinc-800 disabled:pointer-events-none disabled:opacity-35 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS} ${
              canGoNext ? "cursor-pointer" : "cursor-not-allowed"
            }`}
          >
            <MdOutlineKeyboardArrowDown
              className="size-[21px] text-[#858585]"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    );
  }

  function renderHeaderQuickFormatButtons() {
    if (!task || !showHeaderTypographyFormatting || hideModalHeaderInlineFormatting) {
      return null;
    }

    return (
      <div
        className={`${TASK_DETAILS_HEADER_FORMAT_ROW_CLASS} ml-1 gap-0.5`}
        onMouseDown={rememberHeaderFormatSelectionOnPointerDown}
      >
        <button
          type="button"
          aria-label="Bold"
          aria-pressed={formatMenuInlineFormats.bold}
          className={`${HEADER_QUICK_BOLD_ITALIC_BUTTON_CLASS} ${
            formatMenuInlineFormats.bold
              ? FORMAT_TOOLBAR_BOLD_ITALIC_ACTIVE_CLASS
              : ""
          }`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => handleHeaderQuickFormatApply("bold")}
        >
          <span
            className={`${TASK_DETAILS_HEADER_FORMAT_GLYPH_CLASS} text-[15.5px] pt-[2px] font-bold`}
          >
            B
          </span>
        </button>
        <button
          type="button"
          aria-label="Italic"
          aria-pressed={formatMenuInlineFormats.italic}
          className={`${HEADER_QUICK_BOLD_ITALIC_BUTTON_CLASS} ${
            formatMenuInlineFormats.italic
              ? FORMAT_TOOLBAR_BOLD_ITALIC_ACTIVE_CLASS
              : ""
          }`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => handleHeaderQuickFormatApply("italic")}
        >
          <HiItalic
            className={TASK_DETAILS_HEADER_FORMAT_ITALIC_ICON_CLASS}
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          aria-label="Checklist"
          aria-pressed={formatMenuListLineType === "checklist"}
          className={`${HEADER_QUICK_FORMAT_BUTTON_CLASS} ${
            formatMenuListLineType === "checklist"
              ? FORMAT_TOOLBAR_BOLD_ITALIC_ACTIVE_CLASS
              : ""
          }`}
          onClick={handleHeaderChecklistApply}
        >
          <VscChecklist
            className={`${TASK_DETAILS_HEADER_FORMAT_ICON_CLASS} text-zinc-400`}
            aria-hidden="true"
          />
        </button>
      </div>
    );
  }

  const hasRecurringCompleteScope = Boolean(
    task &&
      recurrenceOccurrenceDateKey &&
      onCompleteRecurringOccurrence &&
      onMarkTaskComplete &&
      parseRecurrenceRule(task.recurrenceRule),
  );

  function markCompleteToggleOptions(): ToggleTaskOptions | undefined {
    const anchor = undoAnchorRectFromElement(
      isModalLayout
        ? markCompleteScopeAnchorRef.current
        : markCompleteButtonRef.current,
    );
    return anchor ? { undoAnchor: anchor } : undefined;
  }

  function handleModalMarkCompleteClick() {
    if (!task) return;

    if (hasRecurringCompleteScope) {
      setRecurringCompleteScopeOpen(true);
      return;
    }

    if (onMarkTaskComplete) {
      void onMarkTaskComplete(task.id);
      return;
    }
    onToggleTask?.(task.id, markCompleteToggleOptions());
  }

  function handleCompleteRecurringOccurrence() {
    setRecurringCompleteScopeOpen(false);
    if (
      !task ||
      !recurrenceOccurrenceDateKey ||
      !onCompleteRecurringOccurrence
    ) {
      return;
    }
    void Promise.resolve(
      onCompleteRecurringOccurrence(task.id, recurrenceOccurrenceDateKey),
    );
  }

  function handleCompleteAllFollowingRecurringTasks() {
    setRecurringCompleteScopeOpen(false);
    if (!task || !onMarkTaskComplete) return;
    void onMarkTaskComplete(task.id);
  }

  const showRecurringContentUpdateButton = Boolean(
    deferRecurringModalContentAutoSave &&
      recurringContentDirty &&
      !modalCreateAction &&
      task &&
      !task.isNote,
  );

  function handleRecurringContentUpdateClick() {
    if (!showRecurringContentUpdateButton) return;

    if (deferRecurringModalContentAutoSave && recurrenceOccurrenceDateKey) {
      setRecurringContentSaveScopeOpen(true);
      return;
    }

    requestSave("immediate");
  }

  function commitRecurringContentSave() {
    setRecurringContentSaveScopeOpen(false);
    requestSave("immediate");
  }

  function renderModalCreateButton(className = "") {
    if (!modalCreateAction) return null;

    return (
      <button
        type="button"
        disabled={
          modalCreateAction.disabled === true ||
          saveStatus === "loading" ||
          !modalCreateHasTitle
        }
        onClick={() => {
          if (!modalCreateHasTitle) return;
          void modalCreateAction.onClick();
        }}
        className={`flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent bg-[#688bd0] py-[5px] pl-3 pr-3 text-[12px] font-medium text-white transition-colors hover:bg-[#3f68bd] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#688bd0] dark:hover:bg-[#3f68bd] ${className}`}
      >
        {modalCreateAction.label}
      </button>
    );
  }

  function renderModalHeaderActions() {
    if (!isModalLayout || !task) return null;

    return (
      <>
      <div
        className={`task-details-modal-header-actions flex ${TASK_DETAILS_HEADER_BAR_HEIGHT_CLASS} items-center gap-1`}
      >
        {showRecurringContentUpdateButton && !isRecurringCalendarModal ? (
          <button
            ref={recurringContentUpdateAnchorRef}
            type="button"
            aria-label="Save changes to repeating task"
            title="Save changes to repeating task"
            disabled={saveStatus === "loading"}
            onClick={handleRecurringContentUpdateClick}
            className={`calendar-recurring-content-update-button mr-0.5 flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200/90 bg-white/70 px-2.5 text-[11.5px] font-medium text-zinc-600 transition-[color,background-color,border-color,opacity,transform] hover:border-zinc-300 hover:bg-white hover:text-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-600/80 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:bg-zinc-900 dark:hover:text-zinc-100`}
          >
            {saveStatus === "pending" ? "Saving…" : "Update"}
          </button>
        ) : null}
        {renderModalCreateButton("mr-1")}
        {showModalMarkComplete && !isRecurringCalendarModal ? (
          <button
            ref={markCompleteScopeAnchorRef}
            type="button"
            aria-label="Mark complete"
            onClick={handleModalMarkCompleteClick}
            className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-full transition-colors ${
              useCalendarMarkCompleteIcon
                ? "text-[#b8dcd2] hover:text-[#9ecbbb] dark:text-[#b8dcd2] dark:hover:text-[#9ecbbb]"
                : `text-[#c8c8c8] hover:text-[#9d9d9d] dark:text-[#79cf79] dark:hover:text-[#8ed88e]`
            } ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
          >
            <TaskMarkCompleteAnimatedIcon className="size-[18px]" />
          </button>
        ) : null}

        {showModalFormatToggle ? (
          <>
            <button
              type="button"
              aria-label={
                isModalFormatToolbarOpen
                  ? "Hide formatting options"
                  : "Show formatting options"
              }
              aria-expanded={isModalFormatToolbarOpen}
              aria-pressed={isModalFormatToolbarOpen}
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleModalFormatToggle}
              className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-full transition-colors ${
                isModalFormatToolbarOpen
                  ? "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
                  : `text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`
              }`}
            >
              <LuType className="size-[18px]" aria-hidden="true" />
            </button>

            {isModalFormatToolbarOpen ? (
              <div
                className={`${TASK_DETAILS_HEADER_FORMAT_ROW_CLASS} gap-0.5 rounded-full bg-[#eceef0] px-1 dark:bg-zinc-800`}
                onMouseDown={(event) => {
                  if (event.button !== 0) return;

                  const editor = editorRef.current;
                  if (!editor) return;

                  const selection = window.getSelection();
                  if (
                    selection?.rangeCount &&
                    !selection.isCollapsed &&
                    selection.anchorNode &&
                    editor.contains(selection.anchorNode)
                  ) {
                    rememberFormatSelection(editor, selection.getRangeAt(0));
                  } else {
                    captureFormatSelectionFromEditor();
                  }
                }}
              >
                <button
                  type="button"
                  aria-label="Bold"
                  aria-pressed={formatMenuInlineFormats.bold}
                  className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-[5px] text-[15px] font-bold transition-colors ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS} ${
                    formatMenuInlineFormats.bold
                      ? FORMAT_TOOLBAR_BOLD_ITALIC_ACTIVE_CLASS
                      : "text-zinc-600 dark:text-zinc-300"
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleModalInlineFormatApply("bold")}
                >
                  <span
                    className={`${TASK_DETAILS_HEADER_FORMAT_GLYPH_CLASS} text-[15px] font-bold`}
                  >
                    B
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Italic"
                  aria-pressed={formatMenuInlineFormats.italic}
                  className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-[5px] transition-colors ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS} ${
                    formatMenuInlineFormats.italic
                      ? FORMAT_TOOLBAR_BOLD_ITALIC_ACTIVE_CLASS
                      : "text-zinc-600 dark:text-zinc-300"
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleModalInlineFormatApply("italic")}
                >
                  <HiItalic
                    className={TASK_DETAILS_HEADER_FORMAT_ITALIC_ICON_CLASS}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  aria-label="Underline"
                  aria-pressed={formatMenuInlineFormats.underline}
                  className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-full text-[15px] underline transition-colors ${
                    formatMenuInlineFormats.underline
                      ? "bg-[#c3eaff] text-[#2563eb] dark:text-blue-300"
                      : `text-zinc-600 dark:text-zinc-300 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleModalInlineFormatApply("underline")}
                >
                  <span
                    className={`${TASK_DETAILS_HEADER_FORMAT_GLYPH_CLASS} text-[15px] underline`}
                  >
                    U
                  </span>
                </button>

                <span
                  className="mx-0.5 h-5 w-px shrink-0 bg-zinc-300 dark:bg-zinc-600"
                  aria-hidden="true"
                />

                <DetailFontFamilyControl
                  formatToolbar
                  value={formatMenuFontFamily}
                  open={openModalFormatDropdown === "family"}
                  onOpenChange={(open) =>
                    setModalFormatDropdownOpen("family", open)
                  }
                  onSelect={applyFormatFontFamily}
                  onPreviewFamily={previewFontFamilyOnSelection}
                  onPreviewFamilyClear={clearTextColorLivePreview}
                />
                <DetailFormatTypographyDropdown
                  variant="header"
                  open={openModalFormatDropdown === "typography"}
                  onOpenChange={(open) => {
                    setModalFormatDropdownOpen("typography", open);
                    if (open) {
                      syncFormatMenuFontState();
                    }
                  }}
                  blockType={formatMenuBlockType}
                  size={formatMenuFontSize}
                  onSelectBlockType={applyFormatBlockType}
                  onSelectSize={applyFormatFontSize}
                  onSelectPreset={applyFormatTypographyPreset}
                  onBeforeFontSizeStep={prepareFormatFontSizeStep}
                  onPreviewSize={previewFontSizeOnSelection}
                  onPreviewSizeFlush={flushFontSizeLivePreview}
                  onFontSizeSliderDragChange={handleFontSizeSliderDragChange}
                  onPreviewSizeClear={clearTextColorLivePreview}
                  isBlockTypeDisabled={isTypographyPresetBlockTypeDisabled}
                />
              </div>
            ) : null}
          </>
        ) : null}

        <div className="flex items-center gap-1">
          {renderModalTaskNavigationButtons()}
          {onExpandFromModal ? (
            <ModalHeaderPortaledTooltipButton
              tooltipId={TASK_DETAILS_MODAL_EXPAND_TOOLTIP_ID}
              ariaLabel="Open task in side panel"
              tooltipText="Open in side panel"
              onClick={() => onExpandFromModal()}
              className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-full! text-zinc-500 transition-colors bg-zinc-200/30 hover:text-zinc-600 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
            >
              <LayoutThreeColumnsIcon className="size-[14px] text-[#9393a1]" />
            </ModalHeaderPortaledTooltipButton>
          ) : null}
          {onClose ? (
            <button
              type="button"
              aria-label="Close task editor"
              onClick={() => void onClose()}
              className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} -mr-[2px] cursor-pointer rounded-full! text-zinc-500 transition-colors bg-zinc-200/30 hover:text-zinc-600 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
            >
              <LuX className="size-[15px]" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      <CalendarRecurrenceScopePopover
        open={recurringCompleteScopeOpen}
        anchorRef={markCompleteScopeAnchorRef}
        preferSide="left"
        title="Complete repeating task"
        primaryLabel="Complete this occurrence"
        secondaryLabel="Complete all following tasks"
        onPrimary={handleCompleteRecurringOccurrence}
        onSecondary={handleCompleteAllFollowingRecurringTasks}
        onDismiss={() => setRecurringCompleteScopeOpen(false)}
      />
      <CalendarRecurrenceScopePopover
        open={recurringContentSaveScopeOpen}
        anchorRef={recurringContentUpdateAnchorRef}
        preferSide="left"
        title="Save changes to repeating task"
        primaryLabel="This occurrence only"
        secondaryLabel="This and following events"
        onPrimary={commitRecurringContentSave}
        onSecondary={commitRecurringContentSave}
        onDismiss={() => setRecurringContentSaveScopeOpen(false)}
      />
      </>
    );
  }

  function renderTaskDatePickerMenu() {
    if (!task || (!isDateMenuOpen && !isDateMenuShellMounted)) return null;

    const datePickerMenu = (
      <TaskDatePickerMenuTransition
        open={isDateMenuOpen}
        innerRef={dateMenuRef}
        active={!isModalLayout || dateMenuPosition !== null}
        motionTransformOrigin="top left"
        onExited={() => {
          setIsDateMenuShellMounted(false);
          setDateMenuPosition(null);
        }}
        data-task-date-picker-menu
        className={
          isModalLayout
            ? `fixed ${TASK_DETAILS_MODAL_DATE_MENU_Z_CLASS}`
            : "absolute left-0 top-full z-[1000] pt-1.5"
        }
        style={
          isModalLayout
            ? {
                top: dateMenuPosition?.top ?? 0,
                left: dateMenuPosition?.left ?? 0,
              }
            : undefined
        }
        onMouseEnter={clearDateMenuCloseTimer}
        onMouseLeave={handleDatePickerMouseLeave}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <TaskDatePicker
          fromTaskDetails
          fromCalendarTaskModal={isModalLayout}
          timeMenuExtraRightOffsetPx={-169}
          autoFocusDateInput={
            isModalLayout && dateMenuOpenFromClickRef.current
          }
          onDone={() => setIsDateMenuOpen(false)}
          dueDate={task.dueDate}
          dueTimeMinutes={task.dueTimeMinutes}
          dueDurationMinutes={task.dueDurationMinutes}
          dueTimeZone={task.dueTimeZone}
          recurrenceRule={task.recurrenceRule}
          reminderOptionId={taskReminderOptionId}
          onDateInputFocusChange={handleDatePickerDateInputFocusChange}
          onKeepPickerOpen={clearDateMenuCloseTimer}
          onSelectDate={(dateValue) => void handleSelectDueDate(dateValue)}
          onClearDateAndTime={() => void handleClearDueDateAndTime()}
          onSaveDueTime={(dueTime, options) =>
            void handleSaveDueTime(dueTime, options)
          }
          onSaveRecurrence={(rule) => void handleSaveRecurrence(rule)}
          onSaveReminder={(optionId) => {
            if (!task) return;
            recordTaskScheduleUndoSnapshot();
            if (optionId) {
              taskReminderByIdRef.current.set(task.id, optionId);
            } else {
              taskReminderByIdRef.current.delete(task.id);
            }
            setTaskReminderOptionId(optionId);
          }}
          onRecurrenceMenuOpenChange={(open) => {
            isRecurrenceMenuOpenRef.current = open;
            if (open) {
              clearDateMenuCloseTimer();
            }
          }}
          onReminderMenuOpenChange={(open) => {
            isReminderMenuOpenRef.current = open;
            if (open) {
              clearDateMenuCloseTimer();
            }
          }}
          onTimeMenuOpenChange={(open) => {
            isTimeMenuOpenRef.current = open;
            if (open) {
              clearDateMenuCloseTimer();
            }
          }}
        />
      </TaskDatePickerMenuTransition>
    );

    if (isModalLayout && typeof document !== "undefined") {
      return createPortal(datePickerMenu, document.body);
    }

    return datePickerMenu;
  }

  function renderModalLayoutFooterBar() {
    if (!isModalLayout || !task || !modalFooterConfig) return null;

    const recurringModalMarkCompleteButton =
      isRecurringCalendarModal && showModalMarkComplete ? (
        <button
          ref={markCompleteScopeAnchorRef}
          type="button"
          aria-label="Mark complete"
          onClick={handleModalMarkCompleteClick}
          className="flex h-[24px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#c8e8de]/90 bg-[#eff9f5]/80 px-3 text-[11px] font-medium text-[#5f9d88] shadow-[0_1px_0_rgba(255,255,255,0.65)_inset] transition-[color,background-color,border-color] hover:border-[#b5ddd0] hover:bg-[#e4f5ee] hover:text-[#4a8774] dark:border-emerald-800/50 dark:bg-emerald-950/35 dark:text-emerald-300/90 dark:hover:border-emerald-700/60 dark:hover:bg-emerald-950/55 dark:hover:text-emerald-200"
        >
          Mark complete
        </button>
      ) : null;

    return (
      <>
        <TaskModalFooter
          taskId={task.id}
          {...modalFooterConfig}
          afterMoveActions={recurringModalMarkCompleteButton}
        />
        {modalCreateAction ? (
          <div className="flex shrink-0 flex-col items-end gap-1">
            {metadataError ? (
              <span className="text-xs text-red-600 dark:text-red-400">
                {metadataError}
              </span>
            ) : null}
            {saveStatus === "error" ? (
              <span className="pointer-events-auto flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
                <span>{saveErrorMessage ?? "Something went wrong"}</span>
                <button
                  type="button"
                  onClick={() => void saveDetails()}
                  className="rounded-md border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                >
                  Retry
                </button>
              </span>
            ) : null}
          </div>
        ) : taskId &&
          saveStatus !== "loading" &&
          (saveStatus === "error" || showClipboardNotice) ? (
          <div className="shrink-0">
            <span className="flex flex-wrap items-center justify-end gap-2 text-xs text-[#82828a] dark:text-[#acacb4]">
              {showClipboardNotice ? <span>{clipboardNoticeMessage}</span> : null}
              {metadataError ? (
                <span className="text-red-600 dark:text-red-400">
                  {metadataError}
                </span>
              ) : null}
              {saveStatus === "error" ? (
                <span className="pointer-events-auto flex items-center gap-2 text-red-600 dark:text-red-400">
                  <span>{saveErrorMessage ?? "Something went wrong"}</span>
                  <button
                    type="button"
                    onClick={() => void saveDetails()}
                    className="rounded-md border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                  >
                    Retry
                  </button>
                </span>
              ) : null}
            </span>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <section
      ref={panelRef}
      data-task-details-panel
      data-task-details-task-id={taskId ?? undefined}
      data-task-details-layout={layout}
      data-details-fullscreen={detailsFullscreen ? "true" : undefined}
      className={`task-details-panel-background relative flex min-h-0 min-w-[300px] flex-1 flex-col${
        isModalLayout ? " h-full" : ""
      }${detailsFullscreen ? " task-details-panel-fullscreen relative z-[1] overflow-hidden rounded-l-[12px]" : ""}`}
      aria-busy={saveStatus === "loading" ? true : undefined}
    >
      <div
        className={`${
          isModalLayout
            ? "task-details-chrome-header app-frosted-chrome-gradient relative sticky top-0 z-30 shrink-0 overflow-visible"
            : "task-details-chrome-header app-frosted-chrome-gradient relative sticky top-0 z-20 shrink-0 overflow-visible"
        }`}
      >
        {renderModalHeaderActions()}
        <div
          className={`relative flex shrink-0 ${TASK_DETAILS_HEADER_BAR_HEIGHT_CLASS} items-center justify-between overflow-visible ml-[6px] px-2.5 ${
            isModalLayout
              ? modalCreateAction
                ? "pr-[11.5rem]"
                : isModalFormatToolbarOpen
                  ? "pr-[22rem]"
                  : "pr-48"
              : ""
          }`}
        >
        <div className="flex items-center gap-1">
          {onBack ? (
            <button
              type="button"
              aria-label="Back to task list"
              title="Back to task list"
              onClick={onBack}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-600 transition-colors dark:text-zinc-300 lg:hidden ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
            >
              <BiLeftArrowAlt className="size-6" />
            </button>
          ) : null}
          {taskId && saveStatus === "loading" && !task ? (
            <div className="flex items-center gap-3" aria-hidden="true">
              <div
                className={`h-[30px] w-[68px] ${TASK_DETAILS_SKELETON_BAR_CLASS}`}
              />
              <span className="ml-2 text-[#cacaca]">|</span>
              <div className={`h-5 w-7 ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
              <div className={`h-5 w-7 ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
            </div>
          ) : task ? (
            <>
              {showTaskDatePickerHeader ? (
                <>
                  <div
                    className="relative"
                    onMouseEnter={handleDateMenuMouseEnter}
                    onMouseLeave={handleDateMenuMouseLeave}
                    onPointerEnter={handleDateMenuPointerEnter}
                  >
                    <button
                      ref={dateButtonRef}
                      type="button"
                      data-task-date-picker-trigger
                      aria-label={
                        dueDateLabel && dueTimeLabel
                          ? `Due ${dueDateLabel} at ${dueTimeLabel}. Change date and time`
                          : dueDateLabel
                            ? `Due ${dueDateLabel}. Change date`
                            : dueTimeLabel
                              ? `Due at ${dueTimeLabel}. Change date and time`
                              : "Set task date"
                      }
                      aria-haspopup="dialog"
                      aria-expanded={isDateMenuOpen}
                      onClick={handleDateButtonClick}
                      className={`flex cursor-pointer shadow-[0_2px_px_rgba(0,0,0,0.15)] h-[34px] gap-[2px] rounded-full bg-[#ebf1f7] hover:bg-[#EAEEF6] pl-3.5 pr-3 text-[12px] font-semibold uppercase tracking-wide text-zinc-600 transition-colors  dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 ${
                      // className={`flex cursor-pointer shadow-[0_2px_px_rgba(0,0,0,0.15)] h-[34px] gap-[2px] rounded-full bg-[#ebf1f7] hover:bg-[#e3e8f0] pl-3.5 pr-3 text-[12px] font-semibold uppercase tracking-wide text-zinc-600 transition-colors  dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 ${
                        isModalLayout
                          ? dueDateLabel && dueTimeLabel
                            ? recurringModalDateTimeButton
                              ? "min-h-[37px] items-center py-0"
                              : "min-h-[36px] items-start pt-[9.5px] pb-[4px]"
                            : dueDateLabel
                              ? "h-[34px] items-center"
                              : "h-[33px] items-center"
                          : dueDateLabel && dueTimeLabel
                            ? "items-start py-[7px]"
                            : dueDateLabel || dueTimeOnlyOnButton
                              ? "h-[34px] items-center"
                              : "items-center py-[7px]"
                      }`}
                    >
                      {dueTimeOnlyOnButton ? null : (
                        <div
                          className={
                            hasScheduleButtonValue
                              ? `shrink-0 text-[11.5px] ${
                                  dueTimeLabel && !isModalLayout
                                    ? "-mt-[0.5px] leading-[14px]"
                                    : ""
                                } ${
                                  isModalLayout
                                    ? dueTimeLabel
                                      ? recurringModalDateTimeButton
                                        ? "leading-[12px]"
                                        : "pt-px leading-[12px]"
                                      : "mt-[2px] leading-none"
                                    : "leading-[13px]"
                                }`
                              : undefined
                          }
                        >
                          Date
                        </div>
                      )}

                      {dueDateLabel ? (
                        <div
                          className={`relative ml-px flex min-w-0 flex-col normal-case tracking-normal ${
                            dueTimeLabel
                              ? isModalLayout
                                ? "items-end gap-0.5"
                                : "mb-0 h-[17px] items-end"
                              : "items-center justify-center"
                          }`}
                          title={
                            dueTimeLabel
                              ? `${dueDateLabel} • ${dueTimeLabel}`
                              : dueDateLabel || undefined
                          }
                        >
                          <span
                            className={`font-normal text-[#5F5F5F] dark:text-zinc-300 ${
                              isModalLayout
                                ? "text-[12px] leading-[12px]"
                                : "text-[13px] leading-[13px]"
                            }`}
                          >
                            {dueDateLabel}
                          </span>
                          {dueTimeLabel ? (
                            <div
                              className={
                                isModalLayout
                                  ? "flex max-w-[min(128px,34vw)] items-center justify-end gap-0.5"
                                  : "absolute -bottom-[7.5px] flex max-w-[96px] items-center gap-0.5"
                              }
                            >
                              <div
                                className={
                                  isModalLayout
                                    ? "min-w-0 truncate text-right font-normal text-[#9f9f9f] text-[8.5px] leading-[10px] whitespace-nowrap dark:text-zinc-400"
                                    : "min-w-0 truncate font-normal whitespace-nowrap text-[#9f9f9f] text-[8px] leading-tight"
                                }
                                title={dueTimeLabel}
                              >
                                {dueTimeLabel}
                              </div>
                              {taskRepeats ? (
                                <BiRevision
                                  className="size-[10px] mb-[0.5px] shrink-0 text-[#bdbdcd]"
                                  aria-label="Repeats"
                                />
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : dueTimeLabel ? (
                        <span
                          className={`ml-px truncate font-normal normal-case tracking-normal text-[#5F5F5F] dark:text-zinc-300 ${
                            isModalLayout
                              ? "text-[12px] leading-[12px]"
                              : "text-[13px] leading-[13px]"
                          }`}
                          title={dueTimeLabel}
                        >
                          {dueTimeLabel}
                        </span>
                      ) : (
                        <PlusIcon className="ml-1 size-3 text-[#5F5F5F]" />
                      )}
                    </button>

                    {renderTaskDatePickerMenu()}
                  </div>
                  <span
                    className={`${TASK_DETAILS_HEADER_DIVIDER_CLASS} text-[#cfcfcf] ml-2`}
                    aria-hidden="true"
                  >
                    |
                  </span>
                </>
              ) : null}
              <div
                ref={headerFormatActionsRef}
                className={`${TASK_DETAILS_HEADER_FORMAT_ROW_CLASS} overflow-visible rounded`}
              >
                <div className="group/undo relative">
                <button
                  type="button"
                  onClick={handleUndo}
                  aria-label={
                    canUndo && undoActionLabel
                      ? formatUndoTooltipLabel(undoActionLabel)
                      : "Undo"
                  }
                  aria-describedby="task-details-undo-tooltip"
                  disabled={!canUndo}
                    className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} rounded-full text-slate-450 transition-colors hover:text-zinc-550 disabled:pointer-events-none dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS} ${
                    canUndo ? "cursor-pointer" : "cursor-not-allowed"
                  } disabled:opacity-40`}
                >
                  <BiUndo
                    className={TASK_DETAILS_HEADER_FORMAT_ICON_CLASS}
                    strokeWidth={0.05}
                  />
             
                </button>
                  <span
                    id="task-details-undo-tooltip"
                    role="tooltip"
                    className={TASK_DETAILS_HISTORY_TOOLTIP_CLASS}
                  >
                    {canUndo && undoActionLabel ? (
                      <>
                        Undo
                        <span className="format-toolbar-tooltip-shortcut">
                          {" "}
                          | {undoActionLabel}
                        </span>
                      </>
                    ) : (
                      "Undo"
                    )}
                  </span>
                </div>
                
                <div className="group/redo relative">
                <button
                  type="button"
                  aria-label={
                    canRedo && redoActionLabel
                      ? formatRedoTooltipLabel(redoActionLabel)
                      : "Redo"
                  }
                    aria-describedby="task-details-redo-tooltip"
                  disabled={!canRedo}
                  onClick={handleRedo}
                    className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} rounded-full text-zinc-450 transition-colors hover:text-zinc-800 disabled:pointer-events-none dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS} ${
                    canRedo ? "cursor-pointer" : "cursor-not-allowed"
                  } disabled:opacity-40`}
                >
                  <BiRedo className={TASK_DETAILS_HEADER_FORMAT_ICON_CLASS} />
                </button>
                  <span
                    id="task-details-redo-tooltip"
                    role="tooltip"
                    className={TASK_DETAILS_HISTORY_TOOLTIP_CLASS}
                  >
                    {canRedo && redoActionLabel ? (
                      <>
                        Redo
                        <span className="format-toolbar-tooltip-shortcut">
                          {" "}
                          | {redoActionLabel}
                        </span>
                      </>
                    ) : (
                      "Redo"
                    )}
                  </span>
                </div>
                {renderHeaderQuickFormatButtons()}
                {showHeaderTypographyFormatting &&
                !hideModalHeaderInlineFormatting ? (
                  <>
                    <span
                      className={`${TASK_DETAILS_HEADER_DIVIDER_CLASS} text-[#cacaca] px-1`}
                      aria-hidden="true"
                    >
                      |
                    </span>
                    <div
                      ref={headerFormatControlsRef}
                      className={`${TASK_DETAILS_HEADER_FORMAT_ROW_CLASS} gap-1`}
                      onMouseDown={rememberHeaderFormatSelectionOnPointerDown}
                    >
                      <DetailLineHeightToolbarControl
                        value={formatMenuLineHeight}
                        open={openHeaderFormatDropdown === "lineHeight"}
                        onOpenChange={(open) => {
                          setHeaderFormatDropdownOpen("lineHeight", open);
                          if (open) {
                            syncFormatMenuFontState();
                          }
                        }}
                        onSelect={applyFormatLineHeight}
                      />
                      <span
                        className={`${TASK_DETAILS_HEADER_DIVIDER_CLASS} text-[#cacaca]`}
                        aria-hidden="true"
                      >
                        |
                      </span>
                      <DetailFontFamilyControl
                        formatToolbar
                        value={formatMenuFontFamily}
                        open={openHeaderFormatDropdown === "family"}
                        onOpenChange={(open) =>
                          setHeaderFormatDropdownOpen("family", open)
                        }
                        onSelect={applyFormatFontFamily}
                        onPreviewFamily={previewFontFamilyOnSelection}
                        onPreviewFamilyClear={clearTextColorLivePreview}
                      />
                      <span
                        className={`${TASK_DETAILS_HEADER_DIVIDER_CLASS} text-[#cacaca]`}
                        aria-hidden="true"
                      >
                        |
                      </span>
                      <DetailFormatTypographyDropdown
                        variant="header"
                        open={openHeaderFormatDropdown === "typography"}
                        onOpenChange={(open) => {
                          setHeaderFormatDropdownOpen("typography", open);
                          if (open) {
                            syncFormatMenuFontState();
                          }
                        }}
                        blockType={formatMenuBlockType}
                        size={formatMenuFontSize}
                        onSelectBlockType={applyFormatBlockType}
                        onSelectSize={applyFormatFontSize}
                        onSelectPreset={applyFormatTypographyPreset}
                        onBeforeFontSizeStep={prepareFormatFontSizeStep}
                        onPreviewSize={previewFontSizeOnSelection}
                        onPreviewSizeFlush={flushFontSizeLivePreview}
                        onFontSizeSliderDragChange={handleFontSizeSliderDragChange}
                        onPreviewSizeClear={clearTextColorLivePreview}
                        isBlockTypeDisabled={isTypographyPresetBlockTypeDisabled}
                      />
                    </div>
                  </>
                ) : null}
                {showHeaderTypographyFormatting && showHeaderClearFormatting ? (
                    <>
                      <div
                        className={`${TASK_DETAILS_HEADER_DIVIDER_CLASS} text-[#cacaca]`}
                        aria-hidden="true"
                      >
                        |
                      </div>
                      <div className="group/clear-format relative">
                        <button
                          type="button"
                          aria-label="Remove formatting"
                          aria-describedby="task-details-clear-formatting-tooltip"
                          onMouseDown={(event) => {
                            event.preventDefault();
                            captureFormatSelectionFromEditor();
                            clearFormatting();
                          }}
                          className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-full px-2.5 text-zinc-500 transition-colors hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
                        >
                          <LuRemoveFormatting className="size-[18px]" />
                        </button>
                        <span
                          id="task-details-clear-formatting-tooltip"
                          role="tooltip"
                          className={TASK_DETAILS_TOOLTIP_CLASS}
                        >
                          Remove formatting
                          <span className="format-toolbar-tooltip-shortcut">
                            {" "}
                            {getFormatToolbarShortcut("\\")}
                          </span>
                        </span>
                      </div>
                    </>
                  ) : null}
              </div>
            </>
          ) : (
            <span className="text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Date
            </span>
          )}
        </div>
        {task ? (
          <div className="flex shrink-0 items-center gap-1">
            {onToggleTask &&
            !task.completed &&
            !task.isNote &&
            !isModalLayout ? (
              <div className="group/mark-complete relative mr-1 -ml-[38px]">
                <button
                  ref={markCompleteButtonRef}
                  type="button"
                  aria-label="Mark complete"
                  aria-describedby="task-details-mark-complete-tooltip"
                  onClick={() =>
                    onToggleTask(task.id, markCompleteToggleOptions())
                  }
                  className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-full transition-colors ${
                    useCalendarMarkCompleteIcon
                      ? "text-[#b8dcd2] hover:text-[#9ecbbb] dark:text-[#b8dcd2] dark:hover:text-[#9ecbbb]"
                      : "text-[#79cf79] hover:text-[#5fb85f] dark:text-[#79cf79] dark:hover:text-[#8ed88e]"
                  } ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
                >
                  <TaskMarkCompleteAnimatedIcon className="size-[21px]" />
                </button>
                <span
                  id="task-details-mark-complete-tooltip"
                  role="tooltip"
                  className={TASK_DETAILS_TOOLTIP_CLASS}
                >
                  Mark complete
                </span>
              </div>
            ) : null}
            {!isModalLayout ? (
              <div className="mr-1 flex shrink-0 items-center gap-0.5">
                <div className="group/history relative translate-x-0.5">
                  <button
                    type="button"
                    aria-label="Version history"
                    aria-describedby="task-details-history-tooltip"
                    onClick={() => setIsVersionHistoryOpen(true)}
                    className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} min-w-[2.025rem] cursor-pointer rounded-full px-1 text-slate-400 transition-colors hover:text-zinc-600 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
                  >
                    <LuHistory className="size-[15.5px] text-[#a0a0bb]" strokeWidth={1} />
                  </button>
                  <span
                    id="task-details-history-tooltip"
                    role="tooltip"
                    className={TASK_DETAILS_TOOLTIP_CLASS}
                  >
                    Version history
                  </span>
                </div>
                {detailsFullscreen && onExitDetailsFullscreen ? (
                  <div className="group/details-collapse relative">
                    <button
                      type="button"
                      aria-label="Exit full width note"
                      aria-describedby="task-details-exit-fullscreen-tooltip"
                      onClick={onExitDetailsFullscreen}
                      className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-full bg-[#d0d0d0] px-1 text-[#ffffff] shadow-sm transition-[background-color,box-shadow] duration-150 ease-out hover:bg-[#bcbcbc] hover:shadow-md active:bg-[#b0b0b0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 focus-visible:ring-offset-2 dark:bg-[#bfbfca] dark:hover:bg-[#a8a8b5] dark:active:bg-[#9c9caa] dark:focus-visible:ring-zinc-500/50`}
                    >
                      <RxExitFullScreen
                        className="size-[16px]"
                      />
                    </button>
                    <span
                      id="task-details-exit-fullscreen-tooltip"
                      role="tooltip"
                      className={TASK_DETAILS_TOOLTIP_CLASS}
                    >
                      Exit full width (Esc)
                    </span>
                  </div>
                ) : onEnterDetailsFullscreen ? (
                  <div className="group/details-expand relative">
                    <button
                      type="button"
                      aria-label="Open note full width"
                      aria-describedby="task-details-enter-fullscreen-tooltip"
                      onClick={onEnterDetailsFullscreen}
                      className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-full px-1 text-slate-400 transition-colors hover:text-zinc-600 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
                    >
                      <RxEnterFullScreen
                        className="size-[15px] text-[#b0b1b9]"
                        aria-hidden="true"
                      />
                    </button>
                    <span
                      id="task-details-enter-fullscreen-tooltip"
                      role="tooltip"
                      className={TASK_DETAILS_TOOLTIP_CLASS}
                    >
                      Full width
                    </span>
                  </div>
                ) : null}
                {showNoteActionsMenu && noteMenu ? (
                  <div
                    ref={noteMenuView ? noteMenuRef : null}
                    className="relative shrink-0"
                    onMouseEnter={hoverOpenNoteActionsMenu}
                    onMouseLeave={scheduleCloseNoteActionsMenu}
                  >
                    <button
                      ref={noteMenuButtonRef}
                      type="button"
                      aria-label={`Open menu for ${noteMenu.task.name}`}
                      aria-haspopup="menu"
                      aria-expanded={noteMenuView !== null}
                      onClick={toggleNoteActionsMenu}
                      className={`${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-full text-[#a2a2a9] transition-colors hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-100 ${TASK_DETAILS_HEADER_ICON_HOVER_CLASS}`}
                    >
                      <PiDotsThreeBold className="size-[18px]" />
                    </button>
                    {noteMenuView ? (
                      <div
                        className="absolute right-0 top-full z-[10080] mt-1"
                        onMouseDownCapture={pinHoverOpenedNoteActionsMenu}
                      >
                        <TaskRowContextMenu
                          task={noteMenu.task}
                          view={noteMenuView}
                          moveSubmenuPlacement="left"
                          lists={noteMenu.lists}
                          currentListId={noteMenu.currentListId}
                          moveQuery={noteMenuMoveQuery}
                          availableLabels={noteMenu.availableLabels}
                          assignedLabelIds={noteMenuAssignedLabelIds}
                          labelQuery={noteMenuLabelQuery}
                          isLabelSubmitting={isNoteMenuLabelSubmitting}
                          onMoveQueryChange={setNoteMenuMoveQuery}
                          onLabelQueryChange={setNoteMenuLabelQuery}
                          onToggleLabelSelection={handleNoteMenuToggleLabel}
                          onCreateLabel={handleNoteMenuCreateLabel}
                          onClose={closeNoteActionsMenu}
                          onToggleTaskImportant={() => {}}
                          onOpenLabelMenu={openNoteMenuLabelView}
                          onOpenMoveMenu={() => setNoteMenuView("moveTo")}
                          onMoveTaskToList={(targetListId) => {
                            void noteMenu.onMoveTaskToList(targetListId);
                            closeNoteActionsMenu();
                          }}
                          onSetTaskDueDate={() => {}}
                          onClearTaskDueDate={() => {}}
                          onOpenCustomDatePicker={() => {}}
                          onSelectTaskPriority={(priority) => {
                            void noteMenu.onSelectTaskPriority(priority);
                            closeNoteActionsMenu();
                          }}
                          onClearTaskPriority={() => {
                            void noteMenu.onClearTaskPriority();
                            closeNoteActionsMenu();
                          }}
                          onConvertTaskToNote={() => {}}
                          onAddSubtask={() => {}}
                          onDuplicateTask={() => {
                            void noteMenu.onDuplicateTask();
                            closeNoteActionsMenu();
                          }}
                          onDeleteTask={() => {
                            void noteMenu.onDeleteTask();
                            closeNoteActionsMenu();
                          }}
                          hasDueDateActions={false}
                          hasPriorityActions
                          hasNoteActions={false}
                          hasImportantActions={false}
                          hasLabelActions
                          hasMoveActions={noteMenu.hasMoveActions}
                          hasSubtaskActions={false}
                          hasDuplicateActions
                          hasDeleteActions
                          hasDownloadPdfActions
                          downloadPdfLabel={notePdfDownloadLabel}
                          onDownloadPdf={() => {
                            void handleNoteDownloadPdf();
                          }}
                          dateShortcutVariant="full"
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        </div>
      </div>

      {taskId && saveStatus === "loading" && !task ? (
        <>
          <span className="sr-only">Loading task details</span>
          <TaskDetailsSkeleton />
        </>
      ) : task ? (
        <div
          data-task-details-content
          className={`flex flex-col px-4 ${
            isModalLayout ? "min-h-0 flex-1 pb-0" : "min-h-0 flex-1"
          }`}
        >
          <div
            ref={editorWrapperRef}
            className={`relative text-[#555555] ${
              isModalLayout
                ? "isolate flex min-h-0 h-0 flex-1 flex-col"
                : "rounded-xl border border-[var(--panel-text-task-detail-textarea-border)] bg-[var(--panel-text-task-detail-textarea-background)]"
            }`}
            onMouseEnter={handleEditorWrapperMouseEnter}
            onMouseLeave={handleEditorWrapperMouseLeave}
            onMouseMove={handleEditorWrapperMouseMove}
            onDragEnter={handleEditorDragEnter}
            onDragOver={handleEditorDragOver}
            onDragLeave={handleEditorDragLeave}
            onDrop={handleEditorDrop}
            onPointerDownCapture={handleEditorWrapperPointerDownCapture}
          >
            {isModalLayout ? (
              <div
                aria-hidden
                className={`calendar-task-modal-editor-scroll-fade-top ${
                  showCalendarModalEditorScrollTopFade ? "is-visible" : ""
                }`}
              >
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
            ) : null}
            {isModalLayout &&
            isRecurringCalendarModal &&
            (saveStatus === "pending" || saveStatus === "loading") ? (
              <span
                className="pointer-events-none absolute right-3 bottom-3 z-20 text-[14px] text-[#9a9aa3] dark:text-[#acacb4]"
                aria-live="polite"
              >
                Saving…
              </span>
            ) : null}
            {editorDropKind && (
              <div
                className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-[30px] border-2 border-dashed border-blue-400 bg-blue-50/50 p-4 dark:border-blue-500 dark:bg-blue-950/30"
                role="status"
                aria-live="polite"
              >
                <div className="max-w-sm rounded-xl border border-blue-200/80 bg-white/95 px-4 py-3 text-center shadow-sm dark:border-blue-800/60 dark:bg-zinc-900/95">
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                    {editorDropOverlayMessage(editorDropKind, task?.isNote ?? false)}
                  </p>
                </div>
              </div>
            )}
            {isDetailsBodyLoading ? (
              <div
                className="pointer-events-none absolute top-[60px] right-3 left-[25px] z-10"
                aria-hidden="true"
              >
                <div className={`h-3.5 w-[92%] ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
                <div className={`mt-2.5 h-3.5 w-[85%] ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
                <div className={`mt-2.5 h-3.5 w-[78%] ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
                <div className={`mt-2.5 h-3.5 w-[64%] ${TASK_DETAILS_SKELETON_BAR_CLASS}`} />
              </div>
            ) : null}
            {isDetailsBodyLoading ? (
              <span className="sr-only">Loading task details</span>
            ) : null}

            <div className="contents">
            {editorSelectionHighlightRects.map((rect, index) => (
              <div
                key={`${rect.top}-${rect.left}-${rect.width}-${index}`}
                aria-hidden="true"
                className="task-details-selection-highlight pointer-events-none fixed"
                style={{
                  left: rect.left,
                  top: rect.top,
                  width: rect.width,
                  height: rect.height,
                  borderRadius: rect.borderRadius,
                  backgroundColor: rect.backgroundColor,
                }}
              />
            ))}

            <div
              ref={editorRef}
              data-details-loading={isDetailsBodyLoading ? "true" : undefined}
              data-format-highlight-menu-open={
                openFormatDropdown === "highlight" ? "true" : undefined
              }
              data-format-text-color-preview={
                textColorPreviewHoverActive ? "true" : undefined
              }
              contentEditable
              suppressContentEditableWarning
              onInput={handleEditorInput}
              onCopy={handleEditorCopy}
              onCut={handleEditorCut}
              onPaste={handleEditorPaste}
              onDragStart={handleEditorDragStart}
              onBlur={handleEditorBlur}
              onFocus={handleEditorFocus}
              onMouseUp={handleEditorMouseUp}
              onContextMenu={handleEditorContextMenu}
              onMouseDown={handleEditorMouseDown}
              onDoubleClick={handleEditorDoubleClick}
              onClick={handleEditorClick}
              onKeyDown={handleEditorKeyDown}
              onKeyUp={handleEditorKeyUp}
              onMouseMove={handleEditorWrapperMouseMove}
              onScroll={handleEditorScroll}
              className={`task-details-editor relative w-full resize-none rounded-xl pt-[7px] pl-[25px] pr-3 pb-4! text-[#555555] outline-none transition-colors focus:border-[#7f7f7f] dark:text-zinc-300 [&_.detail-line[data-line-type=bullet]]:pl-1 [&_.detail-line[data-line-type=checklist]]:pl-1 [&_.detail-line[data-line-type=h1]]:text-[28px] [&_.detail-line[data-line-type=h1]]:leading-[38px] [&_.detail-line[data-line-type=h1]]:text-[#4B4B4B] dark:[&_.detail-line[data-line-type=h1]]:text-[#F5F5F5] [&_.detail-line[data-line-type=h2]]:text-[23px] [&_.detail-line[data-line-type=h2]]:leading-[30px] [&_.detail-line[data-line-type=h3]]:text-[19px] [&_.detail-line[data-line-type=h3]]:leading-[26px] [&_.detail-line[data-line-type=numbered]]:pl-1 [&_mark]:bg-yellow-200 dark:[&_mark]:bg-yellow-300/30 [&_s]:line-through [&_s]:decoration-current [&_strike]:line-through [&_strike]:decoration-current [&_u]:underline ${
                isModalLayout
                  ? `task-details-editor--calendar-modal z-[1] min-h-0 flex-1 border-0! bg-[#ffffff]! shadow-none! dark:bg-zinc-950! overflow-x-hidden overflow-y-auto rounded-none!`
                  : "task-details-editor--selection-layer z-[1] border-0! bg-transparent! shadow-none! min-h-[85vh] min-h-0 overflow-auto"
              }`}
            />
            </div>

            {dropIndicator && (
              <div
                className="pointer-events-none absolute right-3 left-9 z-20 h-0.5 bg-blue-500"
                style={{ top: dropIndicator.top }}
              />
            )}

              <div
                ref={lineControlsRef}
                className="pointer-events-none absolute inset-0 z-10"
              >
              {lineControls.map(
                ({ lineId, top, left, showPlus, showDrag, dragLineCount }) => (
                  <div
                    key={lineId}
                    className="pointer-events-none absolute mt-[1px] flex h-[1.75em] -translate-y-1/2 items-center"
                    style={{ top, left }}
                  >
                    {showPlus ? (
                    <button
                      type="button"
                      aria-label="Add block below"
                      title="Add block below"
                      aria-haspopup="menu"
                        aria-expanded={
                          addBlockMenu !== null ||
                          (slashCommandMenu?.lineId === lineId &&
                            slashCommandMenu.fromContextMenu)
                        }
                        className="pointer-events-auto flex cursor-pointer items-center justify-center rounded-[4.5px] px-[1px] py-[4px] mb-[3px] text-[#b2b2bd] hover:text-[#626284] hover:bg-zinc-100 dark:hover:bg-zinc-800 dark:hover:text-[#787890]"
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={(event) => handlePlusHover(event, lineId)}
                      onMouseLeave={handlePlusHoverLeave}
                      onClick={(event) => handlePlusClick(event, lineId)}
                    >
                        <PlusIcon className="size-[15px]" />
                    </button>
                    ) : null}
                    {showDrag ? (
                    <button
                      type="button"
                      aria-label={
                        dragLineCount > 1 ? "Drag lines" : "Drag line"
                      }
                      title={
                        dragLineCount > 1
                          ? "Drag to reorder lines"
                          : "Drag to reorder line"
                      }
                        className="pointer-events-auto flex  -translate-y-[2px] -translate-x-[1px] w-[20px] pr-[2px] h-[27px] items-center justify-center rounded-[7px] px-[1px] py-[4px] text-[#9f9fbd] hover:text-[#555567] cursor-move hover:bg-[#f5f5f7] active:cursor-grabbing dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        // className="pointer-events-auto flex  -translate-y-[2px] w-[20px] pr-[2px] h-[26px] items-center justify-center rounded-[7px] px-[1px] py-[3px] mr-[2px] text-[#9f9fbd] cursor-move hover:bg-[#f5f5f7] hover:text-zinc-700 active:cursor-grabbing dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      onPointerDown={(event) =>
                        handleLineDragStart(event, lineId)
                      }
                    >
                      <InteractIcon className="size-[15px]" />
                    </button>
                    ) : null}
                  </div>
              ))}
              </div>
          </div>

          {canManageSubtasks && onAddSubtask && onToggleTask && onDeleteSubtask ? (
            <div data-task-details-subtasks>
              <TaskDetailsSubtasksSection
                taskId={task.id}
                subtasks={subtasks}
                onAddSubtask={onAddSubtask}
                onToggleSubtask={onToggleTask}
                onRenameSubtask={onRenameSubtask ?? onTaskRenamed}
                onDeleteSubtask={onDeleteSubtask}
                onEditSubtask={onEditSubtask}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <p className="px-4 text-sm text-zinc-500 dark:text-zinc-400">
          Select a task to view details
        </p>
      )}

      {addBlockMenu && (() => {
        const count = ADD_BLOCK_OPTIONS.length;
        const selectedIndex = Math.min(
          addBlockMenu.selectedIndex,
          Math.max(count - 1, 0),
        );
        const selectedOption = ADD_BLOCK_OPTIONS[selectedIndex];
        const previewType =
          selectedOption &&
          isSlashCommandPreviewBlockType(selectedOption.type)
            ? selectedOption.type
            : null;
        const previewTopOffset = previewType
          ? getSlashCommandPreviewTopOffset(
              selectedIndex,
              ADD_BLOCK_MENU_PREVIEW_ROW_SPECS,
              true,
            )
          : 0;

        return (
          <div
            ref={addBlockMenuRef}
            className="fixed z-50"
            style={{ top: addBlockMenu.top, left: addBlockMenu.left }}
            onMouseEnter={clearBlockContextMenuHoverDismissTimer}
            onMouseLeave={scheduleBlockContextMenuHoverDismiss}
          >
            {previewType ? (
              <div
                className="absolute left-full ml-[6px]"
                style={{ top: previewTopOffset }}
              >
                <SlashCommandBlockPreview type={previewType} />
              </div>
            ) : null}
            <div role="menu" className={TASK_DETAILS_BLOCK_MENU_CLASS}>
              {ADD_BLOCK_OPTIONS.map((option, index) => (
                <div key={option.type}>
                  {index === TEXT_BLOCK_OPTIONS.length && (
                    <div
                      role="separator"
                      className="my-1 border-t border-zinc-200 dark:border-zinc-700"
                    />
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className={`${TASK_DETAILS_BLOCK_MENU_ITEM_CLASS} ${
                      isTextBlockFirstLevelMenuType(option.type)
                        ? TASK_DETAILS_BLOCK_MENU_FIRST_LEVEL_TEXT_CLASS
                        : ""
                    } ${
                      index === selectedIndex
                        ? "bg-zinc-100 dark:bg-zinc-800"
                        : ""
                    }`}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() =>
                      setAddBlockMenu((current) =>
                        current ? { ...current, selectedIndex: index } : null,
                      )
                    }
                    onClick={() => handleInsertBlockType(option.type)}
                  >
                    <option.Icon
                      className={`size-4 shrink-0 ${
                        isTextBlockFirstLevelMenuType(option.type)
                          ? TASK_DETAILS_BLOCK_MENU_FIRST_LEVEL_ICON_CLASS
                          : "text-zinc-500 dark:text-zinc-400"
                      }`}
                    />
                    {option.label}
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {slashCommandMenu && (() => {
        const filteredOptions = getSlashCommandOptions(slashCommandMenu.query);
        const selectedIndex = Math.min(
          slashCommandMenu.selectedIndex,
          Math.max(filteredOptions.length - 1, 0),
        );
        const blockOptionCount = filteredOptions.filter(
          (option) => option.kind === "block",
        ).length;
        const selectedOption = filteredOptions[selectedIndex];
        const previewType =
          selectedOption?.kind === "block" &&
          isSlashCommandPreviewBlockType(selectedOption.type)
            ? selectedOption.type
            : null;
        const previewTopOffset = previewType
          ? getSlashCommandPreviewTopOffset(
              selectedIndex,
              filteredOptions,
              !slashCommandMenu.query,
            )
          : 0;

        return (
          <div
            ref={slashCommandMenuRef}
            className="fixed z-50"
            style={{
              top: slashCommandMenu.top,
              left: slashCommandMenu.left,
            }}
            onMouseEnter={clearBlockContextMenuHoverDismissTimer}
            onMouseLeave={scheduleBlockContextMenuHoverDismiss}
          >
            {previewType ? (
              <div
                className="absolute left-full ml-[6px]"
                style={{ top: previewTopOffset }}
              >
                <SlashCommandBlockPreview type={previewType} />
              </div>
            ) : null}
            <div
          role="menu"
              aria-label="Block type commands"
              className={TASK_DETAILS_BLOCK_MENU_CLASS}
          >
            {filteredOptions.map((option, index) => (
                <div key={option.kind === "link" ? "link" : option.type}>
                {!slashCommandMenu.query &&
                    option.kind === "block" &&
                  index === TEXT_BLOCK_OPTIONS.length && (
                    <div
                      role="separator"
                      className="my-1 border-t border-zinc-200 dark:border-zinc-700"
                    />
                  )}
                  {!slashCommandMenu.query &&
                    option.kind === "link" &&
                    blockOptionCount > 0 && (
                      <div
                        role="separator"
                        className="my-1 border-t border-zinc-200 dark:border-zinc-700"
                      />
                    )}
                <button
                  type="button"
                  role="menuitem"
                    className={`${TASK_DETAILS_BLOCK_MENU_ITEM_CLASS} ${
                      option.kind === "block" &&
                      isTextBlockFirstLevelMenuType(option.type)
                        ? TASK_DETAILS_BLOCK_MENU_FIRST_LEVEL_TEXT_CLASS
                        : ""
                    } ${
                    index === selectedIndex
                      ? "bg-zinc-100 dark:bg-zinc-800"
                      : ""
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() =>
                    setSlashCommandMenu((current) =>
                      current ? { ...current, selectedIndex: index } : null,
                    )
                  }
                    onClick={() => handleApplySlashCommandOption(option)}
                >
                  <option.Icon
                    className={`size-4 shrink-0 ${
                      option.kind === "block" &&
                      isTextBlockFirstLevelMenuType(option.type)
                        ? TASK_DETAILS_BLOCK_MENU_FIRST_LEVEL_ICON_CLASS
                        : "text-zinc-500 dark:text-zinc-400"
                    }`}
                  />
                  {option.label}
                </button>
              </div>
            ))}
        </div>
          </div>
        );
      })()}

      {formatMenu && (
        <FormatMenuPortal isModal={isModalLayout}>
        <div
          ref={formatMenuRef}
          className={`${getFormatToolbarPopoverClass(formatMenu)} ${
            isModalLayout ? TASK_DETAILS_MODAL_FORMAT_MENU_CLASS : ""
          }`}
          style={{ left: formatMenu.x, top: formatMenu.y }}
        >
          <FormatToolbarAnchorPlacementProvider
            placement={formatMenu.placement === "below" ? "below" : "above"}
          >
          <div
            className={FORMAT_TOOLBAR_SURFACE_CLASS}
            onMouseEnter={() => {
              formatMenuPointerInsideRef.current = true;
            }}
            onMouseLeave={() => {
              formatMenuPointerInsideRef.current = false;
            }}
            onMouseDownCapture={(event) => {
              if (event.button !== 0) return;
              captureFormatSelectionFromEditor();
            }}
        >
          {showLinkMenu ? (
            <div className="flex w-[min(280px,calc(100vw-2rem))] flex-col gap-2.5 p-2.5">
              <input
                ref={linkTextInputRef}
                type="text"
                value={linkText}
                onChange={(event) => setLinkText(event.target.value)}
                placeholder="Display text"
                aria-label="Link display text"
                className="w-full rounded-[10px] border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
                onMouseDown={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    applyLink();
                  }

                  if (event.key === "Escape") {
                    event.preventDefault();
                    dismissFormatMenu();
                  }
                }}
              />
              <input
                ref={linkUrlInputRef}
                type="text"
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                placeholder="Paste or type a link"
                aria-label="Link URL"
                className="w-full rounded-[10px] border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
                onMouseDown={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    applyLink();
                  }

                  if (event.key === "Escape") {
                    event.preventDefault();
                    dismissFormatMenu();
                  }
                }}
              />
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-blue-600 dark:text-blue-400 ml-1">
                  Cmd/Ctrl+click to open
                </p>
                <div className="flex items-center gap-1">
                  {linkHasExisting ? (
                  <button
                    type="button"
                      onClick={unlinkSelection}
                      className="rounded-md px-2 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      Unlink
                  </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={applyLink}
                    className="rounded-full bg-[#4873c7] px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-[#3f68bd]"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className={FORMAT_TOOLBAR_ROW_CLASS}>
                <FormatToolbarTooltipWrap
                  label="Bold"
                  shortcut={getFormatToolbarShortcut("b")}
                  tooltipId="format-toolbar-bold-tooltip"
                >
                <button
                  type="button"
                  aria-label="Bold"
                    aria-pressed={formatMenuInlineFormats.bold}
                    aria-describedby="format-toolbar-bold-tooltip"
                    className={`${FORMAT_TOOLBAR_TEXT_BUTTON_CLASS} font-bold ${
                      formatMenuInlineFormats.bold
                        ? FORMAT_TOOLBAR_BOLD_ITALIC_ACTIVE_CLASS
                        : ""
                    }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => applyFormat("bold")}
                >
                  B
                </button>
                </FormatToolbarTooltipWrap>
                <FormatToolbarTooltipWrap
                  label="Italic"
                  shortcut={getFormatToolbarShortcut("i")}
                  tooltipId="format-toolbar-italic-tooltip"
                >
                <button
                  type="button"
                  aria-label="Italic"
                    aria-pressed={formatMenuInlineFormats.italic}
                    aria-describedby="format-toolbar-italic-tooltip"
                    className={`${FORMAT_TOOLBAR_TEXT_BUTTON_CLASS} ${
                      formatMenuInlineFormats.italic
                        ? FORMAT_TOOLBAR_BOLD_ITALIC_ACTIVE_CLASS
                        : ""
                    }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => applyFormat("italic")}
                >
                  <HiItalic className="size-4" aria-hidden="true" />
                </button>
                </FormatToolbarTooltipWrap>
                <div aria-hidden="true" className={FORMAT_TOOLBAR_DIVIDER_CLASS} />

                <DetailFormatTextColorDropdown
                  open={openFormatDropdown === "textColor"}
                  onOpenChange={(open) =>
                    setFormatDropdownOpen("textColor", open)
                  }
                  selectedTextColor={formatMenuInlineFormats.textColor}
                  textColorOptions={TEXT_COLOR_OPTIONS}
                  onSelectTextColor={applyTextColor}
                  onPreviewTextColorChange={previewTextColorOnSelection}
                  onPreviewTextColorClear={clearTextColorLivePreview}
                  recentColors={recentFormatColors}
                />

                <DetailFormatHighlightColorDropdown
                  open={openFormatDropdown === "highlight"}
                  onOpenChange={(open) =>
                    setFormatDropdownOpen("highlight", open)
                  }
                  selectedHighlightColor={formatMenuInlineFormats.highlightColor}
                  highlightColorOptions={HIGHLIGHT_COLOR_OPTIONS}
                  isHighlightActive={formatMenuInlineFormats.highlight}
                  onSelectHighlightColor={applyHighlightColor}
                  onPreviewHighlightColorChange={previewHighlightColorOnSelection}
                  onPreviewHighlightColorClear={clearTextColorLivePreview}
                  recentColors={recentFormatColors}
                />

                <div aria-hidden="true" className={FORMAT_TOOLBAR_DIVIDER_CLASS} />

                <DetailFormatListDropdown
                  open={openFormatDropdown === "list"}
                  onOpenChange={(open) => setFormatDropdownOpen("list", open)}
                  onSelect={applyLineBlockType}
                />

                <DetailFormatTypographyDropdown
                  open={openFormatDropdown === "typography"}
                  onOpenChange={(open) => {
                    setFormatDropdownOpen("typography", open);
                    if (open) {
                      syncFormatMenuFontState();
                    }
                  }}
                  blockType={formatMenuBlockType}
                  size={formatMenuFontSize}
                  onSelectBlockType={applyFormatBlockType}
                  onSelectSize={applyFormatFontSize}
                  onSelectPreset={applyFormatTypographyPreset}
                  onBeforeFontSizeStep={prepareFormatFontSizeStep}
                  onPreviewSize={previewFontSizeOnSelection}
                  onPreviewSizeFlush={flushFontSizeLivePreview}
                  onFontSizeSliderDragChange={handleFontSizeSliderDragChange}
                  onPreviewSizeClear={clearTextColorLivePreview}
                  isBlockTypeDisabled={isTypographyPresetBlockTypeDisabled}
                />

                <DetailFormatIndentButtons
                  onIndent={() => applyFormatIndent(1)}
                  onOutdent={() => applyFormatIndent(-1)}
                />

                <DetailFormatFontFamilyDropdown
                  open={openFormatDropdown === "fontFamily"}
                  onOpenChange={(open) => {
                    setFormatDropdownOpen("fontFamily", open);
                    if (open) {
                      syncFormatMenuFontState();
                    }
                  }}
                  familyId={formatMenuFontFamily}
                  onSelectFamily={applyFormatFontFamily}
                  onPreviewFamily={previewFontFamilyOnSelection}
                  onPreviewFamilyClear={clearTextColorLivePreview}
                />

                <DetailFormatLineHeightDropdown
                  open={openFormatDropdown === "lineHeight"}
                  onOpenChange={(open) => {
                    setFormatDropdownOpen("lineHeight", open);
                    if (open) {
                      const editor = editorRef.current;
                      if (editor) {
                        setFormatMenuLineHeight(
                          getDetailSelectionLineHeight(editor),
                        );
                      }
                    }
                  }}
                  lineHeight={formatMenuLineHeight}
                  onSelectLineHeight={applyFormatLineHeight}
                />

                <div aria-hidden="true" className={FORMAT_TOOLBAR_DIVIDER_CLASS} />

                <FormatToolbarTooltipWrap
                  label="Remove formatting"
                  shortcut={getFormatToolbarShortcut("\\")}
                  tooltipId="format-toolbar-clear-tooltip"
                >
                  <button
                    type="button"
                    aria-label="Remove formatting"
                    aria-describedby="format-toolbar-clear-tooltip"
                    className={FORMAT_TOOLBAR_UTILITY_ICON_BUTTON_CLASS}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      captureFormatSelectionFromEditor();
                      clearFormatting();
                    }}
                    >
                    <LuRemoveFormatting
                      className={`text-[16px] ${FORMAT_TOOLBAR_UTILITY_ICON_COLOR}`}
                    />
                  </button>
                </FormatToolbarTooltipWrap>

                <DetailFormatOverflowMenu
                  open={openFormatDropdown === "overflow"}
                  onOpenChange={(open) => {
                    setFormatDropdownOpen("overflow", open);
                    if (open) {
                      syncFormatMenuFontState();
                    }
                  }}
                  menuRef={formatOverflowMenuRef}
                  onLink={openLinkMenu}
                  onUnderline={() => applyFormat("underline")}
                  onStrikethrough={() => applyFormat("strikeThrough")}
                  onSuperscript={() => applyFormat("superscript")}
                  onSubscript={() => applyFormat("subscript")}
                />
                </div>
            </>
          )}
          </div>
          </FormatToolbarAnchorPlacementProvider>
        </div>
        </FormatMenuPortal>
      )}

      <TaskVersionHistoryOffcanvas
        open={isVersionHistoryOpen}
        taskId={taskId}
        onClose={() => setIsVersionHistoryOpen(false)}
        onRestore={applyRestoredTaskVersion}
      />

      {isModalLayout && task && modalFooterConfig ? (
        <footer
          className="task-details-chrome-footer app-frosted-chrome-gradient relative mt-auto flex w-full shrink-0 border-none! items-center justify-between gap-2 px-[22px] py-0 dark:border-zinc-800"
          style={{ minHeight: calendarModalFooterMinHeightPx }}
        >
          {renderModalLayoutFooterBar()}
        </footer>
      ) : null}

      {!isModalLayout &&
      taskId &&
      saveStatus !== "loading" &&
      (saveStatus === "error" ||
        showClipboardNotice ||
        metadataError ||
        (lastSavedAt !== null && saveStatus === "saved")) ? (
        <div className="pointer-events-none absolute bottom-3 right-4 z-10">
          <span className="flex flex-wrap items-center justify-end gap-2 text-xs text-[#82828a] dark:text-[#acacb4]">
            {showClipboardNotice ? <span>{clipboardNoticeMessage}</span> : null}
            {metadataError ? (
              <span className="text-red-600 dark:text-red-400">{metadataError}</span>
            ) : null}
            {saveStatus === "error" ? (
              <span className="pointer-events-auto flex items-center gap-2 text-red-600 dark:text-red-400">
                <span>{saveErrorMessage ?? "Something went wrong"}</span>
                    <button
                      type="button"
                  onClick={() => void saveDetails()}
                  className="rounded-md border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                >
                  Retry
                </button>
              </span>
            ) : null}
            {lastSavedAt && saveStatus === "saved" ? (
              <span>Saved · {formatSaveTime(lastSavedAt, timeFormatPreference)}</span>
            ) : null}
          </span>
                </div>
      ) : null}
      {pdfPreviewSessions.map((session, index) => {
        const editor = editorRef.current;
        const pdfWrapper =
          editor && findPdfAttachmentWrapperByUrl(editor, session.url);
        const canRemoveAppliedPdf = Boolean(
          pdfWrapper && pdfAttachmentHasRemovableAnnotations(pdfWrapper),
        );

        return (
          <TaskDetailPdfPreviewModal
            key={session.id}
            url={session.url}
            title={session.displayName}
            stackLevel={index}
            isTopmost={index === pdfPreviewSessions.length - 1}
            startInAnnotateMode={session.startInAnnotateMode}
            startInExtractTextMode={session.startInExtractTextMode}
            canRemoveApplied={canRemoveAppliedPdf}
            onRemoveApplied={() =>
              handlePdfAnnotateRemoveApplied(session.id, session.url)
            }
            onClose={() => closeDetailPdfPreviewSession(session.id)}
            onApplyAnnotations={(result) =>
              handlePdfAnnotateApply(session.id, session.url, result)
            }
            onExtractedTextForReview={(text) => {
              const editor = editorRef.current;
              const pdfWrapper =
                editor && findPdfAttachmentWrapperByUrl(editor, session.url);
              if (!editor || !pdfWrapper) return;
              const previewImage = findControlledDetailImage(pdfWrapper);
              const src =
                previewImage?.currentSrc ||
                previewImage?.getAttribute("src") ||
                session.url;
              closeDetailPdfPreviewSession(session.id);
              setImageExtractText({
                wrapper: pdfWrapper,
                src,
                reviewText: text,
              });
            }}
          />
        );
      })}
      {imageLightbox &&
      imageLightbox.items[imageLightbox.index] ? (
        (() => {
          const activeItem = imageLightbox.items[imageLightbox.index];
          const activeImage = findControlledDetailImage(activeItem.wrapper);
          const isGif =
            activeImage instanceof HTMLImageElement &&
            isAnimatedDetailImage(activeImage);
          const gifPaused = isDetailImageGifPaused(activeItem.wrapper);
          const allowEditTools = detailImageLightboxAllowsEditTools(
            activeItem.wrapper,
          );
          const { src, alt } = activeItem;

          return (
            <TaskDetailImageLightbox
              key={`${imageLightbox.index}-${src}`}
              src={src}
              alt={alt}
              imageIndex={imageLightbox.index}
              imageCount={imageLightbox.items.length}
              taskTitle={
                imageLightbox.items.length > 1
                  ? getTaskTitleForImageLightbox()
                  : undefined
              }
              hasPrevious={imageLightbox.index > 0}
              hasNext={imageLightbox.index < imageLightbox.items.length - 1}
              onPrevious={() => stepImageLightbox(-1)}
              onNext={() => stepImageLightbox(1)}
              originRect={imageLightbox.originRect}
              getOriginRect={getActiveDetailImageOriginRect}
              onClose={() => setImageLightbox(null)}
              gifPlayback={
                isGif
                  ? {
                      paused: gifPaused,
                      onToggle: handleImageLightboxGifToggle,
                    }
                  : undefined
              }
              onCrop={
                allowEditTools &&
                isCroppableImageSrc(src)
                  ? handleImageLightboxCrop
                  : undefined
              }
              onAnnotate={
                allowEditTools &&
                isAnnotatableImageSrc(src)
                  ? handleImageLightboxAnnotate
                  : undefined
              }
              onExtractText={
                allowEditTools &&
                isOcrExtractableImageSrc(src)
                  ? handleImageLightboxExtractText
                  : undefined
              }
            />
          );
        })()
      ) : null}
      {imageCrop ? (
        <TaskDetailImageCropModal
          src={imageCrop.src}
          onCancel={() => setImageCrop(null)}
          onApply={handleImageCropApply}
        />
      ) : null}
      {imageExtractText && !imageExtractText.reviewText ? (
        <TaskDetailImageCropModal
          mode="extract-text"
          src={imageExtractText.src}
          onCancel={() => setImageExtractText(null)}
          onRecognizedText={(text) => {
            setImageExtractText((current) =>
              current ? { ...current, reviewText: text } : null,
            );
          }}
        />
      ) : null}
      {imageExtractText?.reviewText &&
      imageExtractText.wrapper.isConnected ? (
        <TaskDetailImageExtractReviewPopup
          anchor={imageExtractText.wrapper}
          initialText={imageExtractText.reviewText}
          isInserting={imageExtractInserting}
          onCancel={() => setImageExtractText(null)}
          onExtractAgain={() => {
            const current = imageExtractText;
            if (!current) return;
            if (getPdfAttachmentFromWrapper(current.wrapper)) {
              setImageExtractText(null);
              openDetailPdfPreviewFromWrapper(current.wrapper, {
                startInExtractTextMode: true,
              });
              return;
            }
            setImageExtractText({
              wrapper: current.wrapper,
              src: current.src,
            });
          }}
          onInsert={async (text) => {
            setImageExtractInserting(true);
            try {
              await handleImageExtractText(text);
            } finally {
              setImageExtractInserting(false);
            }
          }}
        />
      ) : null}
      {imageAnnotate ? (
        <TaskDetailImageAnnotateModal
          src={imageAnnotate.src}
          canRemoveAppliedText={Boolean(
            imageAnnotate.wrapper
              .querySelector("img.detail-image")
              ?.getAttribute("data-original-src"),
          )}
          onCancel={() => setImageAnnotate(null)}
          onApply={handleImageAnnotateApply}
          onRemoveAppliedText={handleImageAnnotateRemoveApplied}
        />
      ) : null}
      <UndoButton
        visible={imageEditToast !== null}
        message={imageEditToast ?? ""}
        ariaLabel={
          imageEditToast
            ? `Undo ${imageEditToast.toLowerCase()}`
            : undefined
        }
        onUndo={handleImageEditToastUndo}
      />
      <ConfirmModal
        open={imageDeleteConfirm !== null}
        panelClassName="rounded-[33px]"
        cancelButtonClassName="bg-zinc-50 dark:bg-zinc-800/80"
        title={(() => {
          if (!imageDeleteConfirm) return "Delete";
          const { targets } = imageDeleteConfirm;
          if (targets.length > 1) {
            const hasImages = targets.some((target) => target.kind === "image");
            const hasFiles = targets.some((target) => target.kind === "file");
            if (hasImages && hasFiles) return "Delete attachments";
            if (hasFiles) return "Delete files";
            return "Delete images";
          }
          if (targets[0]?.kind === "file" && targets[0]?.isPdf) {
            return "Delete PDF";
          }
          return targets[0]?.kind === "file" ? "Delete file" : "Delete image";
        })()}
        titleAccessory={(() => {
          if (!imageDeleteConfirm) return undefined;

          const previewTargets = imageDeleteConfirm.targets.filter(
            (target) => target.kind === "image" && target.previewSrc,
          );
          const fileTargets = imageDeleteConfirm.targets.filter(
            (target) => target.kind === "file",
          );
          const filePreviewTargets = fileTargets.filter(
            (target) => target.previewSrc,
          );
          if (
            previewTargets.length === 0 &&
            filePreviewTargets.length === 0 &&
            fileTargets.length === 0
          ) {
            return undefined;
          }

          const maxPreviews =
            imageDeleteConfirm.targets.length > 1
              ? Math.min(3, previewTargets.length + filePreviewTargets.length)
              : 1;

          const thumbnails = [
            ...previewTargets,
            ...filePreviewTargets,
          ].slice(0, maxPreviews);

          return (
            <span className="flex max-w-[11rem] items-center gap-1">
              {thumbnails.map((target, index) => (
                <img
                  key={`preview-${index}`}
                  src={target.previewSrc}
                  alt=""
                  className="h-[25px] w-auto max-w-[5.5rem] rounded-[5px] border border-zinc-200 object-contain dark:border-zinc-700"
                  draggable={false}
                />
              ))}
              {fileTargets.length === 1 &&
              imageDeleteConfirm.targets.length === 1 &&
              filePreviewTargets.length === 0 ? (
                <span className="max-w-full truncate text-sm font-medium text-zinc-500 dark:text-zinc-400">
                  {fileTargets[0]?.displayName}
                </span>
              ) : null}
            </span>
          );
        })()}
        message={(() => {
          if (!imageDeleteConfirm) return "";
          const { targets } = imageDeleteConfirm;
          if (targets.length > 1) {
            const hasImages = targets.some((target) => target.kind === "image");
            const hasFiles = targets.some((target) => target.kind === "file");
            if (hasImages && hasFiles) {
              return "Are you sure you want to delete these attachments? This cannot be undone.";
            }
            if (hasFiles) {
              return "Are you sure you want to delete these files? This cannot be undone.";
            }
            return "Are you sure you want to delete these images? This cannot be undone.";
          }
          if (targets[0]?.kind === "file" && targets[0]?.isPdf) {
            return "Are you sure you want to delete this PDF? This cannot be undone.";
          }
          return targets[0]?.kind === "file"
            ? "Are you sure you want to delete this file? This cannot be undone."
            : "Are you sure you want to delete this image? This cannot be undone.";
        })()}
        confirmLabel="Delete"
        onConfirm={confirmPendingImageDelete}
        onCancel={() => setImageDeleteConfirm(null)}
      />
    </section>
  );
}
