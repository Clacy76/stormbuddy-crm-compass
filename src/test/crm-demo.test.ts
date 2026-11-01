import { describe, expect, it } from "vitest";
import { addClientMessage, clientProperties, enrollHarborClient } from "@/lib/crm-demo";
describe("CRM demo client flows", () => {
  it("connects only the selected HarborShield client and enables roof monitoring", () => {
    const next = enrollHarborClient(clientProperties, "L-1042");
    expect(next.find(c => c.id === "L-1042")?.harbor).toBe("Connected (demo)");
    expect(next.find(c => c.id === "L-1042")?.monitored).toBe(true);
    expect(next.find(c => c.id === "L-1040")?.harbor).toBe("Not connected");
    expect(clientProperties.find(c => c.id === "L-1042")?.harbor).toBe("Not connected");
  });
  it("keeps direct client messages in their own conversation", () => {
    const next = addClientMessage({ b: [{ id: "1", sender: "client", text: "Hello" }] }, "a", " Inspection Tuesday ", "2");
    expect(next["a"]).toEqual([{ id: "2", sender: "roofer", text: "Inspection Tuesday" }]);
    expect(next["b"]).toEqual([{ id: "1", sender: "client", text: "Hello" }]);
  });
  it("does not create empty client messages", () => {
    expect(addClientMessage({}, "a", "  ", "2")).toEqual({});
  });
});