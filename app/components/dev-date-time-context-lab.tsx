"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  TaskDatePicker,
  type TaskDatePickerDevPinnedPanels,
} from "./task-date-picker";
import { TaskRowMenuTransition } from "./task-row-menu-transition";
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

function DevLabFixtureCard({
  title,
  description,
  propsNote,
  darkPreview,
  children,
}: {
  title: string;
  description: string;
  propsNote: string;
  darkPreview: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={`rounded-xl border border-zinc-200 p-4 dark:border-zinc-700 ${
        darkPreview ? "dark bg-zinc-950" : "bg-white"
      }`}
    >
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        {title}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        {description}
      </p>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-zinc-400 dark:text-zinc-500">
        {propsNote}
      </p>
      <div className="mt-4 min-h-[420px] overflow-visible">{children}</div>
    </section>
  );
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
    <div className="min-h-dvh bg-zinc-50 px-4 py-8 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-lg font-semibold">Date &amp; time UI lab</h1>
            <Link
              href="/inbox"
              className="text-xs font-medium text-[#4873c7] hover:underline"
            >
              Back to app
            </Link>
          </div>
          <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
            Production <code className="text-xs">TaskDatePicker</code> hosts with
            pinned sub-panels. Edit shared tokens in{" "}
            <code className="text-xs">lib/task-date-picker-tokens.ts</code>.
          </p>
        </header>

        <section className="flex flex-wrap gap-4 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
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
        </section>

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
              <TaskRowMenuTransition
                solid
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
              </TaskRowMenuTransition>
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
      </div>
    </div>
  );
}