import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowDown, ArrowUpRight, Check, ChevronDown, Circle, FlaskConical, RotateCcw, Sparkles, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { AnimatedCheck, type CheckStyle } from "@/components/animated-check";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Checkmark Studio — Done" },
    { name: "description", content: "A collection of expressive, interactive checkmarks for everyday progress." },
    { property: "og:title", content: "Checkmark Studio — Done" },
    { property: "og:description", content: "Small marks. A little more momentum. Explore six checkmark styles." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Index,
});

const styles: { id: CheckStyle; name: string; shape: "Round" | "Square"; motion: string; tag?: string }[] = [
  { id: "soft", name: "Soft circle", shape: "Round", motion: "Gentle & familiar", tag: "FAVORITE" },
  { id: "draw", name: "The draw", shape: "Square", motion: "A deliberate little stroke" },
  { id: "pop", name: "Perfect pop", shape: "Round", motion: "A satisfying spring" },
  { id: "ripple", name: "Ripple effect", shape: "Round", motion: "Progress that radiates" },
  { id: "snap", name: "Clean snap", shape: "Square", motion: "Crisp. Clear. Complete." },
  { id: "spark", name: "Little celebration", shape: "Square", motion: "Every win deserves a spark", tag: "PLAYFUL" },
];
const initialChecks = Object.fromEntries(styles.map(s => [s.id, [false, false, true]])) as Record<CheckStyle, boolean[]>;

function Index() {
  const [filter, setFilter] = useState("All styles");
  const [motion, setMotion] = useState(true);
  const [checks, setChecks] = useState(initialChecks);
  const [selected, setSelected] = useState<CheckStyle>("soft");
  const [tasks, setTasks] = useState([false, false, true]);
  const [replay, setReplay] = useState(0);
  const toggle = (id: CheckStyle, index: number) => setChecks(prev => ({ ...prev, [id]: prev[id].map((v, i) => i === index ? !v : v) }));
  const selectedStyle = styles.find(s => s.id === selected);
  return (
    <div className={cn("studio", !motion && "motion-off")}>
      <header className="site-header">
        <a href="/" className="wordmark"><span className="brand-icon"><Check size={20} strokeWidth={3} /></span>done<span className="wordmark-dot">.</span></a>
        <span className="header-divider" /><span className="header-label">INTERACTION LAB</span>
        <span className="edition"><span /> A collection of small details</span>
        <Button variant="ghost" size="icon" asChild><a href="#playground" aria-label="Go to playground" title="Go to playground"><ArrowDown /></a></Button>
      </header>
      <main className="main-content">
        <section className="intro">
          <div className="eyebrow"><span /> MADE FOR MOMENTUM</div>
          <div className="intro-line"><div><h1>Checkmark studio<span>.</span></h1><p>Small marks. A good feeling. One task at a time.</p></div><span className="collection-stamp"><FlaskConical size={18} /> COLLECTION 001 <span>/</span> 06 STYLES</span></div>
        </section>
        <div className="collection-toolbar">
          <div className="filter-tabs" aria-label="Checkmark shapes">{["All styles", "Round", "Square"].map(item => <Button key={item} variant="ghost" className={cn("filter-tab", filter === item && "active")} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item === "Round" ? <Circle /> : item === "Square" ? <Square /> : null}{item}{item === "All styles" && <span className="count">6</span>}</Button>)}</div>
          <div className="toolbar-actions"><label className="motion-label" htmlFor="motion"><span className="motion-desktop">Animations</span><Switch id="motion" checked={motion} onCheckedChange={setMotion} aria-label="Animations" /></label><span className="toolbar-divider" /><Button variant="ghost" className="replay-button" onClick={() => setReplay(v => v + 1)}><RotateCcw /> Replay<span className="motion-desktop"> all</span></Button></div>
        </div>
        <section className="style-grid" aria-label="Checkmark collection">
          {styles.filter(s => filter === "All styles" || s.shape === filter).map(s => <article key={s.id} className={cn("style-card", `palette-${s.id}`, selected === s.id && "selected-card")}>
            <div className="card-topline"><span className="style-number">0{styles.indexOf(s) + 1}</span>{s.tag && <span className="style-tag">{s.tag === "FAVORITE" && <Sparkles size={10} />}{s.tag}</span>}<span className="shape-label">{s.shape}</span></div>
            <div className="state-demos" key={replay}>{["Default", "Hover", "Checked"].map((state, i) => <div className="state-demo" key={state}><AnimatedCheck style={s.id} checked={checks[s.id][i] ?? false} onChange={() => toggle(s.id, i)} label={`${s.name} ${state}`} large preview={i === 1} /><span>{state}</span></div>)}</div>
            <div className="sample-task"><AnimatedCheck style={s.id} checked={checks[s.id][0] ?? false} onChange={() => toggle(s.id, 0)} label={`${s.name}: Make a little progress`} /><span className={checks[s.id][0] ? "task-completed" : ""}>Make a little progress</span><span className="task-dot" /></div>
            <div className="card-bottom"><div><h2>{s.name}</h2><p>{s.motion}</p></div><Button variant="ghost" size="icon" className="select-style" aria-label={`Use ${s.name}`} title={`Use ${s.name}`} aria-pressed={selected === s.id} onClick={() => setSelected(s.id)}>{selected === s.id ? <Check /> : <ArrowUpRight />}</Button></div>
          </article>)}
        </section>
        <section className="playground" id="playground">
          <div className="playground-heading"><span className="eyebrow">IN THE EVERYDAY</span><h2>A little progress<br />looks good on you.</h2><div className="current-style"><span className={cn("color-dot", `palette-${selected}`)} />{selectedStyle?.name}<ChevronDown size={14} /><select aria-label="Playground checkmark style" value={selected} onChange={e => setSelected(e.target.value as CheckStyle)}>{styles.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div></div>
          <div className="task-list"><div className="task-list-header"><h3>Today</h3><span>{tasks.filter(Boolean).length} of 3 completed</span></div>{["Plan the week ahead", "Make time for the important things", "Celebrate a small win"].map((task, i) => <div className={cn("live-task", tasks[i] && "done-task")} key={task}><AnimatedCheck style={selected} checked={tasks[i] ?? false} onChange={() => setTasks(prev => prev.map((v, j) => i === j ? !v : v))} label={task} /><span>{task}</span>{i === 0 && <span className="today-tag">Today</span>}</div>)}<div className="progress-track"><div className={`progress-${tasks.filter(Boolean).length}`} /></div></div>
        </section>
        <footer><span><span className="footer-brand">done.</span> Thoughtfully checked.</span><span>SMALL DETAILS, BETTER DAYS <span className="footer-spark">✳</span></span></footer>
      </main>
    </div>
  );
}
