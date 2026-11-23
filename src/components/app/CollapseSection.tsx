import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Keep mounted fields and reports intact when a section is folded. */
export function CollapseSection({ title, children, actions, className = "", headingClassName = "", defaultExpanded = true, onExpandedChange }: { title: ReactNode; children: ReactNode; actions?: ReactNode; className?: string; headingClassName?: string; defaultExpanded?: boolean; onExpandedChange?: (expanded: boolean) => void }) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const id = useId();
  return (
    <section className={`min-w-0 ${className}`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 ${headingClassName}`}>
        <Button variant="ghost" size="sm" className="h-auto min-h-9 min-w-0 justify-start whitespace-normal text-left font-display font-bold text-ink" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded((value) => { const next = !value; onExpandedChange?.(next); return next; })}>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
          <span className="min-w-0">{title}</span>
        </Button>
        {actions}
      </div>
      <div id={id} className={expanded ? "" : "hidden print:block"}>{children}</div>
    </section>
  );
}