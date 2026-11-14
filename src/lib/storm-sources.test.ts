import { describe, expect, it } from "vitest";
import { convectiveDay, reportObservedAt, filterOfficialReports, filterOfficialAlerts } from "./storm-sources";
import type { StormReport, WeatherAlert } from "./noaa";

describe("official storm sources", () => {
  it("keeps Oklahoma evening reports in the November 5 convective day", () => {
    expect(convectiveDay("today", new Date("2026-11-06T01:38:00Z"))).toBe("2026-11-05");
    expect(reportObservedAt("0138", "2026-11-05")).toBe("2026-11-06T01:38:00.000Z");
  });
  it("rolls over at noon UTC and rejects invalid observed times", () => {
    expect(convectiveDay("today", new Date("2026-11-06T12:00:00Z"))).toBe("2026-11-06");
    expect(reportObservedAt("2561", "2026-11-05")).toBeNull();
  });
  it("filters report geography, hazard and hail size", () => {
    const rows = [{ state: "OK", kind: "hail", magnitude: "175" }, { state: "TX", kind: "hail", magnitude: "250" }, { state: "OK", kind: "wind", magnitude: "60" }] as StormReport[];
    expect(filterOfficialReports(rows, "OK", { hail: true, wind: false, tornado: false }, 1.5)).toEqual([rows[0]]);
    expect(filterOfficialReports(rows, "OK", { hail: true, wind: false, tornado: false }, 2)).toEqual([]);
  });
  it("filters NWS alerts by official state codes, hazard and actual expiry", () => {
    const rows = [{ event: "Tornado Warning", states: ["OK"], expires: "2026-11-14T19:00:00Z" }, { event: "Severe Thunderstorm Warning", states: ["TX"], expires: "2026-11-14T18:00:00Z" }] as WeatherAlert[];
    const now = Date.parse("2026-11-14T18:30:00Z");
    expect(filterOfficialAlerts(rows, "OK", { hail: true, wind: true, tornado: true }, now)).toEqual([rows[0]]);
    expect(filterOfficialAlerts(rows, "TX", { hail: true, wind: true, tornado: true }, now)).toEqual([]);
    expect(filterOfficialAlerts(rows, "OK", { hail: true, wind: true, tornado: false }, now)).toEqual([]);
  });
});
import { freshTiles, isLiveStale } from "./hail.functions";
describe("live radar freshness", () => {
  const now = Date.parse("2026-11-10T17:30:00Z");
  it("accepts radar updated 4 minutes ago", () => { expect(isLiveStale("2026-11-10T17:26:00Z", now)).toBe(false); });
  it("rejects radar older than 90 minutes", () => { expect(isLiveStale("2026-11-10T15:59:00Z", now)).toBe(true); });
  it("rejects missing timestamps", () => { expect(isLiveStale(null, now)).toBe(true); });
});

describe("per-tile live radar freshness", () => {
  const now = Date.parse("2026-11-10T17:30:00Z");
  it("drops an old tile even when another tile is fresh", () => {
    const r = freshTiles([{ id: "fresh", valid_at: "2026-11-10T17:25:00Z" }, { id: "old", valid_at: "2026-11-10T12:00:00Z" }], now);
    expect(r.fresh.map((t) => t.id)).toEqual(["fresh"]);
    expect(r.staleCount).toBe(1);
    expect(r.validAt).toBe("2026-11-10T17:25:00Z");
    expect(r.lastValidAt).toBe("2026-11-10T17:25:00Z");
  });
  it("drops missing and future timestamps", () => {
    const r = freshTiles([{ id: "none", valid_at: null }, { id: "future", valid_at: "2026-11-10T18:30:00Z" }, { id: "bad", valid_at: "nope" }], now);
    expect(r.fresh).toEqual([]);
    expect(r.validAt).toBeNull();
  });
});
