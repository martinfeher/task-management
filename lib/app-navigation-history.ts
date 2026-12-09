"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import {
  calendarDateNavigationSnapshotsEqual,
  type CalendarDateNavigationSnapshot,
} from "@/lib/calendar-date-navigation-undo";
import type { SettingsSection } from "@/app/components/settings-modal";
import type { ListCalendarView } from "@/lib/todo-routes";

/** Live calendar panel scale + visible period for back/forward navigation. */
export type AppNavigationCalendarPanelState = {
  viewTab: ListCalendarView;
  multiDayCount: number;
  multiWeekCount: number;
  dateNavigation: CalendarDateNavigationSnapshot | null;
};

export type AppNavigationActiveView =
  | "today"
  | "upcoming"
  | "inbox"
  | "all"
  | "important"
  | "calendar"
  | null;

export type AppNavigationSnapshot = {
  activeView: AppNavigationActiveView;
  selectedListId: string | null;
  selectedTaskId: string | null;
  selectedLabelId: string | null;
  isListCalendarOpen: boolean;
  isListCalendarPreview: boolean;
  listCalendarShowingDetails: boolean;
  listCalendarView: ListCalendarView;
  listCalendarMultiDayCount: number;
  listCalendarMultiWeekCount: number;
  calendarView: ListCalendarView;
  calendarMultiDayCount: number;
  calendarMultiWeekCount: number;
  kanbanModalTaskId: string | null;
  taskDetailsFullscreen: boolean;
  /** Visible calendar period when the main calendar view is active. */
  calendarDateNavigation: CalendarDateNavigationSnapshot | null;
  /** Visible calendar period when a list-embedded calendar is active. */
  listCalendarDateNavigation: CalendarDateNavigationSnapshot | null;
  settingsModalOpen: boolean;
  settingsModalSection: SettingsSection;
};

const MAX_APP_NAVIGATION_HISTORY = 50;

/** Same sidebar destination (list / note / label / calendar page), ignoring calendar period prefs. */
export function appNavigationSnapshotsShareSameRoute(
  left: AppNavigationSnapshot,
  right: AppNavigationSnapshot,
) {
  return (
    left.activeView === right.activeView &&
    left.selectedListId === right.selectedListId &&
    left.selectedTaskId === right.selectedTaskId &&
    left.selectedLabelId === right.selectedLabelId &&
    left.isListCalendarOpen === right.isListCalendarOpen &&
    left.isListCalendarPreview === right.isListCalendarPreview &&
    left.listCalendarShowingDetails === right.listCalendarShowingDetails &&
    left.kanbanModalTaskId === right.kanbanModalTaskId &&
    left.taskDetailsFullscreen === right.taskDetailsFullscreen &&
    left.settingsModalOpen === right.settingsModalOpen &&
    (!left.settingsModalOpen ||
      left.settingsModalSection === right.settingsModalSection)
  );
}

export function areAppNavigationSnapshotsEqual(
  left: AppNavigationSnapshot,
  right: AppNavigationSnapshot,
) {
  return (
    left.activeView === right.activeView &&
    left.selectedListId === right.selectedListId &&
    left.selectedTaskId === right.selectedTaskId &&
    left.selectedLabelId === right.selectedLabelId &&
    left.isListCalendarOpen === right.isListCalendarOpen &&
    left.isListCalendarPreview === right.isListCalendarPreview &&
    left.listCalendarShowingDetails === right.listCalendarShowingDetails &&
    left.listCalendarView === right.listCalendarView &&
    left.listCalendarMultiDayCount === right.listCalendarMultiDayCount &&
    left.listCalendarMultiWeekCount === right.listCalendarMultiWeekCount &&
    left.calendarView === right.calendarView &&
    left.calendarMultiDayCount === right.calendarMultiDayCount &&
    left.calendarMultiWeekCount === right.calendarMultiWeekCount &&
    left.kanbanModalTaskId === right.kanbanModalTaskId &&
    left.taskDetailsFullscreen === right.taskDetailsFullscreen &&
    appNavigationCalendarDateSnapshotsEqual(
      left.calendarDateNavigation,
      right.calendarDateNavigation,
    ) &&
    appNavigationCalendarDateSnapshotsEqual(
      left.listCalendarDateNavigation,
      right.listCalendarDateNavigation,
    ) &&
    left.settingsModalOpen === right.settingsModalOpen &&
    left.settingsModalSection === right.settingsModalSection
  );
}

