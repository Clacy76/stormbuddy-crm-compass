import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LeadIdentityActions } from "./LeadIdentityActions";

const props = () => ({ name: "QA Misspelled", address: "QA Fixture Street", canEdit: true, canDelete: true, onSaveName: vi.fn().mockResolvedValue(true), onDelete: vi.fn().mockResolvedValue(true) });

describe("lead name and deletion actions", () => {
  it("saves a corrected name, trimmed, only after explicit submission", async () => {
    const p = props();
    render(<LeadIdentityActions {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit name" }));
    fireEvent.change(screen.getByLabelText("Customer name"), { target: { value: "  QA Corrected  " } });
    expect(p.onSaveName).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    await waitFor(() => expect(p.onSaveName).toHaveBeenCalledExactlyOnceWith("QA Corrected"));
  });
  it("does not save blank names", () => {
    const p = props();
    render(<LeadIdentityActions {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit name" }));
    fireEvent.change(screen.getByLabelText("Customer name"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    expect(p.onSaveName).not.toHaveBeenCalled();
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
    p.onSaveName.mockResolvedValue(false);
    render(<LeadIdentityActions {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit name" }));
    fireEvent.change(screen.getByLabelText("Customer name"), { target: { value: "QA Corrected" } });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Customer name")).toHaveValue("QA Corrected");
  });
  it("does not offer writes without the existing permissions", () => {
    const p = props();
    render(<LeadIdentityActions {...p} canEdit={false} canDelete={false} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(p.onDelete).not.toHaveBeenCalled();
    expect(p.onSaveName).not.toHaveBeenCalled();
  });
});