import { describe, expect, it } from "vitest";
import { daysSinceSale, latestSaleDate, payMood } from "./pay-bar";

const TODAY = new Date(2026, 10, 2); // 2 Nov 2026

describe("daysSinceSale", () => {
  it("counts whole days, ignoring the clock", () => {
    expect(daysSinceSale("2026-11-02", TODAY)).toBe(0);
    expect(daysSinceSale("2026-10-26", TODAY)).toBe(7);
    expect(daysSinceSale("2026-10-19", TODAY)).toBe(14);
  });
});

describe("payMood", () => {
  it("is green inside a week of a sale", () => {
    expect(payMood("2026-10-28", TODAY)).toEqual({ mood: "green", days: 5 });
    expect(payMood("2026-10-27", TODAY)).toEqual({ mood: "green", days: 6 });
  });

  it("turns yellow at a week and red at two weeks", () => {
    expect(payMood("2026-10-26", TODAY)).toEqual({ mood: "yellow", days: 7 });
    expect(payMood("2026-10-20", TODAY)).toEqual({ mood: "yellow", days: 13 });
    expect(payMood("2026-10-19", TODAY)).toEqual({ mood: "red", days: 14 });
    expect(payMood("2026-09-01", TODAY)).toEqual({ mood: "red", days: 62 });
  });

  it("is red when no sale is on record", () => {
    expect(payMood(null, TODAY)).toEqual({ mood: "red", days: null });
  });
});

describe("latestSaleDate", () => {
  it("takes the newest sold deal and ignores pending ones", () => {
    const deals = [
      { jobId: "A", rep: "Dana", customer: "x", address: "y", contract: 1, status: "Paid" as const, paidOn: "2026-10-15" },
      { jobId: "B", rep: "Dana", customer: "x", address: "y", contract: 1, status: "Paid" as const, paidOn: "2026-10-25" },
      { jobId: "C", rep: "Dana", customer: "x", address: "y", contract: 1, status: "Pending" as const, paidOn: "2026-11-01" },
    ];
    expect(latestSaleDate(deals)).toBe("2026-10-25");
    expect(latestSaleDate([])).toBeNull();
  });
});

import { daysLeftInMonth, goalKey } from "./pay-bar";
describe("monthly goal countdown", () => {
  it("Nov 2 has 28 days left", () => expect(daysLeftInMonth(new Date(2026, 10, 2))).toBe(28));
  it("last day has 0 left", () => expect(daysLeftInMonth(new Date(2026, 10, 30))).toBe(0));
  it("goal resets each month", () => expect(goalKey(new Date(2026, 10, 2))).toBe("sb-goal-2026-11"));
});
