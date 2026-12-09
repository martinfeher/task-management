/** Dashed separator + label between timed and anytime tasks on the Today list. */
export function TaskListTodayAnytimeDivider() {
  return (
    <li
      aria-hidden="true"
      className="pointer-events-none list-none select-none px-4 pb-[2px] pt-2"
    >
      <div
        className="border-t border-dashed border-zinc-150 dark:border-zinc-700/90"
      />
      <p className="pt-[5px] text-[9px] font-semibold uppercase tracking-wide text-[#dadae5] dark:ptxt-400">
        Anytime today
      </p>
    </li>
  );
}