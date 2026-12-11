"use client";

// import { GrDocumentTime } from "react-icons/gr";
import { HiOutlineDocumentText } from "react-icons/hi2";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { authClient, useSession } from "@/lib/auth-client";
import { BiCheckboxChecked, BiChevronDown } from "react-icons/bi";
import { BiSolidCheckboxChecked } from "react-icons/bi";

import { BsArchiveFill } from "react-icons/bs";
import { IoIosSearch } from "react-icons/io";
import { LABEL_PRESET_COLORS } from "@/lib/label-colors";
import { getInboxListId } from "@/lib/inbox-list";
import {
  getLabelDotColor,
  getLabelSidebarTitleStyle,
} from "@/lib/label-colors";
import { IoMdPricetag } from "react-icons/io";

import { AiFillTag } from "react-icons/ai";

import {
  LuInbox,
  LuKeyboard,
  LuList,
  LuPlus,
  LuStar,
} from "react-icons/lu";
import { PiCalendarDots, PiDotsThreeBold } from "react-icons/pi";
import { LuCalendarDays } from "react-icons/lu";
import { BsCalendar2 } from "react-icons/bs";
import { CiCalendar } from "react-icons/ci";

import { useSidebarBackground } from "@/lib/sidebar-background";
import { useContextWindowShell } from "@/lib/use-context-window-shell";
import { useImportantEnabled } from "@/lib/important-settings";

import type {
  CompletedTask,
  ListFolder,
  SearchTask,
  SidebarHoverPreview,
  TaskLabel,
  TaskListItem,
  TodoList,
} from "./todo-app";
import {
  buildSidebarTopLevelEntries,
  computeNestedListMoveToTopLevel,
  computeSidebarTopLevelAfterReorder,
  getListsForFolder,
  getTopLevelIndexForNewFolderAfterFirstList,
  getTopLevelIndexForNewListAtTop,
} from "@/lib/sidebar-list-layout";
import {
  getFolderDropTargetFromPoint,
  getListDropIndex,
  getSidebarTopLevelRowElements,
} from "./list-reorder";
import {
  applyLabelRowShifts,
  getLabelDropIndex,
  getLabelRowElements,
  reorderLabelIds,
} from "./label-reorder";
import { getReorderTargetIndex } from "./task-reorder";
import { ConfirmModal } from "./confirm-modal";
import { MacCmdIcon } from "./mac-cmd-icon";
import {
  isSearchModalShortcutKeydown,
} from "@/lib/keyboard-shortcuts-catalog";
import { useKeyboardPlatformIsApple } from "@/lib/keyboard-platform-override-settings";
import { EditListModal } from "./edit-list-modal";
import { RenameListModal } from "./rename-list-modal";
import { FiSettings } from "react-icons/fi";
import { getListColor } from "@/lib/list-colors";
import { SidebarAccountMenu } from "./sidebar-account-menu";
import { SidebarNavigationArrows } from "./sidebar-navigation-arrows";
import {
  LabelContextMenu,
  clampLabelContextMenuPosition,
  getLabelContextMenuPositionFromRowAnchor,
} from "./label-context-menu";
import {
  ListContextMenu,
  clampListContextMenuPosition,
  getListContextMenuPositionFromRowAnchor,
} from "./list-context-menu";
import {
  SidebarAddContextMenu,
  getSidebarAddContextMenuPositionFromAnchor,
  type SidebarAddContextMenuPosition,
} from "./sidebar-add-context-menu";
import {
  FolderContextMenu,
  getFolderContextMenuPositionFromRowAnchor,
} from "./folder-context-menu";
import {
  SIDEBAR_FOLDER_ICON_CLASS,
  SidebarFolderIcon,
} from "./sidebar-folder-icon";
import { TodayCalendarIcon } from "./today-calendar-icon";


import { SearchModalLoadingShell } from "./search-modal-skeleton";

const SearchModal = dynamic(
  () => import("./search-modal").then((module) => module.SearchModal),
  { ssr: false, loading: () => <SearchModalLoadingShell /> },
);

const SettingsModal = dynamic(
  () =>
    import("./settings-modal").then((module) => module.SettingsModal),
  { ssr: false },
);

const KeyboardShortcutsModal = dynamic(
  () =>
    import("./keyboard-shortcuts-modal").then(
      (module) => module.KeyboardShortcutsModal,
    ),
  { ssr: false },
);

const ArchiveModal = dynamic(
  () => import("./archive-modal").then((module) => module.ArchiveModal),
  { ssr: false },
);

const CompletedTasksModal = dynamic(
  () =>
    import("./completed-tasks-modal").then(
      (module) => module.CompletedTasksModal,
    ),
  { ssr: false },
);

type SettingsModalSection =
  | "account"
  | "general"
  | "tasks"
  | "calendar"
  | "storage";

function getTotalActiveTaskCount(taskCountByListId: Record<string, number>) {
  return Object.values(taskCountByListId).reduce((sum, count) => sum + count, 0);
}

const NAV_ITEM_TEXT_CLASS = {
  today: "ptxt-list-nav-today",
  upcoming: "ptxt-list-nav-today",
  inbox: "ptxt-list-nav-inbox",
  all: "ptxt-list-nav-all",
  important: "ptxt-list-nav-important",
  calendar: "ptxt-list-nav-calendar",
} as const;

const NAV_ITEM_ICON_CLASS = {
  today: "ptxt-list-nav-today-icon",
  upcoming: "ptxt-list-nav-today-icon",
  inbox: "ptxt-list-nav-inbox-icon",
  all: "ptxt-list-nav-all-icon",
  important: "ptxt-list-nav-important-icon",
  calendar: "ptxt-list-nav-calendar-icon",
} as const;

const NAV_ITEMS = [
  { label: "Search", action: "search" as const },
  { label: "Today", action: "today" as const },
  { label: "All Recent", action: "all" as const },
  { label: "Inbox", action: "inbox" as const },
  // { label: "Next 7 days", action: "next7days" as const },
  // "All" takes the slot Important used to have; Important follows it only
  // when enabled in Settings → General.
  { label: "Important", action: "important" as const },
  { label: "Upcoming", action: "upcoming" as const },
  { label: "Calendar", action: "calendar" as const },
];

const EXPANDED_FOLDERS_STORAGE_KEY = "sidebar-expanded-list-folders";

function readExpandedFolderIds() {
  if (typeof window === "undefined") return new Set<string>();

  try {
    const raw = window.localStorage.getItem(EXPANDED_FOLDERS_STORAGE_KEY);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((value): value is string => typeof value === "string"))
      : new Set<string>();
  } catch {
    return new Set<string>();
  }
}

function writeExpandedFolderIds(folderIds: Set<string>) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    EXPANDED_FOLDERS_STORAGE_KEY,
    JSON.stringify([...folderIds]),
  );
}

type SidebarProps = {
  lists: TodoList[];
  folders: ListFolder[];
  labels: TaskLabel[];
  taskCountByListId: Record<string, number>;
  taskCountByLabelId: Record<string, number>;
  navTaskCounts: {
    today: number;
    inbox: number;
    important: number;
  };
  completedTasks: CompletedTask[];
  searchTasks: SearchTask[];
  completingTaskIds?: Set<string>;
  checkAnimatingTaskIds?: Set<string>;
  calendarTasks: TaskListItem[];
  selectedListId: string | null;
  suppressListSelectionHighlightId?: string | null;
  selectedLabelId: string | null;
  isTodaySelected: boolean;
  isUpcomingSelected: boolean;
  isInboxSelected: boolean;
  // isNext7DaysSelected: boolean;
  isAllSelected: boolean;
  isImportantSelected: boolean;
  isCalendarSelected: boolean;
  selectedTaskId: string | null;
  onSelectList: (listId: string) => void;
  onSelectLabel: (labelId: string) => void;
  onSelectToday: () => void;
  onSelectUpcoming: () => void;
  onSelectInbox: () => void;
  // onSelectNext7Days: () => void;
  onSelectAll: () => void;
  onSelectImportant: () => void;
  onSelectCalendar: () => void;
  onSelectCompletedTask: (taskId: string, listId: string) => void;
  onSelectSearchTask: (taskId: string, listId: string) => void;
  onToggleTask: (taskId: string) => void;
  onArchiveTask: (taskId: string) => void | Promise<void>;
  onAddList: (name: string, options?: { topLevelIndex?: number }) => void;
  onAddFolder: (name: string, options?: { topLevelIndex?: number }) => void;
  onAddLabel: (name: string, color: string) => void;
  onRenameList: (listId: string, name: string) => void;
  onUpdateList: (
    listId: string,
    input: {
      name: string;
      folderId: string | null;
      color: string | null;
      viewMode?: "stack" | "kanban";
      defaultCreateAsNote?: boolean;
    },
  ) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onRemoveList: (listId: string) => void;
  onRemoveFolder: (folderId: string) => void;
  onMoveListToFolder: (listId: string, folderId: string | null) => void;
  onRenameLabel: (labelId: string, name: string) => void;
  onRemoveLabel: (labelId: string) => void;
  onUpdateLabelColor: (labelId: string, color: string) => void;
  onReorderLists?: (payload: {
    lists: TodoList[];
    folders: ListFolder[];
  }) => void;
  onReorderLabels?: (labelIds: string[]) => void;
  onArchivedTasksRestored?: (
    tasks: import("@/app/actions/todo").RestoredTaskItem[],
  ) => void;
  onPurgeEmptyTasks?: (taskIds: string[]) => void;
  onPermanentDeleteTaskFromStorage?: (taskId: string) => void | Promise<void>;
  onUncompleteTaskFromStorage?: (taskId: string) => void | Promise<void>;
  onSidebarHoverStart?: (preview: SidebarHoverPreview) => void;
  onSidebarHoverEnd?: () => void;
  sidebarHoverPreview?: SidebarHoverPreview | null;
  compactDrawer?: boolean;
  drawerOpen?: boolean;
  onDrawerClose?: () => void;
  taskDropHighlightListId?: string | null;
  canNavigateBack?: boolean;
  canNavigateForward?: boolean;
  onNavigateBack?: () => void;
  onNavigateForward?: () => void;
  settingsModalOpen?: boolean;
  settingsModalSection?: SettingsModalSection;
  settingsModalNonce?: number;
  onSettingsModalOpenChange?: (open: boolean) => void;
  onRequestOpenSettingsModal?: (section: SettingsModalSection) => void;
};

const LIST_DRAG_THRESHOLD_PX = 5;
const LABEL_DRAG_THRESHOLD_PX = 5;

const SIDEBAR_ROW_COUNT_CLASS =
  "pointer-events-none absolute right-[var(--sidebar-row-trailing-inset)] top-1/2 -translate-y-1/2 text-xs tabular-nums ptxt-400 transition-opacity group-hover:opacity-0 dark:ptxt-500";

const SIDEBAR_ROW_COUNT_STATIC_CLASS =
  "pointer-events-none absolute right-[var(--sidebar-row-trailing-inset)] top-1/2 -translate-y-1/2 text-xs tabular-nums ptxt-400 dark:ptxt-500";

const SIDEBAR_CALENDAR_SHORTCUT_CLASS =
  "pointer-events-none absolute right-[var(--sidebar-row-trailing-inset)] top-1/2 flex -translate-y-1/2 items-center gap-0.5 text-[8px] font-medium leading-none text-[#c8c8c8]";

const SIDEBAR_NAV_ITEM_SIZE_CLASS =
  "h-[36px] min-h-[36px] max-h-[36px] shrink-0";

const SIDEBAR_ROW_MENU_WRAPPER_CLASS =
  "absolute right-[var(--sidebar-row-trailing-inset)] top-1/2 -translate-y-1/2";

const SIDEBAR_LIST_ROW_MENU_WRAPPER_CLASS =
  "absolute right-[calc(var(--sidebar-row-trailing-inset)-7px)] top-1/2 -translate-y-1/2";

const SIDEBAR_LABEL_ROW_MENU_WRAPPER_CLASS =
  "absolute right-[calc(var(--sidebar-row-trailing-inset)-7px)] top-1/2 -translate-y-1/2";

/** Left fraction of a list row that opens the task-list hover preview. */
const LIST_ROW_TASK_PREVIEW_HOVER_WIDTH_FRACTION = 0.7;
const SIDEBAR_LIST_MENU_HOVER_OPEN_MS = 100;
const SIDEBAR_LIST_MENU_HOVER_CLOSE_MS = 120;

function isPointerInListRowTaskPreviewZone(
  clientX: number,
  rowRect: DOMRect,
): boolean {
  return (
    clientX - rowRect.left <=
    rowRect.width * LIST_ROW_TASK_PREVIEW_HOVER_WIDTH_FRACTION
  );
}

function findSidebarNavRow(
  scrollRoot: HTMLElement,
  kind: "list" | "label" | "folder",
  id: string,
): HTMLElement | null {
  const escapedId =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(id)
      : id.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

  if (kind === "label") {
    return scrollRoot.querySelector<HTMLElement>(
      `[data-label-id="${escapedId}"]`,
    );
  }

  if (kind === "folder") {
    return scrollRoot.querySelector<HTMLElement>(
      `[data-folder-id="${escapedId}"]`,
    );
  }

  return (
    scrollRoot.querySelector<HTMLElement>(
      `[data-sidebar-list-id="${escapedId}"]`,
    ) ??
    scrollRoot.querySelector<HTMLElement>(`[data-list-id="${escapedId}"]`) ??
    scrollRoot.querySelector<HTMLElement>(
      `[data-sidebar-nested-list-id="${escapedId}"]`,
    )
  );
}

function getSidebarRowMenuButtonClass(menuOpen: boolean) {
  return `flex size-[22px] items-center justify-center rounded-full ptxt-500 text-[12px] transition-opacity hover:bg-zinc-200/80 hover:ptxt-900 dark:ptxt-400 dark:hover:bg-zinc-700 dark:hover:ptxt-50 cursor-pointer ${
    menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
  }`;
}

