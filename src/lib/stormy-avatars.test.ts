import { describe, expect, it, vi } from "vitest";
vi.mock("@/assets/buddy-storm.png", () => ({ default: "classic.png" }));
import { avatarArt, resolveAvatarId, STORMY_AVATARS } from "./stormy-avatars";

describe("stormy avatar choice", () => {
  it("user choice overrides company default", () => expect(resolveAvatarId("tornado", "superhero")).toBe("tornado"));
  it("company default applies when user has no choice", () => expect(resolveAvatarId(null, "superhero")).toBe("superhero"));
  it("falls back to classic for unknown values", () => expect(resolveAvatarId("bogus", undefined)).toBe("classic"));
  it("every look has its own artwork", () => expect(STORMY_AVATARS.every((a) => a.art && (a.id === "classic" || avatarArt(a.id) !== "classic.png"))).toBe(true));
  it("offers exactly the five Stormy looks", () => expect(STORMY_AVATARS.map((a) => a.id)).toEqual(["classic", "tornado", "superhero", "lightning", "vortex"]));
});
