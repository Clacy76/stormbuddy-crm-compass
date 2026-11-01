import { describe, expect, it } from "vitest";
import { historySummary, parseLsrHistory } from "./storm-history";

const csv = `VALID,VALID2,LAT,LON,MAG,WFO,TYPECODE,TYPETEXT,CITY,COUNTY,STATE,SOURCE,REMARK,UGC,UGCNAME,QUALIFIER
202506011200,2025/06/01 12:00,39.74,-104.99,1.75,BOU,H,HAIL,Denver,Denver,CO,Public,"big, hail",X,Y,M
202407011200,2024/07/01 12:00,39.75,-104.98,2.50,BOU,H,HAIL,Denver,Denver,CO,Public,,X,Y,M
202507011200,2025/07/01 12:00,39.74,-104.99,60,BOU,G,TSTM WND GST,Denver,Denver,CO,Public,,X,Y,M
202508011200,2025/08/01 12:00,40.50,-104.99,3.00,BOU,H,HAIL,Far,Weld,CO,Public,,X,Y,M
202509011200,2025/09/01 12:00,39.74,-104.99,0,BOU,S,SNOW,Denver,Denver,CO,Public,,X,Y,M`;

describe("storm history", () => {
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