function shouldStartListDrag(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return true;

  return !target.closest(
    "input, button, textarea, select, a, [role='menu'], [role='menuitem']",
  );
}

const itemClassName =
  "flex ml-[2px] gap-[6px]! mb-px w-[230px] pl-[14px]! items-center rounded-r-[6px]! rounded-l-[7px] text-left text-sm transition-colors cursor-pointer";

function getItemClassName(isSelected: boolean, baseClassName = itemClassName) {
  const heightClass = SIDEBAR_NAV_ITEM_SIZE_CLASS;

  return `${baseClassName} ${heightClass} ${
    isSelected
      ? "bg-[#e9ebee] font-medium ptxt-950 dark:bg-zinc-800 dark:ptxt-50"
      : "ptxt-900 hover:bg-zinc-200/60 dark:ptxt-50 dark:hover:bg-zinc-800/60"
  }`;
}

function SidebarTruncatedText({
  text,
  className,
  onDoubleClick,
}: {
  text: string;
  className?: string;
  onDoubleClick?: (event: MouseEvent<HTMLSpanElement>) => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [showTitleTooltip, setShowTitleTooltip] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    function measureOverflow() {
      const el = ref.current;
      if (!el) {
        setShowTitleTooltip(false);
        return;
      }
      setShowTitleTooltip(el.scrollWidth > el.clientWidth + 1);
    }

    measureOverflow();
    const resizeObserver = new ResizeObserver(measureOverflow);
    resizeObserver.observe(element);
    return () => resizeObserver.disconnect();
  }, [text]);

  return (
    <span
      ref={ref}
      className={className}
      title={showTitleTooltip ? text : undefined}
      onDoubleClick={onDoubleClick}
    >
      {text}
    </span>
  );
}

function SearchShortcutHint() {
  const isApple = useKeyboardPlatformIsApple();

  return (
    <div
      className={`mr-[1px] ml-auto flex min-w-[37px] shrink-0 items-center justify-center border border-[#eee8ef] bg-[#EcEcEf] px-1 dark:border-zinc-700 dark:bg-zinc-800 ${
        isApple ? "rounded-full h-[25px]" : "rounded-[10px] h-[24px]"
      }`}
      aria-hidden="true"
    >
      {isApple ? (
        <div className="flex items-center gap-px text-zinc-400/80">
          <MacCmdIcon className="size-[9px] shrink-0" />
          <span className="text-[10px] font-bold leading-none text-zinc-400/80">
            +K
          </span>
        </div>
      ) : (
        <span className="text-[9px] font-bold leading-none tracking-tight text-zinc-400/80">
          Ctrl + K
        </span>
      )}
    </div>
  );
}

