"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { LuClock, LuTag, LuX } from "react-icons/lu";
import { DevUiLabShell } from "./dev-ui-lab-shell";
import {
  CALENDAR_MODAL_MOTION_VARIANTS,
  type CalendarModalMotionVariant,
} from "@/lib/calendar-modal-motion-variants";
import "@/app/styles/calendar-modal-motion.css";

const DEMO_DAYS = ["Wed 9", "Thu 10", "Fri 11", "Sat 12"] as const;

const DEMO_EVENTS = [
  {
    title: "Weekly planning",
    time: "09:00–10:00",
    day: 0,
    top: 10,
    height: 50,
    color: "oklch(0.87 0.08 150)",
  },
  {
    title: "Summary changes",
    time: "16:30–17:30",
    day: 1,
    top: 40,
    height: 44,
    color: "oklch(0.88 0.08 210)",
  },
  {
    title: "Context window",
    time: "18:00–19:45",
    day: 1,
    top: 100,
    height: 70,
    color: "oklch(0.88 0.1 75)",
  },
  {
    title: "Priorities, founder",
    time: "20:00–22:15",
    day: 1,
    top: 180,
    height: 90,
    color: "oklch(0.82 0.09 285)",
  },
  {
    title: "Design review",
    time: "14:00–15:30",
    day: 2,
    top: 70,
    height: 60,
    color: "oklch(0.88 0.07 20)",
  },
] as const;

type DemoEvent = (typeof DEMO_EVENTS)[number];

const PANEL_WIDTH_PX = 260;

function clampTransitionMs(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(3000, Math.max(0, Math.round(value)));
}

function computeTransformOrigin(
  fixtureEl: HTMLElement,
  eventEl: HTMLElement,
  panelEl: HTMLElement,
) {
  const fixtureRect = fixtureEl.getBoundingClientRect();
  const eventRect = eventEl.getBoundingClientRect();
  const panelRect = panelEl.getBoundingClientRect();
  const eventCenterX = eventRect.left + eventRect.width / 2 - fixtureRect.left;
  const eventCenterY = eventRect.top + eventRect.height / 2 - fixtureRect.top;
  const panelLeft = panelRect.left - fixtureRect.left;
  const panelTop = panelRect.top - fixtureRect.top;
  return `${eventCenterX - panelLeft}px ${eventCenterY - panelTop}px`;
}

