"use client";

import { useMemo, useState } from "react";
import {
  TaskDatePicker,
  type TaskDatePickerDevPinnedPanels,
} from "./task-date-picker";
import { TaskDatePickerMenuTransition } from "./task-date-picker-menu-transition";
import { DevLabFixtureCard, DevUiLabShell } from "./dev-ui-lab-shell";
import type { TaskDueTime } from "@/lib/task-due-time";
import {
  serializeRecurrenceRule,
  type TaskRecurrenceRule,
} from "@/lib/task-recurrence";
import type { TaskReminderOptionId } from "@/lib/task-reminder";

const TASK_DETAILS_MODAL_DATE_MENU_Z_CLASS = "z-[10085]";

function todayDateValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type LabFixtureState = {
  dueDate: string | null;
  dueTimeMinutes: number | null;
  dueDurationMinutes: number | null;
  recurrenceRule: string | null;
  reminderOptionId: TaskReminderOptionId | null;
};

function useLabFixtureState(): [
  LabFixtureState,
  {
    onSelectDate: (value: string | null) => void;
    onSaveDueTime: (dueTime: TaskDueTime) => void;
    onSaveRecurrence: (rule: TaskRecurrenceRule | null) => void;
    onSaveReminder: (id: TaskReminderOptionId | null) => void;
    onClearDateAndTime: () => void;
  },
] {
  const [dueDate, setDueDate] = useState<string | null>(todayDateValue);
  const [dueTimeMinutes, setDueTimeMinutes] = useState<number | null>(540);
  const [dueDurationMinutes, setDueDurationMinutes] = useState<number | null>(60);
  const [recurrenceRule, setRecurrenceRule] = useState<string | null>(null);
  const [reminderOptionId, setReminderOptionId] =
    useState<TaskReminderOptionId | null>(null);

  const handlers = useMemo(
    () => ({
      onSelectDate: setDueDate,
      onSaveDueTime: (dueTime: TaskDueTime) => {
        setDueTimeMinutes(dueTime.dueTimeMinutes);
        setDueDurationMinutes(dueTime.dueDurationMinutes);
      },
      onSaveRecurrence: (rule: TaskRecurrenceRule | null) => {
        setRecurrenceRule(serializeRecurrenceRule(rule));
      },
      onSaveReminder: setReminderOptionId,
      onClearDateAndTime: () => {
        setDueDate(null);
        setDueTimeMinutes(null);
        setDueDurationMinutes(null);
        setRecurrenceRule(null);
        setReminderOptionId(null);
      },
    }),
    [],
  );

  return [
    {
      dueDate,
      dueTimeMinutes,
      dueDurationMinutes,
      recurrenceRule,
      reminderOptionId,
    },
    handlers,
  ];
}

export function DevDateTimeContextLab() {
  const [showTimeMenu, setShowTimeMenu] = useState(true);
  const [showRecurrenceFlyout, setShowRecurrenceFlyout] = useState(false);
  const [showReminderFlyout, setShowReminderFlyout] = useState(false);
  const [darkPreview, setDarkPreview] = useState(false);

  const devPinnedPanels: TaskDatePickerDevPinnedPanels = {
    timeMenu: showTimeMenu,
    recurrence: showRecurrenceFlyout,
    reminder: showReminderFlyout,
  };

  const [listState, listHandlers] = useLabFixtureState();
  const [detailsState, detailsHandlers] = useLabFixtureState();
  const [modalState, modalHandlers] = useLabFixtureState();

  const sharedPickerProps = {
    devPinnedPanels,
    dueTimeZone: "floating" as const,
    onDone: () => {},
  };

  return (
    <DevUiLabShell
      title="Date & time UI lab"
      description={
        <>
          Production <code className="text-xs">TaskDatePicker</code> hosts with
          pinned sub-panels. Edit shared tokens in{" "}
          <code className="text-xs">lib/task-date-picker-tokens.ts</code>.
        </>
      }
      controls={
        <>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showTimeMenu}
              onChange={(event) => setShowTimeMenu(event.target.checked)}
              className="size-4 rounded border-zinc-300"
            />
            Show time menu
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showRecurrenceFlyout}
              onChange={(event) => {
                setShowRecurrenceFlyout(event.target.checked);
                if (event.target.checked) setShowReminderFlyout(false);
              }}
              className="size-4 rounded border-zinc-300"
            />
            Show recurrence flyout
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showReminderFlyout}
              onChange={(event) => {
                setShowReminderFlyout(event.target.checked);
                if (event.target.checked) setShowRecurrenceFlyout(false);
              }}
              className="size-4 rounded border-zinc-300"
            />
            Show reminder flyout
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={darkPreview}
              onChange={(event) => setDarkPreview(event.target.checked)}
              className="size-4 rounded border-zinc-300"
            />
            Dark preview on fixtures
          </label>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-1">
        <DevLabFixtureCard
          title="Task list row (portal)"
          description="Fixed portal host with compact scale — matches hover date icon on a list row."
          propsNote="compactForTaskList · className=task-item-date-picker-popover · data-task-date-picker-menu · fixed"
          darkPreview={darkPreview}
        >
          <div className="relative flex items-start gap-4">
            <div
              aria-hidden
              className="mt-2 flex size-[25px] shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-500 dark:bg-zinc-800"
            >
              ◷
            </div>
            <TaskDatePickerMenuTransition
              open
              active
              data-task-date-picker-menu
              className="relative z-[1]"
            >
              <TaskDatePicker
                {...sharedPickerProps}
                {...listState}
                {...listHandlers}
                className="task-item-date-picker-popover"
                compactForTaskList
              />
            </TaskDatePickerMenuTransition>
          </div>
        </DevLabFixtureCard>

        <DevLabFixtureCard
          title="Task details (inline)"
          description="Absolute menu under the header date control in the details panel."
          propsNote="fromTaskDetails · timeMenuExtraRightOffsetPx=-169 · data-task-date-picker-menu · absolute"
          darkPreview={darkPreview}
        >
          <div className="relative inline-block pt-2">
            <div
              aria-hidden
              className="inline-flex h-8 items-center rounded-md border border-zinc-200 px-3 text-xs text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
            >
              Mock date chip
            </div>
            <div
              data-task-date-picker-menu
              className="absolute left-0 top-full z-[1000] pt-1.5"
            >
              <TaskDatePicker
                {...sharedPickerProps}
                {...detailsState}
                {...detailsHandlers}
                fromTaskDetails
                timeMenuExtraRightOffsetPx={-169}
              />
            </div>
          </div>
        </DevLabFixtureCard>

        <DevLabFixtureCard
          title="Calendar task modal"
          description="Fixed positioning and brighter frosted chrome for modal layout."
          propsNote="fromTaskDetails · fromCalendarTaskModal · timeMenuExtraRightOffsetPx=-169 · fixed z-[10085]"
          darkPreview={darkPreview}
        >
          <div className="relative min-h-[480px]">
            <div
              data-task-date-picker-menu
              className={`fixed left-8 top-24 ${TASK_DETAILS_MODAL_DATE_MENU_Z_CLASS}`}
            >
              <TaskDatePicker
                {...sharedPickerProps}
                {...modalState}
                {...modalHandlers}
                fromTaskDetails
                fromCalendarTaskModal
                timeMenuExtraRightOffsetPx={-169}
              />
            </div>
          </div>
        </DevLabFixtureCard>
      </div>
    </DevUiLabShell>
  );
}