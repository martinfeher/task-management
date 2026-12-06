"use client";

import { useEffect, useMemo, useState, type MouseEvent } from "react";
import {
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileText,
  RotateCcw,
  Search,
  StickyNote,
  X,
} from "lucide-react";
import { LuTrash2 } from "react-icons/lu";
import { APP_HOVER_TOOLTIP_ABOVE_CENTER } from "@/lib/app-hover-tooltip-classes";
import {
  filterCompletedTasksByQuery,
  formatCompletedTaskDateTime,
  groupCompletedTasksByDay,
} from "@/lib/task-completed-groups";
import { useTimeFormatPreference } from "@/lib/time-format-settings";
import type { TaskListItem } from "./todo-app";

type TaskListCompletedSectionProps = {
  tasks: TaskListItem[];
  listTitle: string | null;
  selectedTaskId: string | null;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onSelectTask: (taskId: string) => void;
  onRestoreTask: (taskId: string) => void;
  onPermanentDeleteTask?: (task: { id: string; name: string }) => void;
};

export function TaskListCompletedSection({
  tasks,
  listTitle,
  selectedTaskId,
  expanded,
  onExpandedChange,
  onSelectTask,
  onRestoreTask,
  onPermanentDeleteTask,
}: TaskListCompletedSectionProps) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [oldestFirst, setOldestFirst] = useState(false);
  const { timeFormatPreference } = useTimeFormatPreference();

  const filteredTasks = useMemo(
    () => filterCompletedTasksByQuery(tasks, query),
    [query, tasks],
  );

  const groups = useMemo(
    () =>
      groupCompletedTasksByDay(filteredTasks, {
        oldestFirst,
      }),
    [filteredTasks, oldestFirst],
  );

  const contextLabel = listTitle?.trim() || "This list";

  useEffect(() => {
    if (expanded) return;
    setSearching(false);
    setQuery("");
  }, [expanded]);

  function toggleSearch(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const willSearch = !searching;
    setSearching(willSearch);
    if (willSearch) {
      if (!expanded) {
        onExpandedChange(true);
      }
      setQuery("");
    }
  }

  return (
    <section
      className={`task-list-completed-section cursor-pointer${
        expanded ? " is-expanded" : ""
      }`}
      onClick={() => onExpandedChange(!expanded)}
    >
      <header className="box-border flex min-h-[35px] items-center justify-between gap-2 rounded-lg bg-[#fbfbfc] px-[9px] py-[3px]">
        <div className="task-list-completed-section__heading-title" >
          <button
            type="button"
            className="task-list-completed-section__chevron"
            aria-label={
              expanded ? "Collapse completed tasks" : "Expand completed tasks"
            }
            aria-expanded={expanded}
            
          >
            {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
          <CheckCheck
            size={15}
            strokeWidth={1}
            className="task-list-completed-section__heading-check"
            aria-hidden
          />
          <div className="text-[#4bcc9d] text-[11.5px]">Completed</div>
          <span className="task-list-completed-section__count !rounded-full !text-[8px] text-[#bdbdcd]">
            {tasks.length}
          </span>
        </div>
        <div
          className="task-list-completed-section__tools"
          aria-hidden={!expanded}
        >
          <button
            type="button"
            className="task-list-completed-section__tool-btn hover:!bg-gray-200"
            title="Search completed tasks"
            tabIndex={expanded ? 0 : -1}
            onClick={toggleSearch}
          >
            {searching ? <X size={16} /> : <Search size={16} />}
          </button>
          <button
            type="button"
            className="task-list-completed-section__tool-btn"
            title={oldestFirst ? "Show newest first" : "Show oldest first"}
            aria-label={
              oldestFirst ? "Show newest first" : "Show oldest first"
            }
            tabIndex={expanded ? 0 : -1}
            onClick={(event) => {
              event.stopPropagation();
              setOldestFirst((value) => !value);
            }}
          >
            {oldestFirst ? (
              <ArrowUpWideNarrow size={16} />
            ) : (
              <ArrowDownWideNarrow size={16} />
            )}
          </button>
        </div>
      </header>

      {expanded ? (
        <>
          {searching ? (
            <div className="task-list-completed-section__search">
              <Search size={15} aria-hidden />
              <input
                autoFocus
                aria-label="Find completed tasks"
                placeholder="Search completed tasks…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          ) : null}

          {groups.map((group) => (
            <div key={group.dayKey}>
              <div className="task-list-completed-section__group">
                {group.label}
                <span className="task-list-completed-section__group-count">
                  {group.tasks.length}
                </span>
              </div>
              <ul className="m-0 list-none p-0">
                {group.tasks.map((task) => {
                  const isSelected = task.id === selectedTaskId;
                  const completedDateTime = formatCompletedTaskDateTime(
                    task.updatedAt,
                    timeFormatPreference,
                  );
                  const DetailIcon = task.isNote ? StickyNote : FileText;

                  return (
                    <li key={task.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        className={`task-list-completed-section__row${
                          isSelected ? " is-selected" : ""
                        }`}
                        onClick={() => onSelectTask(task.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onSelectTask(task.id);
                          }
                        }}
                      >
                        <span
                          className="task-list-completed-section__check"
                          aria-hidden
                        >
                          <Check size={14} strokeWidth={2.5} />
                        </span>
                        <div className="task-list-completed-section__title-block">
                          <span>{task.name || "Untitled"}</span>
                          <div className="task-list-completed-section__detail">
                            <DetailIcon size={12} aria-hidden />
                            <span>{contextLabel}</span>
                          </div>
                        </div>
                        <div className="task-list-completed-section__trailing">
                          <span className="task-list-completed-section__actions">
                            {onPermanentDeleteTask ? (
                              <span className="task-list-completed-section__delete group/delete relative inline-flex">
                                <button
                                  type="button"
                                  aria-label={`Delete ${task.name} permanently`}
                                  aria-describedby={`completed-delete-tooltip-${task.id}`}
                                  className="flex size-[28px] cursor-pointer items-center justify-center rounded-full text-[#b8b8be] transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    onPermanentDeleteTask({
                                      id: task.id,
                                      name: task.name,
                                    });
                                  }}
                                >
                                  <LuTrash2
                                    className="size-[12.5px]"
                                    strokeWidth={2}
                                    aria-hidden
                                  />
                                </button>
                                <span
                                  id={`completed-delete-tooltip-${task.id}`}
                                  role="tooltip"
                                  className={`add-task-date-tooltip pointer-events-none absolute bottom-[calc(100%+6px)] z-[60] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium ${APP_HOVER_TOOLTIP_ABOVE_CENTER}`}
                                >
                                  Delete permanently
                                </span>
                              </span>
                            ) : null}
                            <span className="task-list-completed-section__restore group/restore relative inline-flex">
                              <button
                                type="button"
                                aria-label={`Restore ${task.name}`}
                                aria-describedby={`completed-restore-tooltip-${task.id}`}
                                className="flex size-[28px] cursor-pointer items-center justify-center rounded-full text-[#a1a1a7] transition-colors hover:text-[#8e8e94]"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onRestoreTask(task.id);
                                }}
                              >
                                <RotateCcw size={15} strokeWidth={2} />
                              </button>
                              <span
                                id={`completed-restore-tooltip-${task.id}`}
                                role="tooltip"
                                className={`add-task-date-tooltip pointer-events-none absolute bottom-[calc(100%+6px)] z-[60] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium ${APP_HOVER_TOOLTIP_ABOVE_CENTER}`}
                              >
                                {task.isNote ? "Restore note" : "Restore task"}
                              </span>
                            </span>
                          </span>
                          {completedDateTime ? (
                            <span className="task-list-completed-section__time">
                              {completedDateTime}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {filteredTasks.length === 0 ? (
            <div className="task-list-completed-section__empty">
              {query
                ? "No completed tasks match your search."
                : "Your completed tasks will appear here."}
            </div>
          ) : null}

          <footer className="task-list-completed-section__footer">
            <span className="task-list-completed-section__footer-note">
              <CheckCheck size={14} className="text-[var(--tlcs-success)]" />
              {tasks.length} tasks, off your mind.
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <Clock3 size={12} aria-hidden />
              {oldestFirst ? "Oldest first" : "Newest first"}
            </span>
          </footer>
        </>
      ) : null}
    </section>
  );
}