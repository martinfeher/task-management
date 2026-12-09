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
      className="group relative w-px shrink-0 cursor-col-resize touch-none bg-zinc-200 transition-colors duration-150 ease-out group-hover:bg-[#c3c8fb] dark:bg-zinc-800 dark:group-hover:bg-[#c6d1ff]"
    >
      <div className="absolute inset-y-0 w-[2.5px]! hover:w-[3px]! -left-1 -right-1 bg-[#eff3f7] transition-colors duration-150 ease-out hover:bg-[#c3c8fb]" />
    </div>
  );
}
