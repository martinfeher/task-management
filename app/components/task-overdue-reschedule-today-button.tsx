"use client";

type TaskOverdueRescheduleTodayButtonProps = {
  onClick: () => void;
  className?: string;
};

export function TaskOverdueRescheduleTodayButton({
  onClick,
  className = "",
}: TaskOverdueRescheduleTodayButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[7px] border border-[#e3e3e9] bg-white px-1.5 py-[3.5px] text-[9.5px] leading-[1] text-[#667085] outline-none transition-[border-color,background-color,color] duration-[160ms] ease-out hover:text-[#434b5a] focus-visible:text-[#434b5a] dark:border-[#52525b] dark:bg-[#18181b] dark:text-[#a1a1aa] dark:hover:border-[#71717a] dark:hover:bg-[#27272a] dark:hover:text-[#8e8e96] dark:focus-visible:border-[#71717a] dark:focus-visible:bg-[#27272a] dark:focus-visible:text-[#8e8e96] ${className}`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      aria-label="Reschedule to today"
    >
      Today
    </button>
  );
}