import { describe, expect, it } from "vitest";
import { paymentsConfiguration } from "./stripe";

describe("payments configuration", () => {
  it("distinguishes sandbox and live publishable keys", () => {
    expect(paymentsConfiguration("pk_test_example")).toBe("sandbox");
    expect(paymentsConfiguration("pk_live_example")).toBe("live");
  });
  it("does not treat an arbitrary token or missing key as payable", () => {
    expect(paymentsConfiguration("some-token")).toBe("invalid");
    expect(paymentsConfiguration(undefined)).toBe("unconfigured");
    expect(paymentsConfiguration("")).toBe("unconfigured");
  });
});
