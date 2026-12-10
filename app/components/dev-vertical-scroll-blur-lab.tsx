"use client";

import { useCallback, useRef, useState, type CSSProperties } from "react";
import {
  LuChevronDown,
  LuChevronUp,
  LuFlag,
  LuList,
  LuX,
} from "react-icons/lu";
import { DevLabFixtureCard, DevUiLabShell } from "./dev-ui-lab-shell";
import {
  CALENDAR_TASK_MODAL_EDITOR_SCROLL_BLUR_BAND_HEIGHT_PX,
  CALENDAR_TASK_MODAL_EDITOR_SCROLL_BLUR_MAX_PX,
} from "@/lib/calendar-task-modal-editor-scroll-blur";
import "@/app/styles/vertical-scroll-blur-lab.css";

const DEFAULT_BAND_HEIGHT_PX = CALENDAR_TASK_MODAL_EDITOR_SCROLL_BLUR_BAND_HEIGHT_PX;
const DEFAULT_BLUR_MAX_PX = CALENDAR_TASK_MODAL_EDITOR_SCROLL_BLUR_MAX_PX;

const LONG_NOTE_HTML = `
<h1>Productivity Task Notes</h1>
<p class="note-subtitle">Product planning & release roadmap</p>
<h2>Presentation</h2>
<p>90–120 video<br />short videos, images demonstration parts<br />15min presentation</p>
<h2>Prepare roadmap</h2>
<ul>
  <li>Core website</li>
  <li>iOS app</li>
  <li>Android app</li>
  <li>Presentation website</li>
</ul>
<p class="completed">☑ Establish a clear product identity</p>
<p>One integrated workspace for organising tasks, planning your time, capturing ideas and managing your personal productivity</p>
<p>Research — habit tracking</p>
<h2>Website</h2>
<ul>
  <li>Demonstrate value and features</li>
  <li>Login system</li>
  <li>Tasks, notes and calendar in one workspace</li>
</ul>
<h2>After 1st release</h2>
<ul>
  <li>Upcoming view</li>
  <li>Language support</li>
  <li>Search in PDF content</li>
  <li>Record audio note</li>
  <li>Habits (investigate who uses it) — how to implement</li>
  <li>Templates for recurring work (meeting notes, weekly review, project kickoff)</li>
</ul>
<h2>Collaboration</h2>
<p>Assignees, @mentions, shared lists<br />Comments on tasks (async, not chat replacement)</p>
<h2>Next steps</h2>
<ul>
  <li>Review the release scope</li>
  <li>Prioritise the first milestones</li>
  <li>Prepare the product walkthrough</li>
</ul>
`.trim();

type BlurVariant = "progressive" | "production";

function clampPx(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function LabSlider({
  id,
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (next: number) => void;
}) {
  return (
    <label htmlFor={id} className="flex min-w-[200px] flex-col gap-1">
      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
        {label}{" "}
        <span className="font-mono text-[11px] font-normal text-zinc-500">
          {value}
          {unit}
        </span>
      </span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full max-w-xs"
      />
    </label>
  );
}

function CalendarTaskModalScrollBlurFixture({
  variant,
  bandHeightPx,
  blurMaxPx,
}: {
  variant: BlurVariant;
  bandHeightPx: number;
  blurMaxPx: number;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [topFadeActive, setTopFadeActive] = useState(false);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    setTopFadeActive((el?.scrollTop ?? 0) > 0);
  }, []);

  const scrollBy = (delta: number) => {
    scrollRef.current?.scrollBy({ top: delta, behavior: "smooth" });
  };

  const modalStyle = {
    "--vsb-band-height": `${bandHeightPx}px`,
    "--vsb-blur-max": `${blurMaxPx}px`,
  } as CSSProperties;

  const fadeClass =
    variant === "progressive"
      ? "vertical-scroll-blur-lab-progressive-blur"
      : "vertical-scroll-blur-lab-production-fade";

  return (
    <div className="vertical-scroll-blur-lab-modal" style={modalStyle}>
      <header className="vertical-scroll-blur-lab-toolbar">
        <div className="vertical-scroll-blur-lab-date-pill">
          <span>
            <b>DATE</b> 10 Dec 2026
          </span>
          <small>10:45–11:45</small>
        </div>
        <span className="vertical-scroll-blur-lab-toolbar-spacer" />
        <button
          type="button"
          className="inline-flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          aria-label="Scroll up"
          onClick={() => scrollBy(-200)}
        >
          <LuChevronUp className="size-4" />
        </button>
        <button
          type="button"
          className="inline-flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          aria-label="Scroll down"
          onClick={() => scrollBy(200)}
        >
          <LuChevronDown className="size-4" />
        </button>
        <button
          type="button"
          className="ml-1 inline-flex size-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800"
          aria-label="Close (fixture)"
        >
          <LuX className="size-4" />
        </button>
      </header>

      <div className="vertical-scroll-blur-lab-editor-frame">
        <div
          ref={scrollRef}
          className="vertical-scroll-blur-lab-editor-scroll"
          onScroll={onScroll}
        >
          <div
            className="vertical-scroll-blur-lab-note-content"
            // Fixture copy from external_data/vertical scroll blur — static HTML only.
            dangerouslySetInnerHTML={{ __html: LONG_NOTE_HTML }}
          />
        </div>
        <div
          className={fadeClass}
          data-active={topFadeActive ? "true" : "false"}
          aria-hidden
        >
          {variant === "progressive" ? (
            <>
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </>
          ) : null}
        </div>
      </div>

      <footer className="vertical-scroll-blur-lab-footer">
        <LuFlag className="size-4 shrink-0" aria-hidden />
        <span className="vertical-scroll-blur-lab-label vertical-scroll-blur-lab-label--focus">
          focused work
        </span>
        <span className="vertical-scroll-blur-lab-label vertical-scroll-blur-lab-label--progress">
          in progress
        </span>
        <span className="ml-2 inline-flex items-center gap-1.5">
          <LuList className="size-4" aria-hidden />
          Productivity Task Notes …
        </span>
      </footer>
    </div>
  );
}

