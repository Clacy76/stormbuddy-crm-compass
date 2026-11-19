import { describe, expect, it } from "vitest";
import { historySummary, parseLsrHistory } from "./storm-history";

const csv = `VALID,VALID2,LAT,LON,MAG,WFO,TYPECODE,TYPETEXT,CITY,COUNTY,STATE,SOURCE,REMARK,UGC,UGCNAME,QUALIFIER
202506011200,2025/06/01 12:00,39.74,-104.99,1.75,BOU,H,HAIL,Denver,Denver,CO,Public,"big, hail",X,Y,M
202407011200,2024/07/01 12:00,39.75,-104.98,2.50,BOU,H,HAIL,Denver,Denver,CO,Public,,X,Y,M
202507011200,2025/07/01 12:00,39.74,-104.99,60,BOU,G,TSTM WND GST,Denver,Denver,CO,Public,,X,Y,M
202508011200,2025/08/01 12:00,40.50,-104.99,3.00,BOU,H,HAIL,Far,Weld,CO,Public,,X,Y,M
202509011200,2025/09/01 12:00,39.74,-104.99,0,BOU,S,SNOW,Denver,Denver,CO,Public,,X,Y,M`;

describe("storm history", () => {
  it("uses the same noon-to-noon UTC convective day as MRMS without fixed-offset DST errors", async () => {
    const { stormDay } = await import("./storm-history");
    expect(stormDay("2025/07/01 11:59")).toBe("2025-06-30 11:59");
    expect(stormDay("2025/07/01 12:00")).toBe("2025-07-01 12:00");
    expect(stormDay("2025/01/01 11:59")).toBe("2024-12-31 11:59");
  });
  it("rejects blank and out-of-range report coordinates", () => {
    const invalid = `${csv}\n202501011200,2025/01/01 12:00,999,-104.99,1.75,BOU,H,HAIL,Bad,Denver,CO,Public,,X,Y,M\n202501011200,2025/01/01 12:00,,-104.99,1.75,BOU,H,HAIL,Blank,Denver,CO,Public,,X,Y,M`;
    const places = parseLsrHistory(invalid, 39.74, -104.99).map((event) => event.place);
    expect(places).not.toContain("Bad, Denver Co., CO");
    expect(places).not.toContain("Blank, Denver Co., CO");
  });
  it("keeps hail, wind and tornado within 10 miles, newest first", () => {
    const ev = parseLsrHistory(csv, 39.74, -104.99);
    expect(ev.map((e) => e.kind)).toEqual(["wind", "hail", "hail"]);
  });
  it("summarises hail count and biggest size", () => {
    const s = historySummary(parseLsrHistory(csv, 39.74, -104.99));
    expect(s.hailCount).toBe(2);
    expect(s.biggestHail).toBe(2.5);
    expect(s.lastHail).toBe("2025-06-01 12:00");
  });
});

describe("history table", () => {
  it("puts each day's largest hail in the 0.5/1/3/10 mile bands", async () => {
    const { historyTable } = await import("./storm-history");
    const rows = historyTable([
      { date: "2025-06-01 12:00", kind: "hail", size: 1, miles: 0.2, place: "" },
      { date: "2025-06-01 13:00", kind: "hail", size: 2, miles: 2.5, place: "" },
      { date: "2025-06-01 14:00", kind: "wind", size: 60, miles: 4, place: "" },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.hail).toEqual([1, 1, 2, 2]);
    expect(rows[0]!.wind).toBe(60);
  });
});

describe("impact dates", () => {
  it("snaps radar sizes down to standard hail sizes", async () => {
    const { snapHail } = await import("./storm-history");
    expect(snapHail(0.55)).toBe(0.5);
    expect(snapHail(0.8)).toBe(0.75);
    expect(snapHail(1.1)).toBe(1);
    expect(snapHail(2.2)).toBe(2);
    expect(snapHail(1.75)).toBe(1.75);
    expect(snapHail(0.4)).toBeNull();
  });
  it("lists a day as an impact date only when hail fell within 3 miles", async () => {
    const { historyTable, splitImpactRows } = await import("./storm-history");
    const { impact, nearby } = splitImpactRows(historyTable([
      { date: "2025-03-25 12:00", kind: "hail", size: 1.2, miles: 2.8, place: "" },
      { date: "2025-08-03 12:00", kind: "hail", size: 0.9, miles: 7, place: "" },
      { date: "2025-07-01 12:00", kind: "wind", size: 60, miles: 4, place: "" },
    ]));
    expect(impact.map((r) => r.day)).toEqual(["2025-03-25"]);
    expect(impact[0]!.hail[2]).toBe(1);
    expect(nearby.map((r) => r.day)).toEqual(["2025-08-03", "2025-07-01"]);
  });
});
