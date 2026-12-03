"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { LuRepeat } from "react-icons/lu";
import { CalendarRecurrenceScopePopover } from "./calendar-recurrence-scope-popover";
import { DevLabFixtureCard, DevUiLabShell } from "./dev-ui-lab-shell";

type RecurrenceScopeCopyPresetId =
  | "scheduleChange"
  | "scheduleChangeTime"
  | "scheduleChangeDuration"
  | "complete"
  | "delete";

const COPY_PRESETS: Record<
  RecurrenceScopeCopyPresetId,
  { title: string; primaryLabel: string; secondaryLabel: string }
> = {
  scheduleChange: {
    title: "Change repeating task",
    primaryLabel: "This event",
    secondaryLabel: "This and following events",
  },
  scheduleChangeTime: {
    title: "Change time for repeating task",
    primaryLabel: "This event",
    secondaryLabel: "This and following events",
  },
  scheduleChangeDuration: {
    title: "Change duration for repeating task",
    primaryLabel: "This event",
    secondaryLabel: "This and following events",
  },
  complete: {
    title: "Complete repeating task",
    primaryLabel: "Complete this occurrence",
    secondaryLabel: "Complete all following tasks",
  },
  delete: {
    title: "Delete repeating task",
    primaryLabel: "Delete this occurrence",
    secondaryLabel: "Delete all repeating tasks",
  },
};

const PRESET_TABS: { id: RecurrenceScopeCopyPresetId; label: string }[] = [
  { id: "scheduleChange", label: "Calendar move" },
  { id: "scheduleChangeTime", label: "Time change" },
  { id: "scheduleChangeDuration", label: "Duration" },
  { id: "complete", label: "Complete" },
  { id: "delete", label: "Delete" },
];

export function DevRecurrenceScopeLab() {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(true);
  const [darkPreview, setDarkPreview] = useState(false);
  const [presetId, setPresetId] =
    useState<RecurrenceScopeCopyPresetId>("scheduleChange");
  const [preferSide, setPreferSide] = useState<"left" | "right">("right");
  const [lastAction, setLastAction] = useState<string | null>(null);

  const copy = COPY_PRESETS[presetId];

  const logAction = useCallback((action: string) => {
    setLastAction(`${new Date().toLocaleTimeString()} · ${action}`);
    setOpen(false);
  }, []);

  const fixtureNote = useMemo(
    () =>
      `open · presentation=inline · preferSide=${preferSide}`,
    [preferSide],
  );

  return (
    <DevUiLabShell
      title="Repeating task scope popover"
      description={
        <>
          Production <code className="text-xs">CalendarRecurrenceScopePopover</code>{" "}
          (this event vs this and following). Wired from{" "}
          <code className="text-xs">calendar-panel.tsx</code>,{" "}
          <code className="text-xs">task-details-panel.tsx</code>, and{" "}
          <code className="text-xs">task-modal-footer.tsx</code>.
        </>
      }
      controls={
        <div className="flex w-full flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={open}
              onChange={(event) => setOpen(event.target.checked)}
              className="size-4 rounded border-zinc-300"
            />
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Popover open
            </span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={darkPreview}
              onChange={(event) => setDarkPreview(event.target.checked)}
              className="size-4 rounded border-zinc-300"
            />
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Dark preview card
            </span>
          </label>
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="sr-only">Anchor side</legend>
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Side
            </span>
            {(["left", "right"] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setPreferSide(side)}
                className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                  preferSide === side
                    ? "bg-zinc-200 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-100"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                {side}
              </button>
            ))}
          </fieldset>
          {lastAction ? (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Last: {lastAction}
            </span>
          ) : null}
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-1">
        <DevLabFixtureCard
          title="Copy presets"
          description="Matches production strings for calendar drag/resize, completing, and deleting repeating tasks."
          propsNote="title · primaryLabel · secondaryLabel"
          darkPreview={darkPreview}
          minHeightClass="min-h-0"
        >
          <div
            className="flex flex-wrap gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-700 dark:bg-zinc-900"
            role="tablist"
            aria-label="Copy preset"
          >
            {PRESET_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={presetId === tab.id}
                onClick={() => {
                  setPresetId(tab.id);
                  setOpen(true);
                }}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  presetId === tab.id
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-600 hover:bg-white/70 dark:text-zinc-400 dark:hover:bg-zinc-800/70"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </DevLabFixtureCard>

        <DevLabFixtureCard
          title="Anchored next to calendar task"
          description="Same menu surface as production, pinned beside the mock task (inline in the fixture). Toggle Portal in code to exercise viewport positioning."
          propsNote={fixtureNote}
          darkPreview={darkPreview}
          minHeightClass="min-h-[420px]"
        >
          <div className="relative flex min-h-[380px] items-center justify-center overflow-visible rounded-lg border border-dashed border-zinc-200 bg-[#f4f6f9] p-8 dark:border-zinc-700 dark:bg-zinc-900/40">
            <div className="relative">
              <div
                ref={anchorRef}
                className="flex min-w-[140px] max-w-[200px] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#c8d4f0] bg-[#d4dcff] px-2 py-1 text-left text-xs font-medium text-[#3d3d55] shadow-sm transition-shadow hover:shadow-md dark:border-indigo-900/50 dark:bg-indigo-950/60 dark:text-zinc-200"
                role="button"
                tabIndex={0}
                onClick={() => setOpen(true)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setOpen(true);
                  }
                }}
              >
                <LuRepeat
                  className="size-3.5 shrink-0 opacity-70"
                  aria-hidden
                />
                <span className="truncate">Weekly standup</span>
              </div>
              <CalendarRecurrenceScopePopover
                presentation="inline"
                open={open}
                preferSide={preferSide}
                title={copy.title}
                primaryLabel={copy.primaryLabel}
                secondaryLabel={copy.secondaryLabel}
                onPrimary={() => logAction(`Primary: ${copy.primaryLabel}`)}
                onSecondary={() =>
                  logAction(`Secondary: ${copy.secondaryLabel}`)
                }
                onDismiss={() => setOpen(false)}
              />
            </div>
          </div>
        </DevLabFixtureCard>
      </div>
    </DevUiLabShell>
  );
}