function appNavigationCalendarDateSnapshotsEqual(
  left: CalendarDateNavigationSnapshot | null,
  right: CalendarDateNavigationSnapshot | null,
) {
  if (left === right) return true;
  if (!left || !right) return false;
  return calendarDateNavigationSnapshotsEqual(left, right);
}

type UseAppNavigationHistoryOptions = {
  getCurrentSnapshot: () => AppNavigationSnapshot;
  applySnapshot: (snapshot: AppNavigationSnapshot) => void;
  isApplyingRef: MutableRefObject<boolean>;
  /** e.g. calendar shortcut modal — overlay must not create history steps */
  shouldSkipRecording?: () => boolean;
};

function resolveNavigationIndexSkippingDuplicateRouteSteps(
  stack: AppNavigationSnapshot[],
  startIndex: number,
  direction: -1 | 1,
) {
  if (direction === -1) {
    let index = Math.max(0, startIndex - 1);
    while (index > 0) {
      const current = stack[index];
      const previous = stack[index - 1];
      if (
        current &&
        previous &&
        appNavigationSnapshotsShareSameRoute(current, previous)
      ) {
        index -= 1;
        continue;
      }
      break;
    }
    return index;
  }

  let index = Math.min(stack.length - 1, startIndex + 1);
  const origin = stack[startIndex];
  while (index < stack.length - 1 && origin) {
    const at = stack[index];
    if (at && appNavigationSnapshotsShareSameRoute(origin, at)) {
      index += 1;
      continue;
    }
    break;
  }
  return index;
}

export function useAppNavigationHistory({
  getCurrentSnapshot,
  applySnapshot,
  isApplyingRef,
  shouldSkipRecording,
}: UseAppNavigationHistoryOptions) {
  const stackRef = useRef<AppNavigationSnapshot[]>([]);
  const indexRef = useRef(-1);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);

  const syncNavAvailability = useCallback(() => {
    setCanGoBack(indexRef.current > 0);
    setCanGoForward(indexRef.current < stackRef.current.length - 1);
  }, []);

  const recordSnapshot = useCallback(() => {
    if (isApplyingRef.current) {
      isApplyingRef.current = false;
      return;
    }

    if (shouldSkipRecording?.()) {
      return;
    }

    const snapshot = getCurrentSnapshot();
    const current = stackRef.current[indexRef.current];

    if (current && areAppNavigationSnapshotsEqual(current, snapshot)) {
      return;
    }

    const truncated = stackRef.current.slice(0, indexRef.current + 1);
    truncated.push(snapshot);

    if (truncated.length > MAX_APP_NAVIGATION_HISTORY) {
      const overflow = truncated.length - MAX_APP_NAVIGATION_HISTORY;
      truncated.splice(0, overflow);
    }

    stackRef.current = truncated;
    indexRef.current = truncated.length - 1;
    syncNavAvailability();
  }, [
    getCurrentSnapshot,
    isApplyingRef,
    shouldSkipRecording,
    syncNavAvailability,
  ]);

  const historySignature = JSON.stringify(getCurrentSnapshot());

  useEffect(() => {
    recordSnapshot();
  }, [historySignature, recordSnapshot]);

  const goBack = useCallback(() => {
    if (indexRef.current <= 0) return;

    isApplyingRef.current = true;
    indexRef.current = resolveNavigationIndexSkippingDuplicateRouteSteps(
      stackRef.current,
      indexRef.current,
      -1,
    );
    applySnapshot(stackRef.current[indexRef.current]!);
    syncNavAvailability();
  }, [applySnapshot, isApplyingRef, syncNavAvailability]);

  const goForward = useCallback(() => {
    if (indexRef.current >= stackRef.current.length - 1) return;

    isApplyingRef.current = true;
    indexRef.current = resolveNavigationIndexSkippingDuplicateRouteSteps(
      stackRef.current,
      indexRef.current,
      1,
    );
    applySnapshot(stackRef.current[indexRef.current]!);
    syncNavAvailability();
  }, [applySnapshot, isApplyingRef, syncNavAvailability]);

  return {
    canGoBack,
    canGoForward,
    goBack,
    goForward,
  };
}