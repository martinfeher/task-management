import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Resizable panel demo" }, { name: "description", content: "Draggable divider design demo" }] }),
  component: Index,
});

const MIN = 280, MAX = 640, DEFAULT = 360;

function Index() {
  const [width, setWidth] = useState(DEFAULT);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, w: DEFAULT });

  const onMove = useCallback((e: PointerEvent) => {
    const w = startRef.current.w + (e.clientX - startRef.current.x);
    setWidth(Math.min(MAX, Math.max(MIN, w)));
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const up = () => setDragging(false);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", up);
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging, onMove]);

  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside className="w-56 shrink-0 border-r border-border bg-muted/40 p-4 text-sm text-muted-foreground">Sidebar</aside>

      <section style={{ width }} className="shrink-0 bg-muted/20 p-6">
        <h1 className="text-2xl font-semibold">focused work</h1>
        <p className="mt-2 text-sm text-muted-foreground">Width: {Math.round(width)}px</p>
      </section>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize task list"
        aria-valuenow={Math.round(width)}
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        tabIndex={0}
        title="Drag to resize · double-click to reset"
        onPointerDown={(e) => { startRef.current = { x: e.clientX, w: width }; setDragging(true); }}
        onDoubleClick={() => setWidth(DEFAULT)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setWidth((w) => Math.max(MIN, w - 16));
          if (e.key === "ArrowRight") setWidth((w) => Math.min(MAX, w + 16));
        }}
        data-dragging={dragging}
        className="group relative w-2 shrink-0 cursor-col-resize outline-hidden"
      >
        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border transition-all duration-150 group-hover:w-[3px] group-hover:bg-primary/40 group-focus-visible:w-[3px] group-focus-visible:bg-primary/60 group-data-[dragging=true]:w-[3px] group-data-[dragging=true]:bg-primary" />
        <span className="absolute left-1/2 top-1/2 flex h-10 w-3 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-full border border-border bg-background opacity-0 shadow-xs transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[dragging=true]:opacity-100">
          <i className="h-0.5 w-0.5 rounded-full bg-muted-foreground" />
          <i className="h-0.5 w-0.5 rounded-full bg-muted-foreground" />
          <i className="h-0.5 w-0.5 rounded-full bg-muted-foreground" />
        </span>
      </div>

      <main className="min-w-0 flex-1 p-8">
        <h2 className="text-3xl font-semibold">summary changes</h2>
        <p className="mt-4 text-muted-foreground">Hover the line between panels, then drag it.</p>
      </main>
    </div>
  );
}
