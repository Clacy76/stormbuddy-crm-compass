import { describe, expect, it } from "vitest";
import { buildGmailRaw, buildGraphMessage, canChangeSharing, encodeHeader, GOOGLE_APP_USER_CALLBACK, involvesAddress, mailConnectError, validateOutgoing, MAX_ATTACHMENT_BYTES } from "./mail-format";

const dec = (raw: string) => new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

describe("mail format", () => {
  it("rejects missing or invalid recipients", () => {
    expect(() => validateOutgoing({ to: [], subject: "Hi", text: "" })).toThrow(/recipient/);
    expect(() => validateOutgoing({ to: ["nope"], subject: "Hi", text: "" })).toThrow(/valid email/);
  });
  it("rejects attachments over 10 MB total", () => {
    const big = "A".repeat(Math.ceil((MAX_ATTACHMENT_BYTES + 10) * 4 / 3));
    expect(() => validateOutgoing({ to: ["a@b.co"], subject: "Hi", text: "", attachments: [{ name: "x", type: "", base64: big }] })).toThrow(/10 MB/);
  });
  it("strips header injection from subject", () => {
    expect(validateOutgoing({ to: ["a@b.co"], subject: "Hi\r\nBcc: x@y.z", text: "" }).subject).toBe("Hi Bcc: x@y.z");
  });
  it("encodes non-ASCII subjects per RFC 2047", () => {
    expect(encodeHeader("Techo nuevo ✓")).toMatch(/^=\?UTF-8\?B\?/);
    expect(encodeHeader("Plain")).toBe("Plain");
  });
  it("builds Gmail multipart with attachment and reply headers", () => {
    const out = dec(buildGmailRaw({ to: ["a@b.co"], subject: "Quote", text: "See attached", signature: "Curtis", attachments: [{ name: "quote.pdf", type: "application/pdf", base64: "JVBERi0=" }], inReplyTo: "<m1@x>" }, "BND"));
    expect(out).toContain('multipart/mixed; boundary="BND"');
    expect(out).toContain('filename="quote.pdf"');
    expect(out).toContain("In-Reply-To: <m1@x>");
    expect(out).toContain("--BND--");
  });
  it("builds Graph payload with signature and attachment", () => {
    const g = buildGraphMessage({ to: ["a@b.co"], subject: "S", text: "Body", signature: "Sig", attachments: [{ name: "a.png", type: "image/png", base64: "AA==" }] });
    expect(g.message.body.content).toBe("Body\n\n-- \nSig");
    expect(g.message.attachments[0]?.contentBytes).toBe("AA==");
  });
  it("matches customer address in from/to only", () => {
    expect(involvesAddress({ from_addr: "Jane <JANE@x.com>", to_addrs: "me@y.com" }, "jane@x.com")).toBe(true);
    expect(involvesAddress({ from_addr: "other@x.com", to_addrs: "me@y.com" }, "jane@x.com")).toBe(false);
  });
  it("only owner can share, and sharing needs a lead", () => {
    expect(canChangeSharing({ user_id: "u1" }, "u2", true, "L1")).toBe(false);
    expect(canChangeSharing({ user_id: "u1" }, "u1", true, null)).toBe(false);
    expect(canChangeSharing({ user_id: "u1" }, "u1", true, "L1")).toBe(true);
  });
});
