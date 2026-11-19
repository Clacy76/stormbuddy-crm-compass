import { describe, expect, it, vi } from "vitest";
import { MAIL_OAUTH_POPUP_FEATURES, openMailOAuthWindow } from "./mail-oauth-window";

describe("mail OAuth window", () => {
  it("opens an unnamed top-level popup instead of reusing a named iframe", () => {
    const popup = { closed: false } as Window;
    const open = vi.fn(() => popup);
    expect(openMailOAuthWindow(open)).toBe(popup);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith("about:blank", "_blank", "popup,width=600,height=720");
  });

  it("retains the opener required by the same-origin one-time-code return", () => {
    expect(MAIL_OAUTH_POPUP_FEATURES).not.toContain("noopener");
    expect(MAIL_OAUTH_POPUP_FEATURES).not.toContain("noreferrer");
  });

  it("returns null so the caller can show the popup-blocked fallback", () => {
    const open = vi.fn(() => null);
    expect(openMailOAuthWindow(open)).toBeNull();
    expect(open).toHaveBeenCalledTimes(1);
  });
});
