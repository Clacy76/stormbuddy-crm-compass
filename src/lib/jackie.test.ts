import { describe, it, expect } from "vitest";
import { twilioSignature, verifyTwilio, mergeFields, canCreateLead, billableSeconds, toE164, xmlEscape, parseAiReply, missingFields } from "./jackie";

describe("jackie", () => {
  it("matches Twilio's documented signature example", async () => {
    const params = { CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" };
    expect(await twilioSignature("12345", "https://mycompany.com/myapp.php?foo=1&bar=2", params)).toBe("0/KCTR6DLpKmkAf8muzZqo1nDgQ=");
  });
  it("rejects missing or wrong signatures", async () => {
    expect(await verifyTwilio("t", "https://x", {}, null)).toBe(false);
    expect(await verifyTwilio("t", "https://x", {}, "bad")).toBe(false);
  });
  it("never erases fields with empty AI output", () => {
    const f = mergeFields({ name: "Dante Williams" }, { name: "", address: "12 Oak St, Dallas TX" });
    expect(f).toEqual({ name: "Dante Williams", address: "12 Oak St, Dallas TX" });
  });
  it("normalizes callback numbers", () => {
    expect(toE164("(469) 809-4509")).toBe("+14698094509");
    expect(toE164("12")).toBeUndefined();
  });
  it("requires name and address before creating a lead", () => {
    expect(canCreateLead({ name: "A" })).toBe(false);
    expect(canCreateLead({ name: "A", address: "1 B St" })).toBe(true);
    expect(missingFields({ name: "A" })).toEqual(["callbackNumber", "address", "reason"]);
  });
  it("bills only completed calls", () => {
    expect(billableSeconds("completed", "61")).toBe(61);
    expect(billableSeconds("no-answer", "30")).toBe(0);
    expect(billableSeconds("busy", "0")).toBe(0);
  });
  it("escapes caller speech in TwiML", () => { expect(xmlEscape("<a&b>")).toBe("&lt;a&amp;b&gt;"); });
  it("rejects unusable AI replies", () => {
    expect(parseAiReply("nope")).toBeNull();
    expect(parseAiReply('{"reply":"Hi","done":true}')?.done).toBe(true);
  });
});
