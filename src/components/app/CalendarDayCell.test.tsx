import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CalendarDayCell } from "./CalendarDayCell";
import type { CalendarEvent } from "@/lib/crm-demo";

const event: CalendarEvent = {
  id: "QA-EVENT-1",
  leadId: "QA-LEAD-1",
  title: "QA inspection",
  date: "2026-11-26",
  time: "09:00",
  category: "Inspection",
  client: "QA Client",
};

describe("CalendarDayCell", () => {
  it("uses one full-cell native button for blank space and the date number", () => {
    const onAdd = vi.fn();
    const { container } = render(<CalendarDayCell day={26} date="2026-11-26" isToday={false} events={[]} onAdd={onAdd} onEdit={vi.fn()} />);
    const background = screen.getByTestId("calendar-date-2026-11-26");
    expect(background.tagName).toBe("BUTTON");
    expect(background).toHaveClass("absolute", "inset-0");
    fireEvent.click(background);
    fireEvent.click(screen.getByText("26"));
    expect(onAdd).toHaveBeenCalledTimes(2);
    expect(onAdd).toHaveBeenNthCalledWith(1, "2026-11-26");
    expect(onAdd).toHaveBeenNthCalledWith(2, "2026-11-26");
    expect(container.querySelectorAll("button button")).toHaveLength(0);
  });

  it("opens only the event card without also opening scheduling", () => {
    const onAdd = vi.fn();
    const onEdit = vi.fn();
    render(<CalendarDayCell day={26} date="2026-11-26" isToday={false} events={[event]} onAdd={onAdd} onEdit={onEdit} />);
    const card = screen.getByRole("button", { name: "09:00 QA inspection" });
    fireEvent.click(card);
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith(event);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("keeps previous/next-month boundary blanks inert", () => {
    const onAdd = vi.fn();
    render(<CalendarDayCell day={null} date={null} isToday={false} events={[]} onAdd={onAdd} onEdit={vi.fn()} />);
    const boundary = screen.getByTestId("calendar-boundary-cell");
    fireEvent.click(boundary);
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
