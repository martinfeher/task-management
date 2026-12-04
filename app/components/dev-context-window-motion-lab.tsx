"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { LuCalendar, LuFlag, LuPlus, LuTag } from "react-icons/lu";
import { DevUiLabShell } from "./dev-ui-lab-shell";
import {
  TaskDatePicker,
  type TaskDatePickerDevPinnedPanels,
} from "./task-date-picker";
import {
  CONTEXT_WINDOW_MOTION_VARIANTS,
  type ContextWindowMotionVariant,
} from "@/lib/context-window-motion-variants";
import type { TaskDueTime } from "@/lib/task-due-time";
import {
  serializeRecurrenceRule,
  type TaskRecurrenceRule,
} from "@/lib/task-recurrence";
import type { TaskReminderOptionId } from "@/lib/task-reminder";
import "@/app/styles/context-window-open-transition.css";

function todayDateValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function usePickerFixtureState() {
  const [dueDate, setDueDate] = useState<string | null>(todayDateValue);
  const [dueTimeMinutes, setDueTimeMinutes] = useState<number | null>(null);
  const [dueDurationMinutes, setDueDurationMinutes] = useState<number | null>(
    null,
  );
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

  return {
    dueDate,
    dueTimeMinutes,
    dueDurationMinutes,
    recurrenceRule,
    reminderOptionId,
    ...handlers,
  };
}

function clampTransitionMs(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(2000, Math.max(0, Math.round(value)));
}

function MotionVariantDemo({
  variant,
  slowMotion,
}: {
  variant: ContextWindowMotionVariant;
  slowMotion: boolean;
}) {
  const [openMs, setOpenMs] = useState(variant.openMs);
  const [closeMs, setCloseMs] = useState(variant.closeMs);
  const [menuState, setMenuState] = useState<"open" | "closed" | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const picker = usePickerFixtureState();

  const devPinnedPanels: TaskDatePickerDevPinnedPanels = {
    timeMenu: false,
    recurrence: false,
    reminder: false,
  };

  const toggleMenu = () => {
    setMenuState((current) => (current === "open" ? "closed" : "open"));
  };

  const closeMenu = () => setMenuState("closed");

  useEffect(() => {
    if (menuState !== "open") return;

    function onPointerDown(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      closeMenu();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeMenu();
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuState]);

  return (
    <article className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-700 dark:bg-zinc-950">
      <header className="mb-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {variant.name}
          </h2>
          <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            {openMs} / {closeMs}ms
          </span>
        </div>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {variant.note}
        </p>
        <p className="mt-1 font-mono text-[11px] text-[#4873c7]">{variant.ease}</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-zinc-600 dark:text-zinc-400">
            Open (ms)
            <input
              type="number"
              min={0}
              max={2000}
              step={10}
              value={openMs}
              onChange={(event) =>
                setOpenMs(clampTransitionMs(Number(event.target.value)))
              }
              className="w-[5.5rem] rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-xs text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-zinc-600 dark:text-zinc-400">
            Close (ms)
            <input
              type="number"
              min={0}
              max={2000}
              step={10}
              value={closeMs}
              onChange={(event) =>
                setCloseMs(clampTransitionMs(Number(event.target.value)))
              }
              className="w-[5.5rem] rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-xs text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setOpenMs(variant.openMs);
              setCloseMs(variant.closeMs);
            }}
            className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Defaults
          </button>
        </div>
      </header>

      <div
        ref={rootRef}
        className="relative mt-auto min-h-[600px] rounded-2xl bg-zinc-100/90 p-3 dark:bg-zinc-900/50"
        style={{ "--cw-slow": slowMotion ? 6 : 1 } as CSSProperties}
      >
        <div className="flex items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white py-1.5 pl-3 pr-1.5 text-sm shadow-sm dark:border-zinc-700 dark:bg-zinc-950">
          <span className="min-w-0 flex-1 truncate text-zinc-500 dark:text-zinc-400">
            Add task…
          </span>
          <button
            type="button"
            aria-label={`Open date picker (${variant.name})`}
            aria-expanded={menuState === "open"}
            onClick={toggleMenu}
            className={`grid size-8 place-items-center rounded-full transition-colors duration-150 ${
              menuState === "open"
                ? "bg-sky-100 text-[#4873c7] dark:bg-sky-950/50"
                : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <LuCalendar className="size-4" aria-hidden />
          </button>
          <LuTag
            className="size-4 text-zinc-400 dark:text-zinc-500"
            aria-hidden
          />
          <LuFlag
            className="mx-0.5 size-4 text-zinc-400 dark:text-zinc-500"
            aria-hidden
          />
          <span className="flex items-center gap-1 rounded-full bg-[#688bd0] px-3 py-1.5 text-xs font-medium text-white">
            <LuPlus className="size-3.5" aria-hidden />
            Add
          </span>
        </div>

        {menuState ? (
          <div
            role="dialog"
            aria-label="Date and time"
            data-state={menuState}
            data-task-date-picker-menu
            onAnimationEnd={(event) => {
              if (
                event.target === event.currentTarget &&
                menuState === "closed"
              ) {
                setMenuState(null);
              }
            }}
            style={
              {
                boxShadow: "var(--cw-shadow-popover)",
                "--cw-open-ms": openMs,
                "--cw-close-ms": closeMs,
              } as CSSProperties
            }
            className={`cw cw-${variant.id} absolute top-[52px] right-3 left-3 z-10 overflow-hidden rounded-[22px] bg-white dark:bg-zinc-950`}
          >
            <TaskDatePicker
              dueDate={picker.dueDate}
              dueTimeMinutes={picker.dueTimeMinutes}
              dueDurationMinutes={picker.dueDurationMinutes}
              recurrenceRule={picker.recurrenceRule}
              reminderOptionId={picker.reminderOptionId}
              onSelectDate={picker.onSelectDate}
              onSaveDueTime={picker.onSaveDueTime}
              onSaveRecurrence={picker.onSaveRecurrence}
              onSaveReminder={picker.onSaveReminder}
              onClearDateAndTime={picker.onClearDateAndTime}
              onDone={closeMenu}
              devPinnedPanels={devPinnedPanels}
              dueTimeZone="floating"
              className="task-item-date-picker-popover"
              compactForTaskList
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}

export function DevContextWindowMotionLab() {
  const [slowMotion, setSlowMotion] = useState(false);
  const [remountKey, setRemountKey] = useState(0);

  return (
    <DevUiLabShell
      title="Context window motion"
      description={
        <>
          Compare open/close transitions on the production{" "}
          <code className="text-xs">TaskDatePicker</code> shell. Motion tokens
          live in{" "}
          <code className="text-xs">app/styles/context-window-open-transition.css</code>{" "}
          (from{" "}
          <code className="text-xs">import/context window open transition</code>
          ). Click the calendar icon, then click outside or press Esc to close.
        </>
      }
      controls={
        <>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={slowMotion}
              onChange={(event) => setSlowMotion(event.target.checked)}
            />
            Slow motion (6×)
          </label>
          <button
            type="button"
            onClick={() => setRemountKey((value) => value + 1)}
            className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Reset demos
          </button>
        </>
      }
    >
      <div
        key={remountKey}
        className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3"
      >
        {CONTEXT_WINDOW_MOTION_VARIANTS.map((variant) => (
          <MotionVariantDemo
            key={variant.id}
            variant={variant}
            slowMotion={slowMotion}
          />
        ))}
      </div>
    </DevUiLabShell>
  );
}