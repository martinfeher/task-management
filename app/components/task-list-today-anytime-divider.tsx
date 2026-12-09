/** Dashed separator + label between timed and anytime tasks on the Today list. */
export function TaskListTodayAnytimeDivider() {
  return (
    <li
      aria-hidden="true"
      className="pointer-events-none list-none select-none px-4 pb-[3px] pt-3"
    >
      <div
        className="border-t border-dashed border-zinc-200 dark:border-zinc-700/90"
        role="presentation"
      />
      <p className="pt-[9px] text-[10.5px] font-semibold uppercase tracking-wide text-[#bebec7] dark:ptxt-400">
        Anytime today
      </p>
    </li>
  );
}