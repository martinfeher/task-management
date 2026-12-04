import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Repeat, Sofa, Sparkles, Sun, Sunrise } from "lucide-react";
import type { CSSProperties } from "react";

const quick = [
  { icon: Sun, label: "Today", day: "Fri" },
  { icon: Sunrise, label: "Tomorrow", day: "Sat" },
  { icon: Sofa, label: "Weekend", day: "Sat" },
  { icon: CalendarDays, label: "Next week", day: "Mon" },
];

const cells: (number | null)[] = [null, 1, 2, 3, 4, 5, 6, ...Array.from({ length: 25 }, (_, i) => i + 7)];

export function DatePopoverContent() {
  const s = (i: number) => ({ "--i": i }) as CSSProperties;
  return (
    <>
      <div style={s(0)} className="p-2.5">
        <div className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Sparkles className="size-4 text-primary" /> next monday or dd/mm/yyyy
        </div>
      </div>
      <div style={s(1)} className="grid grid-cols-4 border-y border-border py-2">
        {quick.map((q) => (
          <button key={q.label} className="flex flex-col items-center gap-0.5 rounded-lg py-1 text-xs hover:bg-muted">
            <q.icon className="size-4 text-foreground/70" />
            <span className="font-medium">{q.label}</span>
            <span className="text-[10px] text-muted-foreground">{q.day}</span>
          </button>
        ))}
      </div>
      <div style={s(2)} className="px-3 pt-3">
        <div className="mb-2 flex items-center justify-between text-sm font-semibold">
          Dec 2026
          <span className="flex gap-2 text-muted-foreground"><ChevronLeft className="size-4" /><ChevronRight className="size-4" /></span>
        </div>
        <div className="grid grid-cols-7 text-center text-[11px] text-muted-foreground">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className={i > 4 ? "text-primary" : ""}>{d}</span>)}
        </div>
      </div>
      <div style={s(3)} className="grid grid-cols-7 px-3 pb-2 text-center text-xs">
        {cells.map((n, i) => (
          <span key={i} className={`mx-auto my-0.5 grid size-7 place-items-center rounded-full ${n === 4 ? "bg-accent font-semibold" : ""} ${n && n < 4 ? "text-muted-foreground/60" : ""} ${i % 7 > 4 ? "text-primary" : ""}`}>{n}</span>
        ))}
      </div>
      <div style={s(4)} className="space-y-1.5 border-t border-border p-2.5 text-xs">
        <div className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2"><Clock className="size-3.5" /> Add time</div>
        <div className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-muted-foreground"><Repeat className="size-3.5" /> Does not repeat</div>
      </div>
      <div style={s(5)} className="flex items-center justify-between border-t border-border px-3 py-2.5 text-xs">
        <span className="text-primary">No date</span>
        <span className="flex items-center gap-3">
          <span className="text-muted-foreground">Clear</span>
          <span className="flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 font-medium text-primary-foreground"><Check className="size-3.5" /> Done</span>
        </span>
      </div>
    </>
  );
}
