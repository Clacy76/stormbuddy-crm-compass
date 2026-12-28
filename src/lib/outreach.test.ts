import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import { permsFor, canSeePage, ALL_ROLES } from "./permissions";
import { dashboardNavigationFor } from "./dashboard-navigation";
import { contentWarnings } from "./stormy-marketing";
import { qrMatrix } from "./outreach-render";
import { BLANK, DEMO_QR_TARGET, QR_RATIO, SIZES, TEMPLATES, applyTemplate, areaName, artworkFileError, dragElement, estimateCost, newMailer, outreachLink, parseOutreachSearch, readStore, storeKey, suggestCopy, templateFor, territoryFromSearch, validateMailer, writeStore, type Measure, type OutreachDraft } from "./outreach";

const measure: Measure = (line, size, e) => line.length * (size / 72) * (e.weight === 900 ? 0.56 : 0.51);
const draft = (mailer = newMailer("Acme Roofing")): OutreachDraft => ({ id: "d1", name: "Spring", status: "needs_review", updatedAt: "2026-12-28T00:00:00.000Z", territory: null, quantity: "1000", checks: [], mailer });
const memory = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe("Proactive Outreach", () => {
  it("adds 1,000 × ($0.75 + $0.10) to exactly $850 and blocks zero or invalid quantities", () => {
    expect(estimateCost("1000")).toEqual({ ok: true, quantity: 1000, totalCents: 85_000 });
    expect(estimateCost("3")).toMatchObject({ totalCents: 255 });
    for (const bad of ["0", "", "-5", "1.5", "1e3", "abc", "250001"]) expect(estimateCost(bad).ok).toBe(false);
  });

  it("offers six layouts that all pass the print checks at both sizes", () => {
    expect(TEMPLATES).toHaveLength(6);
    for (const t of [...TEMPLATES, BLANK]) for (const size of ["4x6", "6x9"] as const) {
      const m = { ...applyTemplate(newMailer("North Texas Roofing Co."), t.id), size };
      expect({ t: t.id, size, blocks: validateMailer(m, measure).filter((i) => i.level === "block") }).toEqual({ t: t.id, size, blocks: [] });
      expect(new Set(m.elements.map((e) => e.id)).size).toBe(m.elements.length);
    }
    expect(SIZES["4x6"].w / SIZES["4x6"].h).toBe(SIZES["6x9"].w / SIZES["6x9"].h);
  });

  it("blocks overflowing wording, trim-edge text, a covered or tiny QR and the mailing panel", () => {
    const m = newMailer("Acme"), blocks = (x: typeof m) => validateMailer(x, measure).filter((i) => i.level === "block").map((i) => i.message).join(" ");
    expect(blocks({ ...m, copy: { ...m.copy, headline: "Unbelievably long headline words ".repeat(12) } })).toContain("does not fit");
    const move = (id: string, p: object) => ({ ...m, elements: m.elements.map((e) => (e.id === id ? { ...e, ...p } : e)) });
    expect(blocks(move("headline", { x: 0 }))).toContain("trim safety margin");
    expect(blocks(move("qr", { w: 0.45, h: 0.5 }))).toContain("at least 0.8 in");
    expect(blocks(move("body", { x: 3 }))).toContain("reserved mailing panel");
    expect(blocks({ ...m, elements: [...m.elements, { id: "x", side: "front", type: "shape", x: 5, y: 3, w: 0.5, h: 0.5 }] })).toContain("covering the QR");
  });

  it("keeps the QR in proportion and every piece on the card while dragging", () => {
    const qr = newMailer("Acme").elements.find((e) => e.type === "qr")!;
    const big = dragElement({ ...qr, x: 1, y: 1 }, "resize", 9, 0);
    expect(big.h / big.w).toBeCloseTo(QR_RATIO, 2); expect(big.y + big.h).toBeLessThanOrEqual(4.001);
    expect(dragElement(qr, "move", 50, -50)).toMatchObject({ x: 6 - qr.w, y: 0 });
  });

  it("draws a demo QR that decodes to a reserved address that cannot resolve", () => {
    const q = qrMatrix(DEMO_QR_TARGET), k = 6, side = q.total * k, px = new Uint8ClampedArray(side * side * 4).fill(255);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const mx = Math.floor(x / k) - 4, my = Math.floor(y / k) - 4; if (mx >= 0 && my >= 0 && mx < q.size && my < q.size && q.dark(mx, my)) px.set([0, 0, 0], (y * side + x) * 4); }
    expect(jsQR(px, side, side)?.data).toBe(DEMO_QR_TARGET);
    expect(new URL(DEMO_QR_TARGET).hostname.endsWith(".invalid")).toBe(true); expect(new URL(DEMO_QR_TARGET).search).toBe("");
  });

  it("keeps drafts apart by company and person, even when a key is copied", () => {
    const s = memory(); expect(writeStore(s, "company-a", "user-1", { working: null, drafts: [draft()] })).toBe(true);
    expect(readStore(s, "company-a", "user-1").drafts).toHaveLength(1);
    expect(readStore(s, "company-b", "user-1").drafts).toEqual([]); expect(readStore(s, "company-a", "user-2").drafts).toEqual([]);
    s.m.set(storeKey("company-b", "user-1"), s.m.get(storeKey("company-a", "user-1"))!);
    expect(readStore(s, "company-b", "user-1").drafts).toEqual([]);
    s.m.set(storeKey("company-a", "user-1"), "{broken"); expect(readStore(s, "company-a", "user-1")).toEqual({ working: null, drafts: [] });
    expect(writeStore({ setItem: () => { throw new Error("full"); } }, "a", "b", { working: null, drafts: [] })).toBe(false);
  });

  it("opens only for the owner and roles allowed to edit campaigns, right after First on the Door", () => {
    const path = "/dashboard/proactive-outreach";
    expect(ALL_ROLES.filter((r) => canSeePage(path, permsFor(r, [])))).toEqual(["owner", "sales_manager"]);
    expect(canSeePage(path, permsFor("office", [{ role: "office", area: "campaigns", action: "edit", scope: "company" }]))).toBe(true);
    const field = dashboardNavigationFor("owner", permsFor("owner", [])).groups.find((g) => g.label === "Field")!.items.map((i) => i.label);
    expect(field).toEqual(["Storm Intelligence & Canvassing", "First on the Door", "Proactive Outreach", "Measurements", "Buddy Build"]);
  });

  it("carries a Where to Knock area across and rejects bad coordinates", () => {
    const link = outreachLink({ place: "Coppell, TX 75019", lat: 32.95, lng: -97 }, "knock");
    expect(territoryFromSearch(parseOutreachSearch({ ...link }))).toEqual({ place: "Coppell, TX 75019", lat: 32.95, lng: -97, miles: 1, source: "knock" });
    expect(territoryFromSearch(parseOutreachSearch({ lat: "900", lng: "x", place: "Nowhere" }))).toBeNull();
  });

  it("suggests wording by rule without storm or damage claims or street addresses", () => {
    expect(areaName("123 Main St, Coppell, TX 75019")).toBe("Coppell"); expect(areaName("123 Main St")).toBe("");
    const s = suggestCopy("Create a commercial flat roof card", "9 Elm Rd, Coppell, TX 75019");
    expect(s.template).toBe("commercial"); expect(s.copy.body).toContain("Coppell"); expect(JSON.stringify(s.copy)).not.toContain("Elm");
    expect(suggestCopy("something else", null)).toMatchObject({ template: "inspection", matched: false });
    for (const t of TEMPLATES) expect(contentWarnings(Object.values(t.copy).join("\n"), "")).toEqual([]);
  });

  it("keeps edited wording and brand when the layout changes", () => {
    const m = newMailer("Acme", { phone: "555-0100" }); const next = applyTemplate({ ...m, copy: { ...m.copy, headline: "Mine" } }, "seasonal");
    expect(next.copy.headline).toBe("Mine"); expect(next.copy.cta).toBe(templateFor("seasonal").copy.cta); expect(next.brand.phone).toBe("555-0100");
    const s = suggestCopy("commercial", "Coppell, TX"), asked = { ...applyTemplate(m, s.template), copy: s.copy, base: s.copy };
    expect(applyTemplate(asked, "inspection").copy).toEqual(templateFor("inspection").copy);
  });

  it("accepts only PNG or JPEG artwork up to 10 MB", () => {
    expect(artworkFileError({ type: "image/png", size: 100 })).toBeNull(); expect(artworkFileError({ type: "image/jpeg", size: 100 })).toBeNull();
    for (const f of [{ type: "image/svg+xml", size: 100 }, { type: "application/pdf", size: 100 }, { type: "image/png", size: 0 }, { type: "image/png", size: 11 * 1024 * 1024 }]) expect(artworkFileError(f)).toBeTruthy();
  });
});