export function DevVerticalScrollBlurLab() {
  const [bandHeightPx, setBandHeightPx] = useState(DEFAULT_BAND_HEIGHT_PX);
  const [blurMaxPx, setBlurMaxPx] = useState(DEFAULT_BLUR_MAX_PX);
  const [variant, setVariant] = useState<BlurVariant>("progressive");
  const [darkPreview, setDarkPreview] = useState(false);

  const resetDefaults = () => {
    setBandHeightPx(DEFAULT_BAND_HEIGHT_PX);
    setBlurMaxPx(DEFAULT_BLUR_MAX_PX);
    setVariant("progressive");
  };

  return (
    <DevUiLabShell
      title="Vertical scroll blur"
      description={
        <>
          Calendar-style task modal with overflowing note content. Tune the top
          scroll-fade band height and max Gaussian blur (px).{" "}
          <strong className="font-medium">Progressive</strong> matches production{" "}
          <code className="text-[11px]">
            .calendar-task-modal-editor-scroll-fade-top
          </code>{" "}
          and{" "}
          <code className="text-[11px]">
            lib/calendar-task-modal-editor-scroll-blur.ts
          </code>
          . <strong className="font-medium">Legacy single-layer</strong> is the
          previous one-band blur for comparison.
        </>
      }
      controls={
        <>
          <LabSlider
            id="vsb-band-height"
            label="Blur band height"
            value={bandHeightPx}
            min={12}
            max={120}
            unit="px"
            onChange={(v) => setBandHeightPx(clampPx(v, 12, 120))}
          />
          <LabSlider
            id="vsb-blur-max"
            label="Max blur (Gaussian)"
            value={blurMaxPx}
            min={0}
            max={24}
            unit="px"
            onChange={(v) => setBlurMaxPx(clampPx(v, 0, 24))}
          />
          <fieldset className="flex flex-col gap-1 border-0 p-0">
            <legend className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Technique
            </legend>
            <div className="flex flex-wrap gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="radio"
                  name="vsb-variant"
                  checked={variant === "progressive"}
                  onChange={() => setVariant("progressive")}
                />
                Progressive (6 layers)
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="radio"
                  name="vsb-variant"
                  checked={variant === "production"}
                  onChange={() => setVariant("production")}
                />
                Legacy single-layer
              </label>
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={darkPreview}
              onChange={(event) => setDarkPreview(event.target.checked)}
            />
            Dark preview
          </label>
          <button
            type="button"
            className="self-end rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-600 dark:hover:bg-zinc-900"
            onClick={resetDefaults}
          >
            Reset defaults
          </button>
        </>
      }
    >
      <DevLabFixtureCard
        title="Calendar task modal"
        description="Scroll the editor body — the top fade appears once content moves under the toolbar. Use the toolbar chevrons or wheel/trackpad."
        propsNote={`--vsb-band-height: ${bandHeightPx}px; --vsb-blur-max: ${blurMaxPx}px; variant: ${variant}`}
        darkPreview={darkPreview}
        minHeightClass="min-h-[760px]"
      >
        <CalendarTaskModalScrollBlurFixture
          variant={variant}
          bandHeightPx={bandHeightPx}
          blurMaxPx={blurMaxPx}
        />
      </DevLabFixtureCard>
    </DevUiLabShell>
  );
}