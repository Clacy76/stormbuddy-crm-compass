import { describe, it, expect } from "vitest";
import { resolveVoice, resolveLanguage, languageInstruction } from "./stormy-voice";
describe("stormy voice", () => {
  it("rejects unknown voices", () => { expect(resolveVoice("evil")).toBe("marin"); expect(resolveVoice("cedar")).toBe("cedar"); });
  it("defaults to English", () => { expect(resolveLanguage(undefined)).toBe("en"); expect(languageInstruction("en")).toBe(""); });
  it("Spanish adds an instruction", () => { expect(languageInstruction("es")).toMatch(/Spanish/); });
});