function MotionVariantDemo({
  variant,
  slowMotion,
}: {
  variant: CalendarModalMotionVariant;
  slowMotion: boolean;
}) {
  const [openMs, setOpenMs] = useState(variant.openMs);
  const [closeMs, setCloseMs] = useState(variant.closeMs);
  const [selectedEvent, setSelectedEvent] = useState<DemoEvent | null>(null);
  const [dialogState, setDialogState] = useState<"open" | "closed">("closed");
  const [transformOrigin, setTransformOrigin] = useState("50% 50%");
  const fixtureRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const mounted = selectedEvent !== null;

  const openFromEvent = (event: DemoEvent, eventEl: HTMLElement) => {
    setSelectedEvent(event);
    setDialogState("open");
    requestAnimationFrame(() => {
      const fixture = fixtureRef.current;
      const panel = panelRef.current;
      if (!fixture || !panel) return;
      if (variant.id === "origin") {
        setTransformOrigin(computeTransformOrigin(fixture, eventEl, panel));
      }
    });
  };

  const closeDialog = () => setDialogState("closed");

  useEffect(() => {
    if (!mounted || dialogState !== "open") return;

    function onKeyDown(keyEvent: KeyboardEvent) {
      if (keyEvent.key === "Escape") closeDialog();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialogState, mounted]);

  const motionStyle = {
    "--mm-open-ms": openMs,
    "--mm-close-ms": closeMs,
    "--mm-slow": slowMotion ? 6 : 1,
  } as CSSProperties;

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
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-zinc-600 dark:text-zinc-400">
            Open (ms)
            <input
              type="number"
              min={0}
              max={3000}
              step={10}
              value={openMs}
              onChange={(inputEvent) =>
                setOpenMs(clampTransitionMs(Number(inputEvent.target.value)))
              }
              className="w-[5.5rem] rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-xs text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-zinc-600 dark:text-zinc-400">
            Close (ms)
            <input
              type="number"
              min={0}
              max={3000}
              step={10}
              value={closeMs}
              onChange={(inputEvent) =>
                setCloseMs(clampTransitionMs(Number(inputEvent.target.value)))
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
        ref={fixtureRef}
        className="relative mt-auto min-h-[340px] overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900/50"
        style={motionStyle}
      >
        <div className="grid grid-cols-4 border-b border-zinc-200 text-center text-[10px] font-medium text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          {DEMO_DAYS.map((day) => (
            <div key={day} className="py-1.5">
              {day}
            </div>
          ))}
        </div>
        <div className="grid h-[280px] grid-cols-4">
          {DEMO_DAYS.map((day, dayIndex) => (
            <div
              key={day}
              className="relative border-r border-zinc-200 last:border-r-0 dark:border-zinc-700"
            >
              {DEMO_EVENTS.filter((event) => event.day === dayIndex).map(
                (event) => (
                  <button
                    key={event.title}
                    type="button"
                    onClick={(clickEvent) =>
                      openFromEvent(event, clickEvent.currentTarget)
                    }
                    className="absolute inset-x-1 rounded-md px-1.5 py-1 text-left text-[10px] leading-tight transition-transform hover:scale-[1.02]"
                    style={{
                      top: event.top,
                      height: event.height,
                      background: event.color,
                      color: "oklch(0.25 0.03 270)",
                    }}
                  >
                    <div className="font-medium">{event.title}</div>
                    <div className="opacity-70">{event.time}</div>
                  </button>
                ),
              )}
            </div>
          ))}
        </div>

        {mounted ? (
          <>
            <div
              role="presentation"
              data-state={dialogState}
              onClick={closeDialog}
              className={`mm-overlay ${variant.id === "blur" ? "mm-blur-backdrop" : ""}`}
            />
            <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
              <div
                ref={panelRef}
                role="dialog"
                aria-label={selectedEvent.title}
                data-state={dialogState}
                style={
                  variant.id === "origin"
                    ? { transformOrigin, width: PANEL_WIDTH_PX }
                    : { width: PANEL_WIDTH_PX }
                }
                onAnimationEnd={(animationEvent) => {
                  if (
                    animationEvent.target === animationEvent.currentTarget &&
                    dialogState === "closed"
                  ) {
                    setSelectedEvent(null);
                  }
                }}
                className={`mm-panel mm-${variant.id} pointer-events-auto max-w-[calc(100%-1rem)] rounded-xl border border-zinc-200 bg-white p-3 text-zinc-900 shadow-2xl dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold leading-snug">
                    {selectedEvent.title}
                  </h3>
                  <button
                    type="button"
                    onClick={closeDialog}
                    aria-label="Close"
                    className="rounded-md p-0.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <LuX className="size-3.5" aria-hidden />
                  </button>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <LuClock className="size-3.5 shrink-0" aria-hidden />
                  {selectedEvent.time}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Placeholder calendar task modal body — tune open/close ms for{" "}
                  {variant.name}.
                </p>
                <div className="mt-2 flex min-h-[2.5rem] items-center gap-1.5 text-[10px]">
                  <LuTag
                    className="size-3 shrink-0 text-zinc-400"
                    aria-hidden
                  />
                  <span
                    className="rounded-full px-1.5 py-0.5"
                    style={{ background: "oklch(0.85 0.07 260)" }}
                  >
                    focused work
                  </span>
                </div>
                <span className="sr-only" aria-live="polite">
                  {dialogState}
                </span>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </article>
  );
}

export function DevCalendarModalMotionLab() {
  const [slowMotion, setSlowMotion] = useState(false);
  const [remountKey, setRemountKey] = useState(0);

  return (
    <DevUiLabShell
      title="Calendar modal motion"
      description={
        <>
          Six open/close presets for calendar task modals, ported from{" "}
          <code className="text-xs">external_data/modal window motion</code>.
          Click any event in a mini week grid; close with ✕, Esc, or the
          backdrop. CSS lives in{" "}
          <code className="text-xs">app/styles/calendar-modal-motion.css</code>
          .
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
        {CALENDAR_MODAL_MOTION_VARIANTS.map((variant) => (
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