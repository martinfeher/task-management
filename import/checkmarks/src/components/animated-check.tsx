import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type CheckStyle = "soft" | "draw" | "pop" | "ripple" | "snap" | "spark";

export function AnimatedCheck({ checked, onChange, label, style = "soft", preview = false, large = false }: {
  checked: boolean;
  onChange: () => void;
  label: string;
  style?: CheckStyle;
  preview?: boolean;
  large?: boolean;
}) {
  return (
    <Button variant="ghost" role="checkbox" aria-checked={checked} aria-label={label}
      onClick={onChange} className={cn("check-control", `check-${style}`, checked && "is-checked", preview && "is-preview", large && "check-large")}>
      <span className="check-halo" />
      <span className="check-shape">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 12 4 4 8-8" pathLength="1" /></svg>
      </span>
      <span className="check-particles" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
    </Button>
  );
}