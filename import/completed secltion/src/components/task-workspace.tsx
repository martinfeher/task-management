import { useState } from "react";
import { ArrowDownWideNarrow, ArrowUpWideNarrow, Check, CheckCheck, ChevronDown, ChevronRight, CircleCheck, Clock3, FileText, ListTodo, Plus, RotateCcw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type Task = { id: number; title: string; done: boolean; group: string; time: string; tag?: string };
const initialTasks: Task[] = [
  { id: 1, title: "Text formatting", done: false, group: "", time: "", tag: "Notes" },
  { id: 2, title: "Note GIF image", done: false, group: "", time: "", tag: "Media" },
  { id: 3, title: "PDF test note", done: false, group: "", time: "", tag: "Documents" },
  { id: 4, title: "Images notes", done: false, group: "", time: "", tag: "Media" },
  { id: 5, title: "Image OCR, optical character recognition", done: false, group: "", time: "" },
  { id: 6, title: "PDF formatting", done: false, group: "", time: "" },
  { id: 7, title: "How-tos GIF image note", done: false, group: "", time: "" },
  { id: 8, title: "Mixed — detailed section textarea", done: false, group: "", time: "" },
  { id: 9, title: "Review research notes", done: true, group: "Today", time: "10:42 AM" },
  { id: 10, title: "Organize image references", done: true, group: "Today", time: "9:30 AM" },
  { id: 11, title: "Test rich text formatting", done: true, group: "Today", time: "9:12 AM" },
  { id: 12, title: "Collect PDF examples", done: true, group: "Yesterday", time: "4:45 PM" },
  { id: 13, title: "Set up the research workspace", done: true, group: "Yesterday", time: "2:18 PM" },
  { id: 14, title: "Create a first test note", done: true, group: "Yesterday", time: "11:05 AM" },
];

export function TaskWorkspace() {
  const [tasks, setTasks] = useState(initialTasks);
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(true);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [oldestFirst, setOldestFirst] = useState(false);
  const active = tasks.filter(task => !task.done);
  const completed = tasks.filter(task => task.done);
  const filtered = completed.filter(task => task.title.toLowerCase().includes(query.toLowerCase()));
  const groups = oldestFirst ? ["Yesterday", "Today"] : ["Today", "Yesterday"];
  function toggleTask(id: number) {
    setTasks(current => current.map(task => task.id === id ? { ...task, done: !task.done, group: "Today", time: "Just now" } : task));
  }

  return (
    <main className="workspace">
      <div className="workspace-top">
        <div className="workspace-brand"><ListTodo size={18} /><span>My workspace</span><ChevronRight size={13} /><span className="text-foreground">Research</span></div>
        <span className="text-xs text-muted-foreground">Personal</span>
      </div>
      <div className="workspace-body">
        <header className="task-heading">
          <div><h1>Research</h1><p className="heading-caption">A little progress, every day.</p></div>
          <span className="flex items-center gap-2 text-xs text-muted-foreground"><CircleCheck size={16} className="text-success" />{completed.length} of {tasks.length} done</span>
        </header>
        <form className="task-form" onSubmit={event => {
          event.preventDefault();
          if (!draft.trim()) return;
          setTasks(current => [...current, { id: Date.now(), title: draft.trim(), done: false, group: "", time: "" }]);
          setDraft("");
        }}>
          <Plus size={18} className="text-muted-foreground" />
          <input aria-label="New task" placeholder="Add a task to Research…" value={draft} onChange={event => setDraft(event.target.value)} />
          <Button type="submit" size="sm" disabled={!draft.trim()}><Plus />Add task</Button>
        </form>
        <section aria-label="Active tasks">
          <div className="section-label">Tasks <span className="font-normal">{active.length}</span></div>
          {active.map(task => <div className="task-row" key={task.id}>
            <input className="task-check" type="checkbox" checked={false} onChange={() => toggleTask(task.id)} aria-label={`Complete ${task.title}`} />
            <FileText className="task-note" />
            <div className="task-title">{task.title}</div>
            {task.tag && <span className="task-tag">{task.tag}</span>}
          </div>)}
          {active.length === 0 && <div className="empty-state">All caught up.</div>}
        </section>
        <section className="completed-section" aria-label="Completed tasks">
          <header className="completed-heading">
            <div className="completed-heading-title">
              <Button variant="ghost" size="icon" className="size-6 text-success" aria-label={expanded ? "Collapse completed tasks" : "Expand completed tasks"} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? <ChevronDown /> : <ChevronRight />}</Button>
              <CheckCheck size={17} className="text-success text-[#88b7a8]! " />
              <h2>Completed</h2><span className="completed-count">{completed.length}</span>
            </div>
            <div className="completed-tools">
              <Button variant="ghost" size="icon" className="size-7 text-success" title="Search completed tasks" aria-label="Search completed tasks" onClick={() => { setSearching(!searching); setExpanded(true); setQuery(""); }}>{searching ? <X /> : <Search />}</Button>
              <Button variant="ghost" size="icon" className="size-7 text-success" title={oldestFirst ? "Show newest first" : "Show oldest first"} aria-label={oldestFirst ? "Show newest first" : "Show oldest first"} onClick={() => setOldestFirst(!oldestFirst)}>{oldestFirst ? <ArrowUpWideNarrow /> : <ArrowDownWideNarrow />}</Button>
            </div>
          </header>
          {expanded && <>
            {searching && <div className="completed-search"><Search size={15} /><input autoFocus aria-label="Find completed tasks" placeholder="Search completed tasks…" value={query} onChange={event => setQuery(event.target.value)} /></div>}
            {groups.map(group => {
              const items = filtered.filter(task => task.group === group);
              if (!items.length) return null;
              return <div key={group}>
                <div className="completed-group">{group}<span>{items.length}</span></div>
                {(oldestFirst ? [...items].reverse() : items).map(task => <div className="task-row completed-row" key={task.id}>
                  <span className="completed-check"><Check size={14} strokeWidth={2.5} /></span>
                  <div className="task-title"><span>{task.title}</span><div className="task-detail"><FileText size={12} />Research</div></div>
                  <span className="completed-time">{task.time}</span>
                  <Button variant="ghost" size="icon" className="restore-button size-8 text-muted-foreground" aria-label={`Restore ${task.title}`} title="Restore task" onClick={() => toggleTask(task.id)}><RotateCcw /></Button>
                </div>)}
              </div>;
            })}
            {filtered.length === 0 && <div className="empty-state">{query ? "No completed tasks match your search." : "Your completed tasks will appear here."}</div>}
            <footer className="completed-footer"><span className="completion-note"><CheckCheck size={14} className="text-success" />{completed.length} tasks, off your mind.</span><span className="flex items-center gap-1"><Clock3 size={12} />{oldestFirst ? "Oldest first" : "Newest first"}</span></footer>
          </>}
        </section>
      </div>
    </main>
  );
}