import type { CalendarEvent } from "@/lib/crm-demo";

/** One native full-cell button plus sibling event buttons: no nested interactive controls. */
export function CalendarDayCell({
  day,
  date,
  isToday,
  events,
  onAdd,
  onEdit,
}: {
  day: number | null;
  date: string | null;
  isToday: boolean;
  events: CalendarEvent[];
  onAdd: (date: string) => void;
  onEdit: (event: CalendarEvent) => void;
}) {
  if (day === null || date === null) {
    return <div aria-hidden="true" data-testid="calendar-boundary-cell" className="min-h-[100px] border-b border-r border-border bg-muted/10" />;
  }

  return (
    <div className={`relative min-h-[100px] border-b border-r border-border ${isToday ? "bg-primary/5" : ""}`}>
      <button
        type="button"
        data-testid={`calendar-date-${date}`}
        aria-label={`Add event on ${date}`}
        onClick={() => onAdd(date)}
        className="absolute inset-0 flex items-start justify-start rounded-sm p-1 text-left transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="inline-flex h-6 min-w-7 items-center justify-center rounded px-1 text-xs font-medium">{day}</span>
      </button>
      <div className="pointer-events-none relative z-10 mx-1 mt-7 space-y-1">
        {events.map((event) => (
          <button
            type="button"
            key={event.id}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onEdit(event);
            }}
            className="pointer-events-auto block min-h-7 w-full truncate rounded border-l-2 border-primary bg-primary/10 p-1 text-left text-[10px] text-ink-primary transition hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="font-semibold">{event.time}</span> {event.title}
          </button>
        ))}
      </div>
    </div>
  );
}
