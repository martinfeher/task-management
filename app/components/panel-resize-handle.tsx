"use client";

type PanelResizeHandleProps = {
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
};

export function PanelResizeHandle({ onPointerDown }: PanelResizeHandleProps) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize panels"
      onPointerDown={onPointerDown}
      className="group relative z-10 w-px shrink-0 cursor-col-resize touch-none self-stretch"
    >
      <div
        aria-hidden
        className="absolute inset-y-0 -left-1.5 -right-1.5"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-zinc-200 transition-[width,background-color] duration-150 ease-out group-hover:w-[3px] group-hover:bg-[#007aff] dark:bg-zinc-700 dark:group-hover:bg-[#0a84ff]"
      />
    </div>
  );
}