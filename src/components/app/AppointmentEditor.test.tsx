import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppointmentEditor } from "./AppointmentEditor";
import { createAppointment } from "@/lib/appointments";
import type { Lead } from "@/lib/demo-data";

const qaLead = (id: string): Lead => ({
  id,
  name: "QA Duplicate Name",
  address: `${id} Fixture Street, Testville TX 75000`,
  source: "Isolated QA",
  status: "Inspection",
  value: 0,
  rep: `Rep ${id}`,
  created: "2026-11-25",
  phone: `555-${id}`,
});

describe("AppointmentEditor lead association", () => {
  it("opens a direct inspection with the exact client and saves its lead ID", async () => {
    const onSave = vi.fn();
    render(<AppointmentEditor event={createAppointment({ id: "QA-E-1", lead: qaLead("QA-L-1"), date: "2026-11-26" })} leads={[qaLead("QA-L-1"), qaLead("QA-L-2")]} open isNew onOpenChange={vi.fn()} onSave={onSave} />);
    expect(screen.getByLabelText("Client or lead")).toHaveValue("QA-L-1");
    expect(screen.getByLabelText("Appointment type")).toHaveValue("Inspection");
    expect(screen.getByText("Appointment for QA Duplicate Name")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save appointment" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ leadId: "QA-L-1", address: "QA-L-1 Fixture Street, Testville TX 75000" })));
  });

  it("requires an explicit global choice between same-name leads and resets rapid selections", async () => {
    const onSave = vi.fn();
    render(<AppointmentEditor event={createAppointment({ id: "QA-E-2", date: "2026-11-26" })} leads={[qaLead("QA-L-1"), qaLead("QA-L-2")]} open isNew onOpenChange={vi.fn()} onSave={onSave} />);
    expect(screen.getByRole("button", { name: "Save appointment" })).toBeDisabled();
    const picker = screen.getByLabelText("Client or lead");
    fireEvent.change(picker, { target: { value: "QA-L-1" } });
    fireEvent.change(picker, { target: { value: "QA-L-2" } });
    expect(screen.getByText("QA-L-2 Fixture Street, Testville TX 75000")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save appointment" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ leadId: "QA-L-2", address: "QA-L-2 Fixture Street, Testville TX 75000", phone: "555-QA-L-2" })));
    expect(onSave.mock.calls[0]![0].leadId).not.toBe("QA-L-1");
  });
});