export function Sidebar({
  lists,
  folders,
  labels,
  taskCountByListId,
  taskCountByLabelId,
  navTaskCounts,
  completedTasks,
  searchTasks,
  completingTaskIds,
  checkAnimatingTaskIds,
  calendarTasks,
  selectedListId,
  suppressListSelectionHighlightId = null,
  selectedLabelId,
  isTodaySelected,
  isUpcomingSelected,
  isInboxSelected,
  // isNext7DaysSelected,
  isAllSelected,
  isImportantSelected,
  isCalendarSelected,
  selectedTaskId,
  onSelectList,
  onSelectLabel,
  onSelectToday,
  onSelectUpcoming,
  onSelectInbox,
  // onSelectNext7Days,
  onSelectAll,
  onSelectImportant,
  onSelectCalendar,
  onSelectCompletedTask,
  onSelectSearchTask,
  onToggleTask,
  onArchiveTask,
  onAddList,
  onAddFolder,
  onAddLabel,
  onRenameList,
  onUpdateList,
  onRenameFolder,
  onRemoveList,
  onRemoveFolder,
  onMoveListToFolder,
  onRenameLabel,
  onRemoveLabel,
  onUpdateLabelColor,
  onReorderLists,
  onReorderLabels,
  onArchivedTasksRestored,
  onPurgeEmptyTasks,
  onPermanentDeleteTaskFromStorage,
  onUncompleteTaskFromStorage,
  onSidebarHoverStart,
  onSidebarHoverEnd,
  sidebarHoverPreview = null,
  compactDrawer = false,
  drawerOpen = false,
  onDrawerClose,
  taskDropHighlightListId = null,
  canNavigateBack = false,
  canNavigateForward = false,
  onNavigateBack,
  onNavigateForward,
  settingsModalOpen = false,
  settingsModalSection = "account",
  settingsModalNonce = 0,
  onSettingsModalOpenChange,
  onRequestOpenSettingsModal,
}: SidebarProps) {
  const { presentation: sidebarBackground } = useSidebarBackground();
  const { importantEnabled } = useImportantEnabled();
  const visibleNavItems = (importantEnabled
    ? NAV_ITEMS
    : NAV_ITEMS.filter((item) => item.action !== "important")
  ).filter((item) => item.action !== "all");
  const closeDrawer = () => onDrawerClose?.();
  const [orderedLists, setOrderedLists] = useState(lists);
  const [orderedFolders, setOrderedFolders] = useState(folders);
  const [orderedLabels, setOrderedLabels] = useState(labels);
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [dropIndicatorTop, setDropIndicatorTop] = useState<number | null>(null);
  const [listDragOverFolderId, setListDragOverFolderId] = useState<string | null>(
    null,
  );
  const [labelDropIndicatorTop, setLabelDropIndicatorTop] = useState<
    number | null
  >(null);
  const [isCompletedModalOpen, setIsCompletedModalOpen] = useState(false);
  const [completedRevealOrigin, setCompletedRevealOrigin] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [isLabelsOpen, setIsLabelsOpen] = useState(true);
  const [isAddLabelOpen, setIsAddLabelOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchRevealOrigin, setSearchRevealOrigin] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [settingsRevealOrigin, setSettingsRevealOrigin] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isKeyboardShortcutsOpen, setIsKeyboardShortcutsOpen] = useState(false);
  const [keyboardShortcutsRevealOrigin, setKeyboardShortcutsRevealOrigin] =
    useState<{
      x: number;
      y: number;
    } | null>(null);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [archiveRevealOrigin, setArchiveRevealOrigin] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const [openMenuListId, setOpenMenuListId] = useState<string | null>(null);
  const [listMenuPosition, setListMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const [openMenuFolderId, setOpenMenuFolderId] = useState<string | null>(null);
  const [folderMenuPosition, setFolderMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const [openMenuLabelId, setOpenMenuLabelId] = useState<string | null>(null);
  const [labelMenuPosition, setLabelMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const [renameList, setRenameList] = useState<TodoList | null>(null);
  const [editList, setEditList] = useState<TodoList | null>(null);
  const [removeList, setRemoveList] = useState<TodoList | null>(null);
  const [renameFolder, setRenameFolder] = useState<ListFolder | null>(null);
  const [removeFolder, setRemoveFolder] = useState<ListFolder | null>(null);
  const [renameLabel, setRenameLabel] = useState<TaskLabel | null>(null);
  const [removeLabel, setRemoveLabel] = useState<TaskLabel | null>(null);
  const [isAddListOpen, setIsAddListOpen] = useState(false);
  const [isAddFolderOpen, setIsAddFolderOpen] = useState(false);
  const [isBottomAddMenuOpen, setIsBottomAddMenuOpen] = useState(false);
  const [isListsHeaderAddMenuOpen, setIsListsHeaderAddMenuOpen] =
    useState(false);
  const listMenuShell = useContextWindowShell(openMenuListId !== null);
  const folderMenuShell = useContextWindowShell(openMenuFolderId !== null);
  const labelMenuShell = useContextWindowShell(openMenuLabelId !== null);
  const bottomAddMenuShell = useContextWindowShell(isBottomAddMenuOpen);
  const listsHeaderAddMenuShell = useContextWindowShell(
    isListsHeaderAddMenuOpen,
  );
  const lastListMenuIdRef = useRef<string | null>(null);
  const lastFolderMenuIdRef = useRef<string | null>(null);
  const lastLabelMenuIdRef = useRef<string | null>(null);
  const lastListMenuPositionRef = useRef<{
    top: number;
    left: number;
  } | null>(null);
  const lastFolderMenuPositionRef = useRef<{
    top: number;
    left: number;
  } | null>(null);
  const lastLabelMenuPositionRef = useRef<{
    top: number;
    left: number;
  } | null>(null);
  const lastBottomAddMenuPositionRef =
    useRef<SidebarAddContextMenuPosition | null>(null);
  const [bottomAddMenuPosition, setBottomAddMenuPosition] =
    useState<SidebarAddContextMenuPosition | null>(null);
  const bottomAddMenuRef = useRef<HTMLDivElement>(null);
  const bottomAddMenuPortalRef = useRef<HTMLDivElement>(null);
  const bottomAddMenuCloseTimerRef = useRef<number | null>(null);
  const bottomAddMenuOpenTimerRef = useRef<number | null>(null);
  const lastListsHeaderAddMenuPositionRef =
    useRef<SidebarAddContextMenuPosition | null>(null);
  const [listsHeaderAddMenuPosition, setListsHeaderAddMenuPosition] =
    useState<SidebarAddContextMenuPosition | null>(null);
  const listsHeaderAddMenuRef = useRef<HTMLDivElement>(null);
  const listsHeaderAddMenuPortalRef = useRef<HTMLDivElement>(null);
  const listsHeaderAddMenuCloseTimerRef = useRef<number | null>(null);
  const listsHeaderAddMenuOpenTimerRef = useRef<number | null>(null);
  const pendingAddListTopLevelIndexRef = useRef<number | undefined>(undefined);
  const pendingAddFolderTopLevelIndexRef = useRef<number | undefined>(
    undefined,
  );
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [listNameDraft, setListNameDraft] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const listMenuOpenTimerRef = useRef<number | null>(null);
  const listMenuCloseTimerRef = useRef<number | null>(null);
  const hoverOpenedListMenuIdRef = useRef<string | null>(null);
  const labelMenuOpenTimerRef = useRef<number | null>(null);
  const labelMenuCloseTimerRef = useRef<number | null>(null);
  const hoverOpenedLabelMenuIdRef = useRef<string | null>(null);
  const folderMenuRef = useRef<HTMLDivElement>(null);
  const labelMenuRef = useRef<HTMLDivElement>(null);
  const listPanelScrollRef = useRef<HTMLElement>(null);
  const [hasVerticalScroll, setHasVerticalScroll] = useState(false);
  const [sidebarNavScrollRequest, setSidebarNavScrollRequest] = useState(0);
  const sidebarNavScrollTargetRef = useRef<{
    kind: "list" | "label" | "folder";
    id: string;
  } | null>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const labelContainerRef = useRef<HTMLDivElement>(null);
  const listNameInputRef = useRef<HTMLInputElement>(null);
  const lastMousePositionRef = useRef({
    x: typeof window !== "undefined" ? window.innerWidth / 2 : 0,
    y: typeof window !== "undefined" ? window.innerHeight * 0.12 : 0,
  });
  const dragStateRef = useRef<{
    sourceRow: HTMLElement;
    captureTarget: HTMLElement;
    dragMode: "top-level" | "nested-list";
    sourceIndex: number;
    dropIndex: number;
    pointerId: number;
    startClientY: number;
    rowHeight: number;
    appliedTargetIndex: number | null;
    folderDropTargetId: string | null;
  } | null>(null);
  const labelDragStateRef = useRef<{
    sourceRow: HTMLElement;
    captureTarget: HTMLElement;
    sourceIndex: number;
    dropIndex: number;
    labelIds: string[];
    pointerId: number;
    startClientY: number;
    rowHeight: number;
    appliedTargetIndex: number | null;
  } | null>(null);
  const suppressListClickRef = useRef(false);
  const suppressFolderClickRef = useRef(false);
  const suppressLabelClickRef = useRef(false);
  const expandedFoldersHydratedRef = useRef(false);
  /** Skip auto-expanding a folder when opening its list from search. */
  const keepFolderCollapsedOnListSelectRef = useRef<Set<string>>(new Set());


  useEffect(() => {
    const element = listPanelScrollRef.current;
    if (!element) return;

    function updateVerticalScrollState() {
      const scrollElement = listPanelScrollRef.current;
      if (!scrollElement) return;
      setHasVerticalScroll(scrollElement.scrollHeight > scrollElement.clientHeight);
    }

    updateVerticalScrollState();

    const resizeObserver = new ResizeObserver(updateVerticalScrollState);
    resizeObserver.observe(element);

    return () => {
      resizeObserver.disconnect();
    };
  }, [
    isLabelsOpen,
    labels.length,
    folders.length,
    lists.length,
    orderedFolders.length,
    orderedLabels.length,
    orderedLists.length,
  ]);

  useEffect(() => {
    setOrderedLists(lists);
  }, [lists]);

  useEffect(() => {
    setOrderedFolders(folders);
  }, [folders]);

  useEffect(() => {
    setOrderedLabels(labels);
  }, [labels]);

  useEffect(() => {
    if (expandedFoldersHydratedRef.current) return;
    expandedFoldersHydratedRef.current = true;
    setExpandedFolderIds(readExpandedFolderIds());
  }, []);

  useEffect(() => {
    if (!expandedFoldersHydratedRef.current) return;
    writeExpandedFolderIds(expandedFolderIds);
  }, [expandedFolderIds]);

  useEffect(() => {
    if (!selectedListId) return;

    const selectedList = orderedLists.find((list) => list.id === selectedListId);
    if (!selectedList?.folderId) return;

    const folderId = selectedList.folderId;
    if (keepFolderCollapsedOnListSelectRef.current.has(folderId)) {
      keepFolderCollapsedOnListSelectRef.current.delete(folderId);
      return;
    }

    setExpandedFolderIds((current) => {
      if (current.has(folderId)) return current;
      return new Set([...current, folderId]);
    });
  }, [orderedLists, selectedListId]);

  function requestSidebarNavScroll(
    kind: "list" | "label" | "folder",
    id: string,
    options?: { expandFolder?: boolean },
  ) {
    if (kind === "label") {
      setIsLabelsOpen(true);
    }
    if (kind === "folder" && options?.expandFolder !== false) {
      setExpandedFolderIds((current) => {
        if (current.has(id)) return current;
        return new Set([...current, id]);
      });
    }
    sidebarNavScrollTargetRef.current = { kind, id };
    setSidebarNavScrollRequest((current) => current + 1);
  }

  useEffect(() => {
    if (!sidebarNavScrollRequest) return;

    const target = sidebarNavScrollTargetRef.current;
    if (!target) return;

    const scrollRoot = listPanelScrollRef.current;
    if (!scrollRoot) return;

    let cancelled = false;
    let attempt = 0;

    const tryScroll = () => {
      if (cancelled) return;

      const row = findSidebarNavRow(scrollRoot, target.kind, target.id);
      if (row) {
        row.scrollIntoView({ block: "nearest", inline: "nearest" });
        sidebarNavScrollTargetRef.current = null;
        return;
      }

      attempt += 1;
      if (attempt < 12) {
        requestAnimationFrame(tryScroll);
      }
    };

    requestAnimationFrame(tryScroll);

    return () => {
      cancelled = true;
    };
  }, [
    sidebarNavScrollRequest,
    isLabelsOpen,
    expandedFolderIds,
    selectedListId,
    selectedLabelId,
    orderedLists.length,
    orderedLabels.length,
  ]);

  useEffect(() => {
    if (!editingListId) return;

    requestAnimationFrame(() => {
      const input = listNameInputRef.current;
      if (!input) return;

      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    });
  }, [editingListId]);

  useEffect(() => {
    function trackMousePosition(event: globalThis.MouseEvent) {
      lastMousePositionRef.current = {
        x: event.clientX,
        y: event.clientY,
      };
    }

    document.addEventListener("mousemove", trackMousePosition);
    return () => document.removeEventListener("mousemove", trackMousePosition);
  }, []);

  function openSearchModal(origin: { x: number; y: number }) {
    setSearchRevealOrigin(origin);
    setIsSearchOpen(true);
  }

  function openSettingsModal(
    origin: { x: number; y: number },
    section: SettingsModalSection = "account",
  ) {
    setSettingsRevealOrigin(origin);
    onRequestOpenSettingsModal?.(section);
    setIsProfileMenuOpen(false);
  }

  function openKeyboardShortcutsModal(origin: { x: number; y: number }) {
    setKeyboardShortcutsRevealOrigin(origin);
    setIsKeyboardShortcutsOpen(true);
  }

  const router = useRouter();
  const { data: session } = useSession();

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  function openArchiveModal(origin: { x: number; y: number }) {
    setArchiveRevealOrigin(origin);
    setIsArchiveOpen(true);
    setIsCompletedModalOpen(false);
  }

  function openCompletedModal(origin: { x: number; y: number }) {
    setCompletedRevealOrigin(origin);
    setIsCompletedModalOpen(true);
    setIsArchiveOpen(false);
  }

  useEffect(() => {
    function handleSearchShortcut(event: KeyboardEvent) {
      if (!isSearchModalShortcutKeydown(event)) return;

      event.preventDefault();
      openSearchModal(lastMousePositionRef.current);
    }

    document.addEventListener("keydown", handleSearchShortcut);
    return () => document.removeEventListener("keydown", handleSearchShortcut);
  }, []);

  useEffect(() => {
    function handleSettingsShortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key !== "," && event.code !== "Comma") return;
      if (event.altKey || event.shiftKey) return;

      event.preventDefault();
      event.stopPropagation();
      openSettingsModal(lastMousePositionRef.current, "general");
    }

    document.addEventListener("keydown", handleSettingsShortcut, true);
    return () =>
      document.removeEventListener("keydown", handleSettingsShortcut, true);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: globalThis.MouseEvent) {
      if (
        isProfileMenuOpen &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setIsProfileMenuOpen(false);
      }
      if (!menuRef.current?.contains(event.target as Node)) {
        closeListMenu();
      }
      if (!folderMenuRef.current?.contains(event.target as Node)) {
        closeFolderMenu();
      }
      if (!labelMenuRef.current?.contains(event.target as Node)) {
        setOpenMenuLabelId(null);
        setLabelMenuPosition(null);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isProfileMenuOpen]);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      if (
        isSearchOpen ||
        renameList ||
        editList ||
        removeList ||
        renameFolder ||
        removeFolder ||
        isAddListOpen ||
        isAddFolderOpen ||
        isAddLabelOpen ||
        renameLabel ||
        removeLabel
      ) {
        return;
      }

      if (openMenuLabelId) {
        event.preventDefault();
        setOpenMenuLabelId(null);
        setLabelMenuPosition(null);
        return;
      }

      if (openMenuFolderId) {
        event.preventDefault();
        closeFolderMenu();
        return;
      }

      if (openMenuListId) {
        event.preventDefault();
        closeListMenu();
        return;
      }

      if (isBottomAddMenuOpen) {
        event.preventDefault();
        closeBottomAddMenu();
        return;
      }

      if (isListsHeaderAddMenuOpen) {
        event.preventDefault();
        closeListsHeaderAddMenu();
      }
    }

    if (
      !openMenuLabelId &&
      !openMenuListId &&
      !openMenuFolderId &&
      !isBottomAddMenuOpen &&
      !isListsHeaderAddMenuOpen
    ) {
      return;
    }

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [
    openMenuLabelId,
    openMenuListId,
    openMenuFolderId,
    isSearchOpen,
    renameList,
    editList,
    removeList,
    renameFolder,
    removeFolder,
    isAddListOpen,
    isAddFolderOpen,
    isAddLabelOpen,
    renameLabel,
    removeLabel,
    isBottomAddMenuOpen,
    isListsHeaderAddMenuOpen,
  ]);

  useEffect(() => {
    if (!isBottomAddMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (bottomAddMenuRef.current?.contains(target)) return;
      if (bottomAddMenuPortalRef.current?.contains(target)) return;
      closeBottomAddMenu();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isBottomAddMenuOpen]);

  useEffect(() => {
    if (!isListsHeaderAddMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (listsHeaderAddMenuRef.current?.contains(target)) return;
      if (listsHeaderAddMenuPortalRef.current?.contains(target)) return;
      closeListsHeaderAddMenu();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isListsHeaderAddMenuOpen]);

  useEffect(() => {
    if (!isProfileMenuOpen) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setIsProfileMenuOpen(false);
    }

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isProfileMenuOpen]);

  const inboxListId = getInboxListId(lists);
  const sidebarTopLevelEntries = buildSidebarTopLevelEntries(
    orderedFolders,
    orderedLists,
    inboxListId,
  );

  function isListSelected(listId: string) {
    return (
      !isTodaySelected &&
      !isInboxSelected &&
      !isAllSelected &&
      !isImportantSelected &&
      !isCalendarSelected &&
      !selectedLabelId &&
      listId === selectedListId
    );
  }

  function getListRowClassName(listId: string) {
    const isTaskDropTarget = taskDropHighlightListId === listId;
    const isSelected =
      isListSelected(listId) && listId !== suppressListSelectionHighlightId;

    if (isTaskDropTarget) {
      return "sidebar-list-item-drop-target bg-blue-100 ring-2 ring-inset ring-blue-400 dark:bg-blue-950/70 dark:ring-blue-500";
    }

    if (isSelected) {
      return "sidebar-list-item-selected dark:bg-zinc-800/60";
    }

    return "sidebar-list-item";
  }

  function getNavItemClassName(
    isSelected: boolean,
    isTaskDropTarget = false,
  ) {
    if (isTaskDropTarget) {
      return `${itemClassName} sidebar-list-nav-item sidebar-list-item-drop-target bg-blue-100 ring-2 ring-inset ring-blue-400 dark:bg-blue-950/70 dark:ring-blue-500 group ${SIDEBAR_NAV_ITEM_SIZE_CLASS} ptxt-900 dark:ptxt-50`;
    }

    if (isSelected) {
      return `${itemClassName} sidebar-list-nav-item sidebar-list-nav-item-selected group ${SIDEBAR_NAV_ITEM_SIZE_CLASS} font-normal ptxt-950 dark:bg-zinc-800 dark:ptxt-50`;
    }

    return `${itemClassName} sidebar-list-nav-item group ${SIDEBAR_NAV_ITEM_SIZE_CLASS} ptxt-900 dark:ptxt-50`;
  }

  function clearListMenuOpenTimer() {
    if (listMenuOpenTimerRef.current !== null) {
      window.clearTimeout(listMenuOpenTimerRef.current);
      listMenuOpenTimerRef.current = null;
    }
  }

  function clearListMenuCloseTimer() {
    if (listMenuCloseTimerRef.current !== null) {
      window.clearTimeout(listMenuCloseTimerRef.current);
      listMenuCloseTimerRef.current = null;
    }
  }

  function clearLabelMenuOpenTimer() {
    if (labelMenuOpenTimerRef.current !== null) {
      window.clearTimeout(labelMenuOpenTimerRef.current);
      labelMenuOpenTimerRef.current = null;
    }
  }

  function clearLabelMenuCloseTimer() {
    if (labelMenuCloseTimerRef.current !== null) {
      window.clearTimeout(labelMenuCloseTimerRef.current);
      labelMenuCloseTimerRef.current = null;
    }
  }

  function clearBottomAddMenuOpenTimer() {
    if (bottomAddMenuOpenTimerRef.current !== null) {
      window.clearTimeout(bottomAddMenuOpenTimerRef.current);
      bottomAddMenuOpenTimerRef.current = null;
    }
  }

  function clearBottomAddMenuCloseTimer() {
    if (bottomAddMenuCloseTimerRef.current !== null) {
      window.clearTimeout(bottomAddMenuCloseTimerRef.current);
      bottomAddMenuCloseTimerRef.current = null;
    }
  }

  function closeBottomAddMenu() {
    clearBottomAddMenuOpenTimer();
    clearBottomAddMenuCloseTimer();
    setIsBottomAddMenuOpen(false);
  }

  function finalizeBottomAddMenuClose() {
    bottomAddMenuShell.onExited();
    setBottomAddMenuPosition(null);
  }

  function openBottomAddMenu(button: HTMLButtonElement) {
    clearBottomAddMenuOpenTimer();
    clearBottomAddMenuCloseTimer();

    const rect = button.getBoundingClientRect();
    const position = getSidebarAddContextMenuPositionFromAnchor(rect);
    setBottomAddMenuPosition(position);

    if (isBottomAddMenuOpen) return;

    closeListsHeaderAddMenu();
    closeListMenu();
    closeFolderMenu();
    setOpenMenuLabelId(null);
    setLabelMenuPosition(null);
    setIsBottomAddMenuOpen(true);
  }

  function hoverOpenBottomAddMenu(button: HTMLButtonElement) {
    clearBottomAddMenuOpenTimer();
    clearBottomAddMenuCloseTimer();
    if (isBottomAddMenuOpen) return;

    bottomAddMenuOpenTimerRef.current = window.setTimeout(() => {
      bottomAddMenuOpenTimerRef.current = null;
      openBottomAddMenu(button);
    }, SIDEBAR_LIST_MENU_HOVER_OPEN_MS);
  }

  function scheduleCloseBottomAddMenuOnHover() {
    clearBottomAddMenuOpenTimer();
    if (!isBottomAddMenuOpen) return;
    clearBottomAddMenuCloseTimer();
    bottomAddMenuCloseTimerRef.current = window.setTimeout(() => {
      bottomAddMenuCloseTimerRef.current = null;
      closeBottomAddMenu();
    }, SIDEBAR_LIST_MENU_HOVER_CLOSE_MS);
  }

  function clearListsHeaderAddMenuOpenTimer() {
    if (listsHeaderAddMenuOpenTimerRef.current !== null) {
      window.clearTimeout(listsHeaderAddMenuOpenTimerRef.current);
      listsHeaderAddMenuOpenTimerRef.current = null;
    }
  }

  function clearListsHeaderAddMenuCloseTimer() {
    if (listsHeaderAddMenuCloseTimerRef.current !== null) {
      window.clearTimeout(listsHeaderAddMenuCloseTimerRef.current);
      listsHeaderAddMenuCloseTimerRef.current = null;
    }
  }

  function closeListsHeaderAddMenu() {
    clearListsHeaderAddMenuOpenTimer();
    clearListsHeaderAddMenuCloseTimer();
    setIsListsHeaderAddMenuOpen(false);
  }

  function finalizeListsHeaderAddMenuClose() {
    listsHeaderAddMenuShell.onExited();
    setListsHeaderAddMenuPosition(null);
  }

  function openListsHeaderAddMenu(button: HTMLButtonElement) {
    clearListsHeaderAddMenuOpenTimer();
    clearListsHeaderAddMenuCloseTimer();

    const rect = button.getBoundingClientRect();
    const position = getSidebarAddContextMenuPositionFromAnchor(rect);
    setListsHeaderAddMenuPosition(position);

    if (isListsHeaderAddMenuOpen) return;

    closeBottomAddMenu();
    closeListMenu();
    closeFolderMenu();
    setOpenMenuLabelId(null);
    setLabelMenuPosition(null);
    setIsListsHeaderAddMenuOpen(true);
  }

  function hoverOpenListsHeaderAddMenu(button: HTMLButtonElement) {
    clearListsHeaderAddMenuOpenTimer();
    clearListsHeaderAddMenuCloseTimer();
    if (isListsHeaderAddMenuOpen) return;

    listsHeaderAddMenuOpenTimerRef.current = window.setTimeout(() => {
      listsHeaderAddMenuOpenTimerRef.current = null;
      openListsHeaderAddMenu(button);
    }, SIDEBAR_LIST_MENU_HOVER_OPEN_MS);
  }

  function scheduleCloseListsHeaderAddMenuOnHover() {
    clearListsHeaderAddMenuOpenTimer();
    if (!isListsHeaderAddMenuOpen) return;
    clearListsHeaderAddMenuCloseTimer();
    listsHeaderAddMenuCloseTimerRef.current = window.setTimeout(() => {
      listsHeaderAddMenuCloseTimerRef.current = null;
      closeListsHeaderAddMenu();
    }, SIDEBAR_LIST_MENU_HOVER_CLOSE_MS);
  }

  function openAddListModalFromListsHeader() {
    pendingAddListTopLevelIndexRef.current = getTopLevelIndexForNewListAtTop();
    pendingAddFolderTopLevelIndexRef.current = undefined;
    setIsAddListOpen(true);
  }

  function openAddFolderModalFromListsHeader() {
    pendingAddFolderTopLevelIndexRef.current =
      getTopLevelIndexForNewFolderAfterFirstList(
        orderedFolders,
        orderedLists,
        inboxListId,
      );
    pendingAddListTopLevelIndexRef.current = undefined;
    setIsAddFolderOpen(true);
  }

  function openAddListModalFromBottomAddMenu() {
    pendingAddListTopLevelIndexRef.current = undefined;
    pendingAddFolderTopLevelIndexRef.current = undefined;
    setIsAddListOpen(true);
  }

  function openAddFolderModalFromBottomAddMenu() {
    pendingAddListTopLevelIndexRef.current = undefined;
    pendingAddFolderTopLevelIndexRef.current = undefined;
    setIsAddFolderOpen(true);
  }

  function closeListMenu() {
    clearListMenuOpenTimer();
    clearListMenuCloseTimer();
    hoverOpenedListMenuIdRef.current = null;
    setOpenMenuListId(null);
  }

  function finalizeListMenuClose() {
    listMenuShell.onExited();
    setListMenuPosition(null);
    lastListMenuIdRef.current = null;
  }

  function pinHoverOpenedListMenu() {
    clearListMenuCloseTimer();
    hoverOpenedListMenuIdRef.current = null;
  }

  function openListMenuFromHover(
    listId: string,
    button: HTMLButtonElement,
  ) {
    clearListMenuCloseTimer();
    if (openMenuListId === listId) return;

    closeFolderMenu();
    setOpenMenuLabelId(null);
    setLabelMenuPosition(null);

    const row = button.closest<HTMLElement>("[data-sidebar-list-row]");
    const rect = (row ?? button).getBoundingClientRect();
    hoverOpenedListMenuIdRef.current = listId;
    openListMenu(listId, getListContextMenuPositionFromRowAnchor(rect));
  }

  function hoverOpenListMenu(listId: string, button: HTMLButtonElement) {
    clearListMenuOpenTimer();
    clearListMenuCloseTimer();
    if (openMenuListId === listId) return;

    listMenuOpenTimerRef.current = window.setTimeout(() => {
      listMenuOpenTimerRef.current = null;
      openListMenuFromHover(listId, button);
    }, SIDEBAR_LIST_MENU_HOVER_OPEN_MS);
  }

  function scheduleCloseListMenuOnHover() {
    clearListMenuOpenTimer();
    clearListMenuCloseTimer();
    if (hoverOpenedListMenuIdRef.current === null) return;

    listMenuCloseTimerRef.current = window.setTimeout(() => {
      listMenuCloseTimerRef.current = null;
      if (hoverOpenedListMenuIdRef.current === null) return;
      hoverOpenedListMenuIdRef.current = null;
      closeListMenu();
    }, SIDEBAR_LIST_MENU_HOVER_CLOSE_MS);
  }

  function closeFolderMenu() {
    setOpenMenuFolderId(null);
  }

  function finalizeFolderMenuClose() {
    folderMenuShell.onExited();
    setFolderMenuPosition(null);
    lastFolderMenuIdRef.current = null;
  }

  function toggleFolderExpanded(folderId: string) {
    setExpandedFolderIds((current) => {
      const next = new Set(current);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  }

  function handleFolderClick(folderId: string) {
    if (suppressFolderClickRef.current) {
      suppressFolderClickRef.current = false;
      return;
    }

    toggleFolderExpanded(folderId);
  }

  function openFolderMenu(
    folderId: string,
    position: { top: number; left: number },
  ) {
    setOpenMenuFolderId(folderId);
    setFolderMenuPosition(position);
  }

  function toggleFolderMenuFromButton(
    folderId: string,
    button: HTMLButtonElement,
  ) {
    if (openMenuFolderId === folderId) {
      closeFolderMenu();
      return;
    }

    const row = button.closest<HTMLElement>("[data-folder-id]");
    const rect = (row ?? button).getBoundingClientRect();
    openFolderMenu(
      folderId,
      getFolderContextMenuPositionFromRowAnchor(rect),
    );
  }

  function openRenameFolderModal(folder: ListFolder) {
    closeFolderMenu();
    setRenameFolder(folder);
  }

  function openRemoveFolderModal(folder: ListFolder) {
    closeFolderMenu();
    setRemoveFolder(folder);
  }

  function openListMenu(
    listId: string,
    position: { top: number; left: number },
  ) {
    setOpenMenuListId(listId);
    setListMenuPosition(
      clampListContextMenuPosition(position.top, position.left),
    );
  }

  function toggleListMenuFromButton(
    listId: string,
    button: HTMLButtonElement,
  ) {
    clearListMenuOpenTimer();
    if (openMenuListId === listId) {
      if (hoverOpenedListMenuIdRef.current === listId) {
        pinHoverOpenedListMenu();
        return;
      }
      closeListMenu();
      return;
    }

    pinHoverOpenedListMenu();
    const row = button.closest<HTMLElement>("[data-sidebar-list-row]");
    const rect = (row ?? button).getBoundingClientRect();
    openListMenu(listId, getListContextMenuPositionFromRowAnchor(rect));
  }

  function openEditListModal(list: TodoList) {
    closeListMenu();
    setEditList(list);
  }

  function openRenameModal(list: TodoList) {
    closeListMenu();
    setRenameList(list);
  }

  function openRemoveModal(list: TodoList) {
    closeListMenu();
    setRemoveList(list);
  }

  function startListNameEdit(list: TodoList) {
    closeListMenu();
    setEditingListId(list.id);
    setListNameDraft(list.name);
  }

  function cancelListNameEdit(list: TodoList) {
    setListNameDraft(list.name);
    setEditingListId(null);
  }

  function commitListNameEdit(list: TodoList) {
    const trimmed = listNameDraft.trim();

    if (!trimmed) {
      cancelListNameEdit(list);
      return;
    }

    if (trimmed !== list.name) {
      onRenameList(list.id, trimmed);
      setOrderedLists((current) =>
        current.map((item) =>
          item.id === list.id ? { ...item, name: trimmed } : item,
        ),
      );
    }

    setEditingListId(null);
  }

  function handleListNameKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>,
    list: TodoList,
  ) {
    if (event.key === "Enter") {
      event.preventDefault();
      commitListNameEdit(list);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      cancelListNameEdit(list);
    }
  }

  function resetSidebarTopLevelRowShifts(
    container: HTMLElement,
    sourceRow: HTMLElement,
  ) {
    getSidebarTopLevelRowElements(container).forEach((row) => {
      row.classList.remove("task-row-shifting");
      if (row !== sourceRow) {
        row.style.transform = "";
      }
    });
  }

  function handleSidebarTopLevelDragMove(event: PointerEvent) {
    const dragState = dragStateRef.current;
    const container = listContainerRef.current;
    if (!dragState || !container) return;

    const deltaY = event.clientY - dragState.startClientY;
    dragState.sourceRow.style.translate = `0px ${deltaY}px`;

    const sourceRowKind = dragState.sourceRow.dataset.sidebarReorderRow;
    const draggedListId =
      dragState.dragMode === "nested-list"
        ? dragState.sourceRow.dataset.sidebarNestedListId
        : sourceRowKind === "list"
          ? dragState.sourceRow.dataset.sidebarReorderId
          : null;
    const draggedList = draggedListId
      ? orderedLists.find((list) => list.id === draggedListId)
      : null;
    const isListFolderDropDrag =
      Boolean(draggedList) &&
      (dragState.dragMode === "nested-list" || sourceRowKind === "list");

    if (isListFolderDropDrag && draggedList && draggedListId) {
      const folderDropTargetId = getFolderDropTargetFromPoint(
        event.clientX,
        event.clientY,
        container,
      );
      const canDropOnFolder =
        folderDropTargetId !== null &&
        draggedList.folderId !== folderDropTargetId;

      if (canDropOnFolder) {
        if (dragState.folderDropTargetId !== folderDropTargetId) {
          dragState.folderDropTargetId = folderDropTargetId;
          setListDragOverFolderId(folderDropTargetId);
          setDropIndicatorTop(null);
          resetSidebarTopLevelRowShifts(container, dragState.sourceRow);
          dragState.appliedTargetIndex = null;
        }
        return;
      }
    }

    if (dragState.folderDropTargetId) {
      dragState.folderDropTargetId = null;
      setListDragOverFolderId(null);
      if (dragState.dragMode === "top-level") {
        getSidebarTopLevelRowElements(container).forEach((row) => {
          if (row !== dragState.sourceRow) {
            row.classList.add("task-row-shifting");
          }
        });
      }
    }

    const rows = getSidebarTopLevelRowElements(container);
    const draggingIndex =
      dragState.dragMode === "nested-list" ? null : dragState.sourceIndex;
    const dropIndex = getListDropIndex(event.clientY, rows, draggingIndex);
    dragState.dropIndex = dropIndex;

    if (dragState.dragMode === "top-level") {
      const targetIndex = getReorderTargetIndex(
        dragState.sourceIndex,
        dropIndex,
      );
      if (targetIndex !== dragState.appliedTargetIndex) {
        applyLabelRowShifts(
          rows,
          dragState.sourceRow,
          dragState.sourceIndex,
          targetIndex,
          dragState.rowHeight,
        );
        dragState.appliedTargetIndex = targetIndex;
      }
    }

    const containerRect = container.getBoundingClientRect();
    let indicatorTop: number;

    if (dropIndex >= rows.length) {
      const lastRow = rows[rows.length - 1];
      if (!lastRow) return;
      const rect = lastRow.getBoundingClientRect();
      indicatorTop = rect.bottom - containerRect.top;
    } else {
      const targetRow = rows[dropIndex];
      const rect = targetRow.getBoundingClientRect();
      indicatorTop = rect.top - containerRect.top;
    }

    setDropIndicatorTop(indicatorTop);
  }

  function handleSidebarTopLevelDragEnd() {
    const dragState = dragStateRef.current;
    const wasDragging = dragState !== null;

    document.removeEventListener("pointermove", handleSidebarTopLevelDragMove);
    document.removeEventListener("pointerup", handleSidebarTopLevelDragEnd);
    document.removeEventListener("pointercancel", handleSidebarTopLevelDragEnd);
    document.body.style.cursor = "";

    if (dragState) {
      if (dragState.captureTarget.hasPointerCapture(dragState.pointerId)) {
        dragState.captureTarget.releasePointerCapture(dragState.pointerId);
      }
      dragState.sourceRow.classList.remove("task-row-dragging");
      dragState.sourceRow.style.transform = "";
      dragState.sourceRow.style.translate = "";
      dragState.sourceRow.style.scale = "";
      dragState.sourceRow.style.cursor = "";

      const container = listContainerRef.current;
      if (container) {
        getSidebarTopLevelRowElements(container).forEach((row) => {
          row.classList.remove("task-row-shifting");
          if (row !== dragState.sourceRow) {
            row.style.transform = "";
          }
        });
      }
    }

    setDropIndicatorTop(null);
    setListDragOverFolderId(null);

    if (dragState) {
      const sourceRowKind = dragState.sourceRow.dataset.sidebarReorderRow;
      const draggedListId =
        dragState.dragMode === "nested-list"
          ? dragState.sourceRow.dataset.sidebarNestedListId
          : sourceRowKind === "list"
            ? dragState.sourceRow.dataset.sidebarReorderId
            : null;
      const draggedList = draggedListId
        ? orderedLists.find((list) => list.id === draggedListId)
        : null;

      if (draggedList && dragState.folderDropTargetId) {
        onMoveListToFolder(draggedList.id, dragState.folderDropTargetId);
        setExpandedFolderIds((current) =>
          new Set([...current, dragState.folderDropTargetId!]),
        );
      } else if (
        dragState.dragMode === "nested-list" &&
        draggedListId &&
        onReorderLists
      ) {
        const listsWithUngrouped = orderedLists.map((list) =>
          list.id === draggedListId ? { ...list, folderId: null } : list,
        );
        const nextState = computeNestedListMoveToTopLevel(
          orderedFolders,
          listsWithUngrouped,
          inboxListId,
          draggedListId,
          dragState.dropIndex,
        );

        setOrderedLists(nextState.lists);
        setOrderedFolders(nextState.folders);
        onMoveListToFolder(draggedListId, null);
        onReorderLists({
          lists: nextState.lists,
          folders: nextState.folders,
        });
      }
    }

    if (
      dragState &&
      onReorderLists &&
      !dragState.folderDropTargetId &&
      dragState.dragMode === "top-level"
    ) {
      const nextState = computeSidebarTopLevelAfterReorder(
        orderedFolders,
        orderedLists,
        inboxListId,
        dragState.sourceIndex,
        dragState.dropIndex,
      );

      if (nextState.changed) {
        setOrderedLists(nextState.lists);
        setOrderedFolders(nextState.folders);
        onReorderLists({
          lists: nextState.lists,
          folders: nextState.folders,
        });
      }
    }

    if (wasDragging && dragState) {
      if (dragState.sourceRow.dataset.sidebarReorderRow === "folder") {
        suppressFolderClickRef.current = true;
      } else {
        suppressListClickRef.current = true;
      }
    }

    dragStateRef.current = null;
  }

  function beginSidebarTopLevelDrag(
    sourceRow: HTMLElement,
    pointerId: number,
    sourceIndex: number,
    startClientY: number,
    dragMode: "top-level" | "nested-list" = "top-level",
  ) {
    const rowHeight = sourceRow.getBoundingClientRect().height;

    dragStateRef.current = {
      sourceRow,
      captureTarget: sourceRow,
      dragMode,
      sourceIndex,
      dropIndex: dragMode === "nested-list" ? 0 : sourceIndex,
      pointerId,
      startClientY,
      rowHeight,
      appliedTargetIndex: null,
      folderDropTargetId: null,
    };

    const container = listContainerRef.current;
    if (container && dragMode === "top-level") {
      getSidebarTopLevelRowElements(container).forEach((row) => {
        if (row !== sourceRow) row.classList.add("task-row-shifting");
      });
    }

    sourceRow.classList.add("task-row-dragging");
    sourceRow.style.scale = "1.02";
    sourceRow.setPointerCapture(pointerId);
    sourceRow.style.cursor = "grabbing";
    document.body.style.cursor = "grabbing";
    document.addEventListener("pointermove", handleSidebarTopLevelDragMove);
    document.addEventListener("pointerup", handleSidebarTopLevelDragEnd);
    document.addEventListener("pointercancel", handleSidebarTopLevelDragEnd);
  }

  function handleNestedListPointerDown(
    event: React.PointerEvent<HTMLElement>,
    listId: string,
  ) {
    if (editingListId === listId) return;
    if (!onMoveListToFolder || event.button !== 0) return;
    if (!shouldStartListDrag(event.target)) return;

    const dragRow = event.currentTarget;

    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    let dragStarted = false;

    dragRow.style.cursor = "move";
    document.body.style.cursor = "move";
    event.preventDefault();

    function clearPendingListeners() {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
    }

    function onPointerMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;
      if (dragStarted) return;

      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.hypot(dx, dy) < LIST_DRAG_THRESHOLD_PX) return;

      dragStarted = true;
      clearPendingListeners();
      beginSidebarTopLevelDrag(dragRow, pointerId, -1, startY, "nested-list");
    }

    function onPointerUp(upEvent: PointerEvent) {
      if (upEvent.pointerId !== pointerId) return;
      clearPendingListeners();
      if (!dragStarted) {
        dragRow.style.cursor = "";
        document.body.style.cursor = "";
      }
    }

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
  }

  function handleSidebarTopLevelPointerDown(
    event: React.PointerEvent<HTMLElement>,
    rowKind: "list" | "folder",
    rowId: string,
  ) {
    if (rowKind === "list" && editingListId === rowId) return;
    if (!onReorderLists || event.button !== 0) return;
    if (!shouldStartListDrag(event.target)) return;

    const container = listContainerRef.current;
    if (!container) return;

    const rows = getSidebarTopLevelRowElements(container);
    const sourceRow = rows.find(
      (row) =>
        row.dataset.sidebarReorderRow === rowKind &&
        row.dataset.sidebarReorderId === rowId,
    );
    if (!sourceRow) return;

    const dragRow = sourceRow;
    const sourceIndex = rows.indexOf(dragRow);
    if (sourceIndex < 0) return;

    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    let dragStarted = false;

    dragRow.style.cursor = "move";
    document.body.style.cursor = "move";
    event.preventDefault();

    function clearPendingListeners() {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
    }

    function onPointerMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;
      if (dragStarted) return;

      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.hypot(dx, dy) < LIST_DRAG_THRESHOLD_PX) return;

      dragStarted = true;
      clearPendingListeners();
      beginSidebarTopLevelDrag(dragRow, pointerId, sourceIndex, startY);
    }

    function onPointerUp(upEvent: PointerEvent) {
      if (upEvent.pointerId !== pointerId) return;
      clearPendingListeners();
      if (!dragStarted) {
        dragRow.style.cursor = "";
        document.body.style.cursor = "";
      }
    }

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
  }

  function handleLabelDragMove(event: PointerEvent) {
    const dragState = labelDragStateRef.current;
    const container = labelContainerRef.current;
    if (!dragState || !container) return;

    const deltaY = event.clientY - dragState.startClientY;
    dragState.sourceRow.style.translate = `0px ${deltaY}px`;

    const rows = getLabelRowElements(container);
    const dropIndex = getLabelDropIndex(
      event.clientY,
      rows,
      dragState.sourceIndex,
    );
    dragState.dropIndex = dropIndex;

    const targetIndex = getReorderTargetIndex(dragState.sourceIndex, dropIndex);
    if (targetIndex !== dragState.appliedTargetIndex) {
      applyLabelRowShifts(
        rows,
        dragState.sourceRow,
        dragState.sourceIndex,
        targetIndex,
        dragState.rowHeight,
      );
      dragState.appliedTargetIndex = targetIndex;
    }

    const containerRect = container.getBoundingClientRect();
    let indicatorTop: number;

    if (dropIndex >= rows.length) {
      const lastRow = rows[rows.length - 1];
      if (!lastRow) return;
      const rect = lastRow.getBoundingClientRect();
      indicatorTop = rect.bottom - containerRect.top;
    } else {
      const targetRow = rows[dropIndex];
      const rect = targetRow.getBoundingClientRect();
      indicatorTop = rect.top - containerRect.top;
    }

    setLabelDropIndicatorTop(indicatorTop);
  }

  function handleLabelDragEnd() {
    const dragState = labelDragStateRef.current;
    const wasDragging = dragState !== null;

    document.removeEventListener("pointermove", handleLabelDragMove);
    document.removeEventListener("pointerup", handleLabelDragEnd);
    document.removeEventListener("pointercancel", handleLabelDragEnd);
    document.body.style.cursor = "";

    if (dragState) {
      if (dragState.captureTarget.hasPointerCapture(dragState.pointerId)) {
        dragState.captureTarget.releasePointerCapture(dragState.pointerId);
      }
      dragState.sourceRow.classList.remove("task-row-dragging");
      dragState.sourceRow.style.transform = "";
      dragState.sourceRow.style.translate = "";
      dragState.sourceRow.style.scale = "";
      dragState.sourceRow.style.cursor = "";

      const container = labelContainerRef.current;
      if (container) {
        getLabelRowElements(container).forEach((row) => {
          row.classList.remove("task-row-shifting");
          if (row !== dragState.sourceRow) {
            row.style.transform = "";
          }
        });
      }
    }

    setLabelDropIndicatorTop(null);

    if (dragState && onReorderLabels) {
      const nextIds = reorderLabelIds(
        dragState.labelIds,
        dragState.sourceIndex,
        dragState.dropIndex,
      );

      if (nextIds.join(",") !== dragState.labelIds.join(",")) {
        const labelMap = new Map(orderedLabels.map((label) => [label.id, label]));
        setOrderedLabels(
          nextIds
            .map((id) => labelMap.get(id))
            .filter((label): label is TaskLabel => label !== undefined),
        );
        onReorderLabels(nextIds);
      }
    }

    if (wasDragging) {
      suppressLabelClickRef.current = true;
    }

    labelDragStateRef.current = null;
  }

  function beginLabelDrag(
    sourceRow: HTMLElement,
    pointerId: number,
    sourceIndex: number,
    labelIds: string[],
    startClientY: number,
  ) {
    const rowHeight = sourceRow.getBoundingClientRect().height;

    labelDragStateRef.current = {
      sourceRow,
      captureTarget: sourceRow,
      sourceIndex,
      dropIndex: sourceIndex,
      labelIds,
      pointerId,
      startClientY,
      rowHeight,
      appliedTargetIndex: null,
    };

    const container = labelContainerRef.current;
    if (container) {
      getLabelRowElements(container).forEach((row) => {
        if (row !== sourceRow) row.classList.add("task-row-shifting");
      });
    }

    sourceRow.classList.add("task-row-dragging");
    sourceRow.style.scale = "1.02";
    sourceRow.setPointerCapture(pointerId);
    sourceRow.style.cursor = "grabbing";
    document.body.style.cursor = "grabbing";
    document.addEventListener("pointermove", handleLabelDragMove);
    document.addEventListener("pointerup", handleLabelDragEnd);
    document.addEventListener("pointercancel", handleLabelDragEnd);
  }

  function handleLabelPointerDown(
    event: React.PointerEvent<HTMLDivElement>,
    labelId: string,
  ) {
    if (!onReorderLabels || event.button !== 0) return;
    if (!shouldStartListDrag(event.target)) return;

    const container = labelContainerRef.current;
    if (!container) return;

    const rows = getLabelRowElements(container);
    const sourceRow = rows.find((row) => row.dataset.labelId === labelId);
    if (!sourceRow) return;

    const dragRow = sourceRow;
    const sourceIndex = rows.indexOf(dragRow);
    if (sourceIndex < 0) return;

    const labelIds = orderedLabels.map((label) => label.id);
    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    let dragStarted = false;

    dragRow.style.cursor = "move";
    document.body.style.cursor = "move";

    function clearPendingListeners() {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
    }

    function onPointerMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;
      if (dragStarted) return;

      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.hypot(dx, dy) < LABEL_DRAG_THRESHOLD_PX) return;

      dragStarted = true;
      clearPendingListeners();
      beginLabelDrag(dragRow, pointerId, sourceIndex, labelIds, startY);
    }

    function onPointerUp(upEvent: PointerEvent) {
      if (upEvent.pointerId !== pointerId) return;
      clearPendingListeners();
      if (!dragStarted) {
        dragRow.style.cursor = "";
        document.body.style.cursor = "";
      }
    }

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
  }

  function handleLabelClick(labelId: string) {
    closeLabelMenu();
    if (suppressLabelClickRef.current) {
      suppressLabelClickRef.current = false;
      return;
    }
    onSelectLabel(labelId);
    closeDrawer();
  }

  function closeLabelMenu() {
    clearLabelMenuOpenTimer();
    clearLabelMenuCloseTimer();
    hoverOpenedLabelMenuIdRef.current = null;
    setOpenMenuLabelId(null);
  }

  function pinHoverOpenedLabelMenu() {
    clearLabelMenuCloseTimer();
    hoverOpenedLabelMenuIdRef.current = null;
  }

  function finalizeLabelMenuClose() {
    labelMenuShell.onExited();
    setLabelMenuPosition(null);
    lastLabelMenuIdRef.current = null;
  }

  function openLabelMenu(
    labelId: string,
    position: { top: number; left: number },
  ) {
    setOpenMenuLabelId(labelId);
    setLabelMenuPosition(clampLabelContextMenuPosition(position.top, position.left));
  }

  function openLabelMenuFromHover(
    labelId: string,
    button: HTMLButtonElement,
  ) {
    clearLabelMenuCloseTimer();
    if (openMenuLabelId === labelId) return;

    closeListMenu();
    closeFolderMenu();

    const row = button.closest<HTMLElement>("[data-label-id]");
    const rect = (row ?? button).getBoundingClientRect();
    hoverOpenedLabelMenuIdRef.current = labelId;
    openLabelMenu(labelId, getLabelContextMenuPositionFromRowAnchor(rect));
  }

  function hoverOpenLabelMenu(labelId: string, button: HTMLButtonElement) {
    clearLabelMenuOpenTimer();
    clearLabelMenuCloseTimer();
    if (openMenuLabelId === labelId) return;

    labelMenuOpenTimerRef.current = window.setTimeout(() => {
      labelMenuOpenTimerRef.current = null;
      openLabelMenuFromHover(labelId, button);
    }, SIDEBAR_LIST_MENU_HOVER_OPEN_MS);
  }

  function scheduleCloseLabelMenuOnHover() {
    clearLabelMenuOpenTimer();
    clearLabelMenuCloseTimer();
    if (hoverOpenedLabelMenuIdRef.current === null) return;

    labelMenuCloseTimerRef.current = window.setTimeout(() => {
      labelMenuCloseTimerRef.current = null;
      if (hoverOpenedLabelMenuIdRef.current === null) return;
      hoverOpenedLabelMenuIdRef.current = null;
      closeLabelMenu();
    }, SIDEBAR_LIST_MENU_HOVER_CLOSE_MS);
  }

  function toggleLabelMenuFromButton(
    labelId: string,
    button: HTMLButtonElement,
  ) {
    clearLabelMenuOpenTimer();
    if (openMenuLabelId === labelId) {
      if (hoverOpenedLabelMenuIdRef.current === labelId) {
        pinHoverOpenedLabelMenu();
        return;
      }
      closeLabelMenu();
      return;
    }

    pinHoverOpenedLabelMenu();
    const row = button.closest<HTMLElement>("[data-label-id]");
    const rect = (row ?? button).getBoundingClientRect();
    openLabelMenu(labelId, getLabelContextMenuPositionFromRowAnchor(rect));
  }

  if (openMenuListId) {
    lastListMenuIdRef.current = openMenuListId;
  }
  if (listMenuPosition) {
    lastListMenuPositionRef.current = listMenuPosition;
  }
  if (openMenuFolderId) {
    lastFolderMenuIdRef.current = openMenuFolderId;
  }
  if (folderMenuPosition) {
    lastFolderMenuPositionRef.current = folderMenuPosition;
  }
  if (openMenuLabelId) {
    lastLabelMenuIdRef.current = openMenuLabelId;
  }
  if (labelMenuPosition) {
    lastLabelMenuPositionRef.current = labelMenuPosition;
  }
  if (bottomAddMenuPosition) {
    lastBottomAddMenuPositionRef.current = bottomAddMenuPosition;
  }
  if (listsHeaderAddMenuPosition) {
    lastListsHeaderAddMenuPositionRef.current = listsHeaderAddMenuPosition;
  }

  const listMenuListId = openMenuListId ?? lastListMenuIdRef.current;
  const folderMenuFolderId = openMenuFolderId ?? lastFolderMenuIdRef.current;
  const labelMenuLabelId = openMenuLabelId ?? lastLabelMenuIdRef.current;

  const openListMenuItem =
    listMenuListId !== null
      ? (orderedLists.find((item) => item.id === listMenuListId) ?? null)
      : null;

  const openFolderMenuItem =
    folderMenuFolderId !== null
      ? (orderedFolders.find((item) => item.id === folderMenuFolderId) ?? null)
      : null;

  const openLabelMenuItem =
    labelMenuLabelId !== null
      ? (orderedLabels.find((item) => item.id === labelMenuLabelId) ?? null)
      : null;

  const listMenuPositionForPortal =
    listMenuPosition ?? lastListMenuPositionRef.current;
  const folderMenuPositionForPortal =
    folderMenuPosition ?? lastFolderMenuPositionRef.current;
  const labelMenuPositionForPortal =
    labelMenuPosition ?? lastLabelMenuPositionRef.current;
  const bottomAddMenuPositionForPortal =
    bottomAddMenuPosition ?? lastBottomAddMenuPositionRef.current;
  const listsHeaderAddMenuPositionForPortal =
    listsHeaderAddMenuPosition ?? lastListsHeaderAddMenuPositionRef.current;

  function handleListClick(listId: string) {
    if (editingListId === listId) return;
    if (suppressListClickRef.current) {
      suppressListClickRef.current = false;
      return;
    }

    onSelectList(listId);
    closeDrawer();
  }

  function renderListRow(list: TodoList, nested = false) {
    const isSelected =
      isListSelected(list.id) && list.id !== suppressListSelectionHighlightId;
    const listTitleTextClass = nested
      ? isSelected
        ? "ptxt-list-items"
        : "text-[#676a6f]"
      : "ptxt-list-items";
    const isNameHovered =
      sidebarHoverPreview?.kind === "list" &&
      sidebarHoverPreview.listId === list.id;
    const allowReorder = Boolean(onReorderLists) && !nested && !list.folderId;
    const allowNestedDrag = nested && Boolean(onMoveListToFolder);
    const isDraggable = allowReorder || allowNestedDrag;

    return (
      <div
        key={list.id}
        data-sidebar-list-row=""
        data-sidebar-list-id={list.id}
        {...(allowReorder
          ? {
              "data-list-id": list.id,
              "data-sidebar-reorder-row": "list",
              "data-sidebar-reorder-id": list.id,
            }
          : allowNestedDrag
            ? {
                "data-sidebar-nested-list-id": list.id,
              }
            : {})}
        onPointerDown={(event) => {
          if (allowReorder) {
            handleSidebarTopLevelPointerDown(event, "list", list.id);
            return;
          }
          if (allowNestedDrag) {
            handleNestedListPointerDown(event, list.id);
          }
        }}
        onClick={() => handleListClick(list.id)}
        onContextMenu={(event) => {
          if (editingListId === list.id) return;

          event.preventDefault();
          event.stopPropagation();
          openListMenu(
            list.id,
            getListContextMenuPositionFromRowAnchor(
              event.currentTarget.getBoundingClientRect(),
            ),
          );
        }}
        onMouseEnter={(event) => {
          const row = event.currentTarget;
          const inPreviewZone = isPointerInListRowTaskPreviewZone(
            event.clientX,
            row.getBoundingClientRect(),
          );
          if (!inPreviewZone) return;

          const rect = row.getBoundingClientRect();
          onSidebarHoverStart?.({
            kind: "list",
            listId: list.id,
            anchorTop: rect.top,
            anchorLeft: rect.left,
            anchorWidth: rect.width,
            anchorHeight: rect.height,
          });
        }}
        onMouseMove={(event) => {
          const row = event.currentTarget;
          const rect = row.getBoundingClientRect();
          const inPreviewZone = isPointerInListRowTaskPreviewZone(
            event.clientX,
            rect,
          );

          if (inPreviewZone) {
            if (!isNameHovered) {
              onSidebarHoverStart?.({
                kind: "list",
                listId: list.id,
                anchorTop: rect.top,
                anchorLeft: rect.left,
                anchorWidth: rect.width,
                anchorHeight: rect.height,
              });
            }
            return;
          }

          if (isNameHovered) {
            onSidebarHoverEnd?.();
          }
        }}
        onMouseLeave={() => {
          if (isNameHovered) {
            onSidebarHoverEnd?.();
          }
        }}
        className={`group relative mb-1 flex h-[34px] cursor-pointer items-center gap-2 rounded-md px-3 transition-[background-color] duration-200 ${
          nested ? "ml-[13px]" : "ml-[3px]"
        } ${isNameHovered ? "bg-zinc-200/70 dark:bg-zinc-800/70" : ""} ${getListRowClassName(list.id)} ${
          isDraggable ? "touch-none" : ""
        }`}
      >
        <LuList
          className="size-[14.5px] shrink-0"
          style={{ color: getListColor(list) }}
          aria-hidden="true"
        />
        <div className="group min-w-0 flex-1 pr-8 text-left">
          {editingListId === list.id ? (
            <input
              ref={listNameInputRef}
              type="text"
              value={listNameDraft}
              onChange={(event) => setListNameDraft(event.target.value)}
              onClick={(event) => event.stopPropagation()}
              onPointerDown={(event) => event.stopPropagation()}
              onDoubleClick={(event) => event.stopPropagation()}
              onBlur={() => commitListNameEdit(list)}
              onKeyDown={(event) => handleListNameKeyDown(event, list)}
              aria-label={`Rename ${list.name}`}
              className={`min-w-0 w-full bg-transparent text-sm ${listTitleTextClass} outline-none cursor-text`}
            />
          ) : (
            <SidebarTruncatedText
              text={list.name}
              className={`block truncate hover:text-zinc-700 text-sm ${listTitleTextClass}`}
              onDoubleClick={(event) => {
                event.stopPropagation();
                startListNameEdit(list);
              }}
            />
          )}
        </div>
        <span
          className={`${SIDEBAR_ROW_COUNT_CLASS} ${
            openMenuListId === list.id ? "opacity-0" : ""
          }`}
          style={{ color: getListColor(list) }}
        >
          {taskCountByListId[list.id] ?? 0}
        </span>
        <div className={SIDEBAR_LIST_ROW_MENU_WRAPPER_CLASS}>
          <button
            type="button"
            aria-label={`Open menu for ${list.name}`}
            aria-expanded={openMenuListId === list.id}
            aria-haspopup="menu"
            className={getSidebarRowMenuButtonClass(openMenuListId === list.id)}
            onPointerDown={(event) => event.stopPropagation()}
            onMouseEnter={(event) => {
              hoverOpenListMenu(list.id, event.currentTarget);
            }}
            onMouseLeave={scheduleCloseListMenuOnHover}
            onClick={(event) => {
              event.stopPropagation();
              toggleListMenuFromButton(list.id, event.currentTarget);
            }}
          >
            <PiDotsThreeBold className="size-[15px] ptxt-500" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {compactDrawer && drawerOpen ? (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={onDrawerClose}
        />
      ) : null}
      <aside
        className={`panel-text-scope flex h-full min-h-0 w-[244px] shrink-0 flex-col border-r border-zinc-200 dark:border-zinc-800 dark:bg-zinc-950 ${sidebarBackground.className} ${
          compactDrawer
            ? `fixed inset-y-0 left-0 z-50 transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
                drawerOpen ? "translate-x-0" : "-translate-x-full"
              }`
            : ""
        }`}
        style={sidebarBackground.style}
      >
        <nav
          ref={listPanelScrollRef}
          data-has-vertical-scroll={hasVerticalScroll ? "true" : undefined}
          className="list-panel-scroll list-panel-scroll--sidebar-leading flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto"
        >
          {visibleNavItems.map((item) => {
            const isNavItemSelected =
              (item.action === "today" && isTodaySelected) ||
              (item.action === "upcoming" && isUpcomingSelected) ||
              (item.action === "inbox" && isInboxSelected) ||
              // (item.action === "next7days" && isNext7DaysSelected) ||
              (item.action === "important" && isImportantSelected) ||
              (item.action === "calendar" && isCalendarSelected);
            const navTextClass =
              item.action !== "search"
                ? NAV_ITEM_TEXT_CLASS[item.action]
                : null;
            const navIconClass =
              item.action !== "search"
                ? NAV_ITEM_ICON_CLASS[item.action]
                : null;
            const navIconColor = isNavItemSelected
              ? "text-[#9999AC]"
              : navIconClass ?? "##B2B3C1";

            return (
            item.action !== "search" ? (
            (() => {
              const showNavAccentBorder =
                isNavItemSelected && sidebarHoverPreview === null;
              const isInboxTaskDropTarget =
                item.action === "inbox" &&
                Boolean(inboxListId) &&
                taskDropHighlightListId === inboxListId;

              return (
            <div
              key={item.label}
              role="button"
              tabIndex={0}
              {...(item.action === "inbox" && inboxListId
                ? { "data-list-id": inboxListId }
                : {})}
              onClick={() => {
                if (item.action === "today") onSelectToday();
                else if (item.action === "upcoming") onSelectUpcoming();
                else if (item.action === "inbox") onSelectInbox();
                else if (item.action === "important") onSelectImportant();
                else onSelectCalendar();
                closeDrawer();
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                if (item.action === "today") onSelectToday();
                else if (item.action === "upcoming") onSelectUpcoming();
                else if (item.action === "inbox") onSelectInbox();
                else if (item.action === "important") onSelectImportant();
                else onSelectCalendar();
                closeDrawer();
              }}
              className={`${getNavItemClassName(isNavItemSelected, isInboxTaskDropTarget)} relative gap-[8px] px-4 rounded-r-[9px] ${
                showNavAccentBorder
                  ? "border-l-[2px] border-l-[#dadfdf]"
                  : "border-l-[2px] border-l-transparent"
              }`}
            >
              {item.action === "today" ? (
                <TodayCalendarIcon
                  className={`size-[19.5px] -ml-[2px] shrink-0 ${navIconColor}`}
                  strokeWidth={1}
                  // strokeWidth={0.875}
                />
              ) : item.action === "upcoming" ? (
                <LuCalendarDays
                  className={`size-[17px] shrink-0 ${navIconColor}`}
                  aria-hidden="true"
                  strokeWidth={1}
                />
              ) : item.action === "inbox" ? (
                <LuInbox
                  className={`size-[18px]! shrink-0 ${navIconColor}`}
                  aria-hidden="true"
                  strokeWidth={1}
                />
              ) : item.action === "important" ? (
                <LuStar
                  className={`size-[16px] shrink-0 ${navIconColor}`}
                  strokeWidth={1}
                />
              ) : (
                <CiCalendar
                  className={`size-[18px] mb-[1px] shrink-0 ${navIconColor}`}
                  strokeWidth={0.2}
                />
              )}
              <span
                className={`inline-block min-w-0 max-w-full flex-1 truncate rounded-full pl-0 pr-8 py-[3.5px] ${navTextClass} transition-all duration-300 cursor-pointer`}
              >
                {item.label}
              </span>
              {item.action === "today" ? (
                <span className={SIDEBAR_ROW_COUNT_STATIC_CLASS}>
                  {navTaskCounts.today}
                </span>
              ) : item.action === "inbox" ? (
                <span className={SIDEBAR_ROW_COUNT_STATIC_CLASS}>
                  {navTaskCounts.inbox}
                </span>
              ) : item.action === "important" ? (
                <span className={SIDEBAR_ROW_COUNT_STATIC_CLASS}>
                  {navTaskCounts.important}
                </span>
              ) : item.action === "calendar" ? (
                <span className={SIDEBAR_CALENDAR_SHORTCUT_CLASS} aria-hidden="true">
                  <span>Alt</span>
                  <span>+</span>
                  <span>Alt</span>
                </span>
              ) : null}
            </div>
              );
            })()
            ) : (
              <div
                key={item.label}
                className="sidebar-search-border-wrap ml-[10px] mr-[3px] mt-2 mb-[4px] w-auto"
              >
                <button
                  type="button"
                  onClick={(event) =>
                    openSearchModal({
                      x: event.clientX,
                      y: event.clientY,
                    })
                  }
                  className={`sidebar-search-trigger flex w-full cursor-pointer items-center gap-2 rounded-[8px] border border-[#e3e3e9] bg-[#fcfbff] py-0 pl-[8px] pr-[3px] text-left text-sm ptxt-list-search transition-colors hover:border-[#d8d8e3] hover:bg-slate-50 dark:border-[#52525b] dark:bg-zinc-950 dark:hover:border-[#6c6c74] dark:hover:bg-zinc-800/60 ${SIDEBAR_NAV_ITEM_SIZE_CLASS}`}
                >
                  <IoIosSearch
                    className="size-[18px] shrink-0 cursor-pointer"
                    aria-hidden="true"
                  />
                  {item.label}
                  <SearchShortcutHint />
                </button>
              </div>
            )
            );
          })}
          
          <div className="flex flex-col overflow-visible">
            <div className="group/lists-header relative z-10 flex items-center overflow-visible px-4 pt-0.5 -mb-[2px]">
              <span className="min-w-0 flex-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#bdbfc2]">
                Lists
              </span>
              <div
                ref={listsHeaderAddMenuRef}
                className="relative -mr-[9px] shrink-0"
                onMouseLeave={scheduleCloseListsHeaderAddMenuOnHover}
              >
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={isListsHeaderAddMenuOpen}
                  aria-label="Add list or folder"
                  className="group/add-list relative flex size-6 cursor-pointer items-center justify-center rounded-md ptxt-400 opacity-0 transition-[opacity,colors] hover:bg-zinc-200/60 hover:ptxt-600 focus-visible:opacity-100 group-hover/lists-header:opacity-100 dark:hover:bg-zinc-800/60 dark:hover:ptxt-300"
                  onMouseEnter={(event) => {
                    hoverOpenListsHeaderAddMenu(event.currentTarget);
                  }}
                  onFocus={(event) => {
                    hoverOpenListsHeaderAddMenu(event.currentTarget);
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    openListsHeaderAddMenu(event.currentTarget);
                  }}
                >
                  <LuPlus className="size-3.5 text-[#acadb2]" aria-hidden="true" />
                </button>
              </div>
            </div>
          <div
            ref={listContainerRef}
            className="relative flex flex-col"
            onMouseLeave={() => {
              onSidebarHoverEnd?.();
            }}
          >
            {dropIndicatorTop !== null && (
              <div
                className="pointer-events-none absolute right-2 left-2 z-20 h-0.5 bg-blue-500"
                style={{ top: dropIndicatorTop }}
              />
            )}
            {sidebarTopLevelEntries.map((entry) => {
              if (entry.kind === "list") {
                return renderListRow(entry.list);
              }

              const folder = entry.folder;
              const isExpanded = expandedFolderIds.has(folder.id);
              const isListDragOver = listDragOverFolderId === folder.id;
              const showChevronOpen = isExpanded || isListDragOver;
              const folderLists = getListsForFolder(orderedLists, folder.id);
              const isFolderListSelected =
                selectedListId != null &&
                orderedLists.find((list) => list.id === selectedListId)
                  ?.folderId === folder.id;
              const isFolderHovered =
                sidebarHoverPreview?.kind === "folder" &&
                sidebarHoverPreview.folderId === folder.id;

              return (
                <div key={folder.id} className="flex flex-col">
                  <div
                    data-folder-id={folder.id}
                    data-folder-chevron-open={showChevronOpen ? "true" : "false"}
                    data-sidebar-reorder-row="folder"
                    data-sidebar-reorder-id={folder.id}
                    onPointerDown={(event) => {
                      if (!onReorderLists) return;
                      handleSidebarTopLevelPointerDown(event, "folder", folder.id);
                    }}
                    onClick={() => handleFolderClick(folder.id)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      openFolderMenu(
                        folder.id,
                        getFolderContextMenuPositionFromRowAnchor(
                          event.currentTarget.getBoundingClientRect(),
                        ),
                      );
                    }}
                    onMouseEnter={(event) => {
                      const rect = event.currentTarget.getBoundingClientRect();
                      onSidebarHoverStart?.({
                        kind: "folder",
                        folderId: folder.id,
                        anchorTop: rect.top,
                        anchorLeft: rect.left,
                        anchorWidth: rect.width,
                        anchorHeight: rect.height,
                      });
                    }}
                    onMouseLeave={() => {
                      if (isFolderHovered) {
                        onSidebarHoverEnd?.();
                      }
                    }}
                    className={`sidebar-folder-row relative ml-[11px] mb-1 flex h-[34px] cursor-pointer items-center rounded-md pr-3 pl-1.5 transition-[background-color] duration-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 ${
                      isListDragOver
                        ? "bg-zinc-200/70 ring-2 ring-inset ring-blue-400 dark:bg-zinc-800/70 dark:ring-blue-500"
                        : isFolderHovered
                          ? "bg-zinc-200/70 dark:bg-zinc-800/70"
                          : ""
                    } ${onReorderLists ? "touch-none" : ""}`}
                  >
                    <SidebarFolderIcon className={SIDEBAR_FOLDER_ICON_CLASS} />
                    <div className="ml-[2px] flex min-w-0 flex-1 items-center gap-0.5 pr-8">
                      <span
                        className={`min-w-0 truncate text-left text-sm ${
                          isFolderListSelected
                            ? "ptxt-list-items"
                            : "text-[#585858] dark:text-[#777777]"
                        }`}
                      >
                        {folder.name}
                      </span>
                      <span className="relative ml-1 mt-[1px] mb-[1px] shrink-0">
                        <BiChevronDown
                          className="sidebar-folder-chevron size-4 text-[#c7c7ce]"
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                    <div className={SIDEBAR_ROW_MENU_WRAPPER_CLASS}>
                      <button
                        type="button"
                        aria-label={`Open menu for ${folder.name}`}
                        aria-expanded={openMenuFolderId === folder.id}
                        aria-haspopup="menu"
                        className={getSidebarRowMenuButtonClass(openMenuFolderId === folder.id)}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleFolderMenuFromButton(
                            folder.id,
                            event.currentTarget,
                          );
                        }}
                      >
                        <PiDotsThreeBold className="size-[15px] ptxt-500" />
                      </button>
                    </div>
                  </div>
                  {isExpanded
                    ? folderLists.map((list) => renderListRow(list, true))
                    : null}
                </div>
              );
            })}
            <div
              ref={bottomAddMenuRef}
              className="relative mt-[2px]"
              onMouseLeave={scheduleCloseBottomAddMenuOnHover}
            >
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={isBottomAddMenuOpen}
                aria-label="Add list or folder"
                onMouseEnter={(event) => {
                  hoverOpenBottomAddMenu(event.currentTarget);
                }}
                onFocus={(event) => {
                  hoverOpenBottomAddMenu(event.currentTarget);
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  openBottomAddMenu(event.currentTarget);
                }}
                className={`flex ml-[2px] cursor-pointer bg-[#E2E6EB]/50! shadow-[0_5px_12px_-8px_rgba(15,23,42,0.07),0_2px_8px_rgba(15,23,42,0.04)] items-center -mt-[3px] border px-3 pb-2 py-[5px]! text-left text-[13px] rounded-full bg-transparent text-[#87899a] transition-[background-color,border-color,color] duration-300 dark:text-zinc-400 ${
                  isBottomAddMenuOpen
                    ? "border-solid border-[#e4e7ee] bg-[#e8ecf4]/60 text-[#706897] dark:border-zinc-500/70 dark:bg-zinc-800/35 dark:text-slate-300"
            : "border-dashed border-[#ebedf2] hover:border-solid hover:border-[#dbdee3] hover:bg-[#e8ecf4]/45 hover:text-[#706897] dark:border-zinc-600/50 dark:hover:border-zinc-500/65 dark:hover:bg-zinc-800/30 dark:hover:text-slate-300"
                }`}
              >
                <div className="text-[15px] mr-[5px] mb-[0.5px] leading-none" aria-hidden="true">
                  +
                </div>
                Add
              </button>
            </div>
          </div>
          </div>

          <div
            className="group/labels-section flex flex-col overflow-visible"
            onMouseLeave={() => onSidebarHoverEnd?.()}
          >
            <div className="relative z-[20] flex items-center overflow-visible px-4 pb-0.5 pt-1">
              <button
                type="button"
                onClick={() => setIsLabelsOpen((open) => !open)}
                aria-expanded={isLabelsOpen}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#bdbfc2]">
                  Labels
                </span>
              </button>
              <button
                type="button"
                aria-label="Add label"
                className="group/add-label relative -mr-[3px] flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md ptxt-400 opacity-0 transition-[opacity,colors] hover:bg-zinc-200/60 hover:ptxt-600 focus-visible:opacity-100 group-hover/labels-section:opacity-100 dark:hover:bg-zinc-800/60 dark:hover:ptxt-300"
                onClick={() => setIsAddLabelOpen(true)}
              >
                <LuPlus className="size-3.5 text-[#acadb2]" />
                <span
                  aria-hidden="true"
                  className="task-date-picker-remove-tooltip add-task-date-tooltip app-hover-tooltip app-hover-tooltip-above-end pointer-events-none absolute right-0 bottom-[calc(100%+8px)] z-[200] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium"
                >
                  Add Label
                </span>
              </button>
              <button
                type="button"
                aria-label={isLabelsOpen ? "Collapse labels" : "Expand labels"}
                aria-expanded={isLabelsOpen}
                className="-mr-[12px] flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md ptxt-400 transition-colors hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60"
                onClick={() => setIsLabelsOpen((open) => !open)}
              >
                <BiChevronDown
                  className={`size-4 text-[#c0c5e0] transition-transform ${
                    isLabelsOpen ? "rotate-0" : "-rotate-90"
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {isLabelsOpen ? (
              <div
                ref={labelContainerRef}
                className="relative flex flex-col overflow-visible"
              >
                {labelDropIndicatorTop !== null && (
                  <div
                    className="pointer-events-none absolute right-2 left-2 z-20 h-0.5 bg-blue-500"
                    style={{ top: labelDropIndicatorTop }}
                  />
                )}
                {orderedLabels.length === 0 ? (
                  <p className="px-4 pb-1 text-xs ptxt-400 dark:ptxt-500">
                    No labels
                  </p>
                ) : (
                  orderedLabels.map((item) => {
                    const isSelected = selectedLabelId === item.id;
                    const showLabelAccentBorder =
                      isSelected && sidebarHoverPreview === null;

                    return (
                      <div
                        key={item.id}
                        data-label-id={item.id}
                        onPointerDown={(event) =>
                          handleLabelPointerDown(event, item.id)
                        }
                        onClick={() => handleLabelClick(item.id)}
                        className={`group relative ml-[3px] mb-px flex h-[31px] w-[230px] cursor-pointer items-center gap-2 rounded-[3px] pl-3 pr-1 transition-colors ${
                          isSelected
                            ? "sidebar-label-item-selected font-medium dark:bg-zinc-800/60"
                            : "sidebar-label-item"
                        } ${
                          showLabelAccentBorder
                            ? "border-l-[2px] border-l-[#dadfdf]"
                            : "border-l-[2px] border-l-transparent"
                        } ${onReorderLabels ? "touch-none" : ""}`}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          openLabelMenu(item.id, {
                            top: event.clientY,
                            left: event.clientX,
                          });
                        }}
                      >
                        <div className="group flex min-w-0 flex-1 items-center gap-1.5">
                          <div className="inline-flex shrink-0 items-center justify-center mt-[2px]">
                            <IoMdPricetag
                              className="size-[12.5px] mb-[1px] text-[#d4d4ea]"
                              aria-hidden="true"
                            />
                          </div>
                          <span className="min-w-0 flex-1 truncate pr-14 text-[14px] leading-none ptxt-label-items">  {item.label}</span> 
                        </div>
                        <div className="absolute right-[var(--sidebar-row-trailing-inset)] top-1/2 flex -translate-y-1/2 items-center gap-2">
                          <span
                            className="inline-flex size-[7px] shrink-0 items-center justify-center rounded-full mr-[6px]"
                            style={{ backgroundColor: getLabelDotColor(item) }}
                          />
                          <span
                            className={`pointer-events-none inline-flex items-center text-[12px] leading-none tabular-nums mt-[2px] transition-opacity ${
                              openMenuLabelId === item.id
                                ? "opacity-0"
                                : "group-hover:opacity-0"
                            }`}
                            style={{ color: getLabelDotColor(item) }}
                          >
                            {taskCountByLabelId[item.id] ?? 0}
                          </span>
                        </div>
                        <div
                          className={SIDEBAR_LABEL_ROW_MENU_WRAPPER_CLASS}
                          onMouseEnter={(event) => {
                            const button = event.currentTarget.querySelector(
                              "button",
                            );
                            if (button instanceof HTMLButtonElement) {
                              hoverOpenLabelMenu(item.id, button);
                            }
                          }}
                          onMouseLeave={scheduleCloseLabelMenuOnHover}
                        >
                          <button
                            type="button"
                            aria-label={`Open menu for ${item.label}`}
                            aria-expanded={openMenuLabelId === item.id}
                            aria-haspopup="menu"
                            className={getSidebarRowMenuButtonClass(
                              openMenuLabelId === item.id,
                            )}
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleLabelMenuFromButton(
                                item.id,
                                event.currentTarget,
                              );
                            }}
                          >
                            <PiDotsThreeBold className="size-[16px] text-[#a1a1af]" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : null}
          </div>

        <div className="relative mt-auto shrink-0 border-t border-zinc-150 dark:border-zinc-800">
          <div className="flex flex-col gap-0.5 px-4 pb-1 pt-[3px]">
            <div className="flex min-w-0 flex-col gap-px">
              <button
                type="button"
                className="group flex w-full items-center gap-1.5 rounded-md py-0.5 text-left text-[10.5px] transition-colors hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50"
                onClick={(event) => {
                  openCompletedModal({
                    x: event.clientX,
                    y: event.clientY,
                  });
                  closeDrawer();
                }}
              >
                <BiSolidCheckboxChecked
                  className="size-[15px] shrink-0 -ml-[2px] text-[#acacb1] transition-colors group-hover:text-[#9d9da3]"
                />
                <span className="text-[11px] text-[#acacb1] transition-colors group-hover:text-[#9d9da3]">
                  Completed
                </span>
              </button>
              <button
                type="button"
                className="group flex w-full items-center gap-1.5 rounded-md py-0.5 text-left text-[10.5px] transition-colors hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50"
                onClick={(event) => {
                  openArchiveModal({
                    x: event.clientX,
                    y: event.clientY,
                  });
                  closeDrawer();
                }}
              >
                <BsArchiveFill
                  className="size-[11px] ml-[1px] shrink-0 text-[#c0c0c5] transition-colors group-hover:text-[#b5b5bb]"
                />
                <span className="text-[11px] text-[#acacb1] transition-colors group-hover:text-[#9d9da3]">
                  Archive
                </span>
              </button>
            </div>
          </div>
        </div>

        </nav>

        <div className="shrink-0 bg-transparent! px-2 pb-[5px] pt-1">
          <div className="flex min-w-0 items-center">
            {onNavigateBack && onNavigateForward ? (
              <SidebarNavigationArrows
                canGoBack={canNavigateBack}
                canGoForward={canNavigateForward}
                onBack={onNavigateBack}
                onForward={onNavigateForward}
              />
            ) : null}
            <button
              type="button"
              aria-current={isAllSelected ? "page" : undefined}
              className={`group flex -ml-[2px] min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-1 pt-[3px] text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50 ${
                isAllSelected
                  ? "bg-zinc-100/90 dark:bg-zinc-800/70"
                  : ""
              }`}
              onClick={() => {
                onSelectAll();
                closeDrawer();
              }}
            >
              <HiOutlineDocumentText
                className={`size-[13px] shrink-0 group-hover:text-[#787890]! ${
                  isAllSelected
                    ? "text-[#a8a8b9]"
                    : "text-[#a8a8b9] "
                }`}
                aria-hidden="true"
              />
              <div
                className={`min-w-0 truncate text-[#bdbdcb]! group-hover:text-[#9090a0]! text-[12px] mt-[2px] ${NAV_ITEM_TEXT_CLASS.all}`}
              >
                All Recent
              </div>
            </button>
          </div>
        </div>

        <div className="relative shrink-0 border-t border-zinc-200 dark:border-zinc-800">
          <div className="flex flex-col gap-0.5 px-2 pb-1.5 pt-1">
            {session?.user ? (
              <SidebarAccountMenu
                user={session.user}
                isOpen={isProfileMenuOpen}
                onToggle={() => setIsProfileMenuOpen((open) => !open)}
                onCloseMenu={() => setIsProfileMenuOpen(false)}
                menuRef={profileMenuRef}
                onOpenSettings={(section, pointer) =>
                  openSettingsModal(pointer, section)
                }
                onOpenKeyboardShortcuts={openKeyboardShortcutsModal}
                onSignOut={() => {
                  void handleSignOut();
                }}
                onCloseDrawer={closeDrawer}
              />
            ) : (
              <div className="flex items-center justify-end gap-1 rounded-xl border border-zinc-200 bg-[#fdfdfd] pr-1 pl-1.5 py-[2px] dark:border-zinc-700 dark:bg-zinc-900/80">
                <button
                  type="button"
                  aria-label="Keyboard shortcuts"
                  onClick={(event) => {
                    openKeyboardShortcutsModal({
                      x: event.clientX,
                      y: event.clientY,
                    });
                    closeDrawer();
                  }}
                  className="flex size-9 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <LuKeyboard className="size-[18px]" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Open settings (General)"
                  title="Settings — General"
                  onClick={(event) => {
                    openSettingsModal(
                      {
                        x: event.clientX,
                        y: event.clientY,
                      },
                      "general",
                    );
                    closeDrawer();
                  }}
                  className="flex size-9 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <FiSettings className="size-[18px]" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {isSearchOpen ? (
        <SearchModal
          open
          revealOrigin={searchRevealOrigin}
          tasks={searchTasks}
          lists={lists}
          folders={folders}
          labels={labels}
          completingTaskIds={completingTaskIds}
          checkAnimatingTaskIds={checkAnimatingTaskIds}
          onClose={() => setIsSearchOpen(false)}
          onSelectTask={(taskId, listId) => {
            onSelectSearchTask(taskId, listId);
            closeDrawer();
          }}
          onSelectList={(listId) => {
            onSelectList(listId);
            requestSidebarNavScroll("list", listId);
            closeDrawer();
          }}
          onSelectFolder={(folderId) => {
            const folderLists = getListsForFolder(orderedLists, folderId);
            const firstList = folderLists[0];

            keepFolderCollapsedOnListSelectRef.current.add(folderId);
            setExpandedFolderIds((current) => {
              if (!current.has(folderId)) return current;
              const next = new Set(current);
              next.delete(folderId);
              return next;
            });

            if (firstList) {
              onSelectList(firstList.id);
              requestSidebarNavScroll("list", firstList.id);
            } else {
              keepFolderCollapsedOnListSelectRef.current.delete(folderId);
              requestSidebarNavScroll("folder", folderId, {
                expandFolder: false,
              });
            }
            closeDrawer();
          }}
          onSelectLabel={(labelId) => {
            onSelectLabel(labelId);
            requestSidebarNavScroll("label", labelId);
            closeDrawer();
          }}
          onToggleTask={onToggleTask}
        />
      ) : null}

      <SettingsModal
        key={settingsModalNonce}
        open={settingsModalOpen}
        revealOrigin={settingsRevealOrigin}
        initialSection={settingsModalSection}
        onClose={() => onSettingsModalOpenChange?.(false)}
        onArchiveTask={onArchiveTask}
        onUncompleteTask={onUncompleteTaskFromStorage}
        onTasksRestored={onArchivedTasksRestored}
        onPermanentDeleteTask={onPermanentDeleteTaskFromStorage}
      />

      <KeyboardShortcutsModal
        open={isKeyboardShortcutsOpen}
        revealOrigin={keyboardShortcutsRevealOrigin}
        onClose={() => setIsKeyboardShortcutsOpen(false)}
      />

      <ArchiveModal
        open={isArchiveOpen}
        revealOrigin={archiveRevealOrigin}
        onClose={() => setIsArchiveOpen(false)}
        onTasksRestored={onArchivedTasksRestored}
        onPurgeEmptyTasks={onPurgeEmptyTasks}
      />

      <CompletedTasksModal
        open={isCompletedModalOpen}
        revealOrigin={completedRevealOrigin}
        tasks={completedTasks}
        onClose={() => setIsCompletedModalOpen(false)}
        onUndoTask={onToggleTask}
        onArchiveTask={onArchiveTask}
        onOpenTask={onSelectCompletedTask}
        onPurgeEmptyTasks={onPurgeEmptyTasks}
      />

      {bottomAddMenuShell.showShell &&
      bottomAddMenuPositionForPortal ? (
        <SidebarAddContextMenu
          open={isBottomAddMenuOpen}
          onExited={finalizeBottomAddMenuClose}
          fixedPosition={bottomAddMenuPositionForPortal}
          menuRef={bottomAddMenuPortalRef}
          onHoverAway={closeBottomAddMenu}
          onPointerEnter={clearBottomAddMenuCloseTimer}
          onAddFolder={() => {
            closeBottomAddMenu();
            openAddFolderModalFromBottomAddMenu();
          }}
          onAddList={() => {
            closeBottomAddMenu();
            openAddListModalFromBottomAddMenu();
          }}
        />
      ) : null}

      {listsHeaderAddMenuShell.showShell &&
      listsHeaderAddMenuPositionForPortal ? (
        <SidebarAddContextMenu
          open={isListsHeaderAddMenuOpen}
          onExited={finalizeListsHeaderAddMenuClose}
          fixedPosition={listsHeaderAddMenuPositionForPortal}
          menuRef={listsHeaderAddMenuPortalRef}
          onHoverAway={closeListsHeaderAddMenu}
          onPointerEnter={clearListsHeaderAddMenuCloseTimer}
          onAddFolder={() => {
            closeListsHeaderAddMenu();
            openAddFolderModalFromListsHeader();
          }}
          onAddList={() => {
            closeListsHeaderAddMenu();
            openAddListModalFromListsHeader();
          }}
        />
      ) : null}

      {listMenuShell.showShell &&
      openListMenuItem &&
      listMenuPositionForPortal ? (
        <ListContextMenu
          open={openMenuListId !== null}
          onExited={finalizeListMenuClose}
          listName={openListMenuItem.name}
          fixedPosition={listMenuPositionForPortal}
          menuRef={menuRef}
          folders={orderedFolders}
          currentFolderId={openListMenuItem.folderId ?? null}
          onHoverAway={closeListMenu}
          onPointerEnter={clearListMenuCloseTimer}
          onEdit={() => openEditListModal(openListMenuItem)}
          onRename={() => openRenameModal(openListMenuItem)}
          onRemove={() => openRemoveModal(openListMenuItem)}
          onMoveToFolder={(folderId) => {
            onMoveListToFolder(openListMenuItem.id, folderId);
            if (folderId) {
              setExpandedFolderIds((current) => new Set([...current, folderId]));
            }
            closeListMenu();
          }}
        />
      ) : null}

      {folderMenuShell.showShell &&
      openFolderMenuItem &&
      folderMenuPositionForPortal ? (
        <FolderContextMenu
          open={openMenuFolderId !== null}
          onExited={finalizeFolderMenuClose}
          folderName={openFolderMenuItem.name}
          fixedPosition={folderMenuPositionForPortal}
          menuRef={folderMenuRef}
          onRename={() => openRenameFolderModal(openFolderMenuItem)}
          onRemove={() => openRemoveFolderModal(openFolderMenuItem)}
        />
      ) : null}

      {labelMenuShell.showShell &&
      openLabelMenuItem &&
      labelMenuPositionForPortal ? (
        <LabelContextMenu
          open={openMenuLabelId !== null}
          onExited={finalizeLabelMenuClose}
          label={openLabelMenuItem}
          fixedPosition={labelMenuPositionForPortal}
          menuRef={labelMenuRef}
          onHoverAway={closeLabelMenu}
          onPointerEnter={clearLabelMenuCloseTimer}
          onEditTitle={() => {
            setRenameLabel(openLabelMenuItem);
            closeLabelMenu();
          }}
          onDelete={() => {
            setRemoveLabel(openLabelMenuItem);
            closeLabelMenu();
          }}
          onColorChange={(color) => {
            onUpdateLabelColor(openLabelMenuItem.id, color);
          }}
        />
      ) : null}

      <RenameListModal
        open={isAddListOpen}
        title="New list"
        initialName=""
        onConfirm={(name) => {
          const topLevelIndex = pendingAddListTopLevelIndexRef.current;
          pendingAddListTopLevelIndexRef.current = undefined;
          pendingAddFolderTopLevelIndexRef.current = undefined;
          onAddList(
            name,
            topLevelIndex !== undefined ? { topLevelIndex } : undefined,
          );
          setIsAddListOpen(false);
        }}
        onCancel={() => {
          pendingAddListTopLevelIndexRef.current = undefined;
          setIsAddListOpen(false);
        }}
      />

      <RenameListModal
        open={isAddFolderOpen}
        title="New folder"
        initialName=""
        placeholder="Folder name"
        confirmLabel="Add"
        onConfirm={(name) => {
          const topLevelIndex = pendingAddFolderTopLevelIndexRef.current;
          pendingAddListTopLevelIndexRef.current = undefined;
          pendingAddFolderTopLevelIndexRef.current = undefined;
          onAddFolder(
            name,
            topLevelIndex !== undefined ? { topLevelIndex } : undefined,
          );
          setIsAddFolderOpen(false);
        }}
        onCancel={() => {
          pendingAddFolderTopLevelIndexRef.current = undefined;
          setIsAddFolderOpen(false);
        }}
      />

      <RenameListModal
        open={isAddLabelOpen}
        title="New label"
        initialName=""
        confirmLabel="Add"
        onConfirm={(name) => {
          onAddLabel(name, LABEL_PRESET_COLORS[0]?.dot ?? "#4873c7");
          setIsAddLabelOpen(false);
        }}
        onCancel={() => setIsAddLabelOpen(false)}
      />

      <EditListModal
        open={editList !== null}
        list={editList}
        folders={orderedFolders}
        onConfirm={(values) => {
          if (editList) {
            void onUpdateList(editList.id, values);
            setOrderedLists((current) =>
              current.map((item) =>
                item.id === editList.id
                  ? {
                      ...item,
                      name: values.name,
                      folderId: values.folderId,
                      color: values.color,
                      viewMode: values.viewMode,
                      defaultCreateAsNote: values.defaultCreateAsNote,
                    }
                  : item,
              ),
            );
            if (values.folderId) {
              setExpandedFolderIds((current) =>
                new Set([...current, values.folderId as string]),
              );
            }
          }
          setEditList(null);
        }}
        onCancel={() => setEditList(null)}
      />

      <RenameListModal
        open={renameList !== null}
        initialName={renameList?.name ?? ""}
        onConfirm={(name) => {
          if (renameList) {
            onRenameList(renameList.id, name);
            setOrderedLists((current) =>
              current.map((item) =>
                item.id === renameList.id ? { ...item, name } : item,
              ),
            );
          }
          setRenameList(null);
        }}
        onCancel={() => setRenameList(null)}
      />

      <ConfirmModal
        open={removeList !== null}
        title="Remove list"
        panelClassName="rounded-[33px]"
        message={`Are you sure you want to remove "${removeList?.name}"? All tasks in this list will be deleted.`}
        confirmLabel="Remove"
        onConfirm={() => {
          if (removeList) {
            onRemoveList(removeList.id);
          }
          setRemoveList(null);
        }}
        onCancel={() => setRemoveList(null)}
      />

      <RenameListModal
        open={renameFolder !== null}
        title="Rename folder"
        initialName={renameFolder?.name ?? ""}
        placeholder="Folder name"
        onConfirm={(name) => {
          if (renameFolder) {
            onRenameFolder(renameFolder.id, name);
            setOrderedFolders((current) =>
              current.map((item) =>
                item.id === renameFolder.id ? { ...item, name } : item,
              ),
            );
          }
          setRenameFolder(null);
        }}
        onCancel={() => setRenameFolder(null)}
      />

      <ConfirmModal
        open={removeFolder !== null}
        title="Delete folder"
        panelClassName="rounded-[33px]"
        message={`Are you sure you want to delete "${removeFolder?.name}"? Lists in this folder will be moved to the top level.`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (removeFolder) {
            onRemoveFolder(removeFolder.id);
          }
          setRemoveFolder(null);
        }}
        onCancel={() => setRemoveFolder(null)}
      />

      <RenameListModal
        open={renameLabel !== null}
        title="Edit label title"
        initialName={renameLabel?.label ?? ""}
        placeholder="Label name"
        onConfirm={(name) => {
          if (renameLabel) {
            onRenameLabel(renameLabel.id, name);
            setOrderedLabels((current) =>
              current.map((item) =>
                item.id === renameLabel.id ? { ...item, label: name } : item,
              ),
            );
          }
          setRenameLabel(null);
        }}
        onCancel={() => setRenameLabel(null)}
      />

      <ConfirmModal
        open={removeLabel !== null}
        title="Delete label"
        panelClassName="rounded-[33px]"
        message={`Are you sure you want to delete "${removeLabel?.label}"? It will be removed from all tasks.`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (removeLabel) {
            onRemoveLabel(removeLabel.id);
          }
          setRemoveLabel(null);
        }}
        onCancel={() => setRemoveLabel(null)}
      />
    </>
  );
}
