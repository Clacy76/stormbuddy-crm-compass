import { describe, expect, it } from "vitest";
import { greetingLabel, greetingPeriodForHour, nextGreetingBoundary } from "./greeting";

describe("browser-local dashboard greeting", () => {
  it("uses morning before noon", () => {
    expect(greetingPeriodForHour(0)).toBe("morning");
    expect(greetingPeriodForHour(11)).toBe("morning");
  });
  it("uses afternoon from noon through 17:59", () => {
    expect(greetingPeriodForHour(12)).toBe("afternoon");
    expect(greetingPeriodForHour(17)).toBe("afternoon");
  });
  it("uses evening from 18:00 onward", () => {
    expect(greetingPeriodForHour(18)).toBe("evening");
    expect(greetingPeriodForHour(23)).toBe("evening");
  });
  it("rejects invalid hours rather than inventing a period", () => {
    expect(() => greetingPeriodForHour(Number.NaN)).toThrow(RangeError);
    expect(() => greetingPeriodForHour(24)).toThrow(RangeError);
    expect(() => greetingPeriodForHour(-1)).toThrow(RangeError);
  });
  it("schedules the next local boundary", () => {
    expect(nextGreetingBoundary(new Date(2026, 10, 16, 11, 59)).getHours()).toBe(12);
    expect(nextGreetingBoundary(new Date(2026, 10, 16, 17, 59)).getHours()).toBe(18);
    expect(nextGreetingBoundary(new Date(2026, 10, 16, 18, 0)).getHours()).toBe(0);
  });
  it("localizes the greeting without including or changing the company name", () => {
    expect(greetingLabel("afternoon", "en")).toBe("Good afternoon");
    expect(greetingLabel("evening", "es")).toBe("Buenas noches");
  });
});
