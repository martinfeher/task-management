import { useEffect, useRef } from "react";
import { toDateKey } from "@/lib/task-due-date";

/** Close the task modal when the visible calendar anchor changes (not on first paint). */
export function useCloseTaskModalWhenCalendarAnchorChanges(
  anchorDate: Date | null,
  closeTaskModal: () => void,
  extraDepKey = "",
) {
  const anchorKey = anchorDate ? toDateKey(anchorDate) : null;
  const navigationKey = `${anchorKey ?? ""}:${extraDepKey}`;
  const hasInitializedRef = useRef(false);
  const lastNavigationKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!anchorKey) return;

    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      lastNavigationKeyRef.current = navigationKey;
      return;
    }

    if (lastNavigationKeyRef.current === navigationKey) {
      return;
    }

    lastNavigationKeyRef.current = navigationKey;
    closeTaskModal();
  }, [anchorKey, closeTaskModal, navigationKey]);
}