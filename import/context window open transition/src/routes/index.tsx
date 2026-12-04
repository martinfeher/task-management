import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, Flag, Plus, Tag } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { DatePopoverContent } from "@/components/DatePopover";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Context Window Motion Studies" },
      { name: "description", content: "Eight fast, polished open/close animations for popovers and context windows." },
    ],
  }),
  component: Index,
});

const variants = [
  { id: "scale", name: "Scale & Fade", ms: "160 / 110ms", ease: "ease-out-quint", note: "Grows from the trigger corner. The safe, native-feeling default." },
  { id: "slide", name: "Drop Down", ms: "180 / 120ms", ease: "ease-out-quint", note: "Slides 8px from above. Reads as anchored to the input bar." },
  { id: "spring", name: "Spring Pop", ms: "240 / 120ms", ease: "spring overshoot", note: "Tiny overshoot for a playful, tactile feel. Exit stays crisp." },
  { id: "clip", name: "Curtain Reveal", ms: "220 / 140ms", ease: "ease-out-expo", note: "Unrolls top to bottom with a clip mask. Great for tall panels." },
  { id: "blur", name: "Focus Blur", ms: "200 / 130ms", ease: "ease-out-quint", note: "Sharpens into focus. Soft and premium, works on glassy UIs." },
  { id: "stagger", name: "Staggered Sections", ms: "~240 / 110ms", ease: "25ms stagger", note: "Each section cascades in. Guides the eye down the content." },
  { id: "morph", name: "Morph from Icon", ms: "230 / 150ms", ease: "ease-out-expo", note: "A circular reveal expanding from the calendar button itself." },
  { id: "fade", name: "Instant Fade", ms: "100 / 80ms", ease: "linear", note: "Opacity only. For power users who want zero perceived lag." },
];

function Demo({ v }: { v: (typeof variants)[number] }) {
  const [state, setState] = useState<"open" | "closed" | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const toggle = () => setState((s) => (s === "open" ? "closed" : "open"));

  useEffect(() => {
    if (state !== "open") return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setState("closed");
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setState("closed");
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [state]);

  return (
    <article className="flex flex-col rounded-3xl border border-border bg-card p-5">
      <header className="mb-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">{v.name}</h2>
          <span className="font-mono text-[11px] text-muted-foreground">{v.ms}</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{v.note}</p>
        <p className="mt-1 font-mono text-[11px] text-primary">{v.ease}</p>
      </header>
      <div ref={ref} className="relative mt-auto h-[580px] rounded-2xl bg-muted/50 p-3">
        <div className="flex items-center gap-1.5 rounded-2xl border border-border bg-background py-1.5 pl-3 pr-1.5 text-sm shadow-xs">
          <span className="min-w-0 flex-1 truncate text-muted-foreground">Add task…</span>
          <button
            aria-label={`Open date picker (${v.name})`}
            aria-expanded={state === "open"}
            onClick={toggle}
            className={`grid size-8 place-items-center rounded-full transition-colors duration-150 ${state === "open" ? "bg-accent text-primary" : "text-muted-foreground hover:bg-muted"}`}
          >
            <CalendarDays className="size-4" />
          </button>
          <Tag className="size-4 text-muted-foreground" />
          <Flag className="mx-1 size-4 text-muted-foreground" />
          <span className="flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"><Plus className="size-3.5" />Add</span>
        </div>
        {state && (
          <div
            role="dialog"
            data-state={state}
            onAnimationEnd={(e) => e.target === e.currentTarget && state === "closed" && setState(null)}
            style={{ "--ox": "62%", boxShadow: "var(--shadow-popover)" } as CSSProperties}
            className={`cw cw-${v.id} absolute left-3 right-3 top-[58px] overflow-hidden rounded-[22px] bg-popover text-popover-foreground`}
          >
            <DatePopoverContent />
          </div>
        )}
      </div>
    </article>
  );
}

function Index() {
  const [slow, setSlow] = useState(false);
  return (
    <main className="min-h-screen bg-background" style={{ "--slow": slow ? 6 : 1 } as CSSProperties}>
      <div className="mx-auto max-w-7xl px-6 py-14">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-primary">Motion study · 8 variants</p>
            <h1 className="mt-2 text-4xl font-semibold tracking-tight">Context window transitions</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Click any calendar icon to open its date picker. Opens run 100–240ms, closes are faster so
              dismissing never feels sluggish. Click outside or press Esc to close.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-3 rounded-full border border-border px-4 py-2 text-sm">
            <input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} className="accent-primary" />
            Slow motion (6×)
          </label>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {variants.map((v) => <Demo key={v.id} v={v} />)}
        </div>
      </div>
    </main>
  );
}
