import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LeadIdentityActions } from "./LeadIdentityActions";

const props = () => ({ name: "QA Misspelled", address: "QA Fixture Street", canEdit: true, canDelete: true, onSaveContact: vi.fn().mockResolvedValue(true), onDelete: vi.fn().mockResolvedValue(true) });

describe("lead contact and deletion actions", () => {
  it("saves a corrected name, trimmed, only after explicit submission", async () => {
    const p = props();
    render(<LeadIdentityActions {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit contact" }));
    fireEvent.change(screen.getByLabelText("Customer name"), { target: { value: "  QA Corrected  " } });
    expect(p.onSaveContact).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save contact" }));
    await waitFor(() => expect(p.onSaveContact).toHaveBeenCalledExactlyOnceWith({ name: "QA Corrected", address: "QA Fixture Street", phone: "", email: "" }));
  });
  it("saves name, address, phone and email together without blur writes", async () => {
    const p = props();
    render(<LeadIdentityActions {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit contact" }));
    for (const [label, value] of [["Customer name", "QA Resident"], ["Address", "  123 Test St, Dallas TX 75201  "], ["Phone", " 5551234567 "], ["Email", " qa@example.test "]]) {
      if (!label || !value) throw new Error("Missing test field");
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
      fireEvent.blur(screen.getByLabelText(label));
    }
    expect(p.onSaveContact).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save contact" }));
    await waitFor(() => expect(p.onSaveContact).toHaveBeenCalledExactlyOnceWith({ name: "QA Resident", address: "123 Test St, Dallas TX 75201", phone: "5551234567", email: "qa@example.test" }));
  });
  it("does not save blank names", () => {
    const p = props();
    render(<LeadIdentityActions {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit contact" }));
    fireEvent.change(screen.getByLabelText("Customer name"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save contact" }));
    expect(p.onSaveContact).not.toHaveBeenCalled();
  });
  it("cancels deletion without a write and requires confirmation", async () => {
    const p = props();
    render(<LeadIdentityActions {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete lead" }));
    expect(p.onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(p.onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete lead" }));
    fireEvent.click(screen.getByRole("dialog").querySelector('button[type="submit"]') as HTMLButtonElement);
    await waitFor(() => expect(p.onDelete).toHaveBeenCalledTimes(1));
  });
  it("retains the edit when persistence fails", async () => {
    const p = props();
    p.onSaveContact.mockResolvedValue(false);
    render(<LeadIdentityActions {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit contact" }));
    fireEvent.change(screen.getByLabelText("Customer name"), { target: { value: "QA Corrected" } });
    fireEvent.click(screen.getByRole("button", { name: "Save contact" }));
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Customer name")).toHaveValue("QA Corrected");
  });
  it("does not offer writes without the existing permissions", () => {
    const p = props();
    render(<LeadIdentityActions {...p} canEdit={false} canDelete={false} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(p.onDelete).not.toHaveBeenCalled();
    expect(p.onSaveContact).not.toHaveBeenCalled();
  });
});