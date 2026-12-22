import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateDailyPlan, emptyPlanGoals } from "./daily-plan";
import { cleanKnockSettings, knockZones, type KnockZone } from "./knock-zones";
import { buildProspectingPlan, prospectRepDraft, prospectRoster, prospectTeamDraft, resolveProspectDate, PROSPECT_DISCLAIMER, PROSPECT_SOURCE, type ProspectExistingPlan, type ProspectInput, type ProspectRep } from "./stormy-prospecting";
import { loadProspecting } from "./stormy-prospecting.server";
import { allowedTools, routeIntent, STORMY_SKILLS, WRITE_TOOLS } from "./stormy-skills";
import { defaultScope, type Role } from "./permissions";

// Synthetic fixtures only: masked rep names, made-up coordinates.
const reps = (n: number, role = "sales"): ProspectRep[] => Array.from({ length: n }, (_, i) => ({ user_id: `00000000-0000-4000-8000-00000000000${i + 1}`, name: `Rep ${String.fromCharCode(65 + i)}`, role }));
const zone = (i: number, daysLeft = 20 + i): KnockZone => ({ id: `2026-01-0${i + 1}:1${i},2${i}`, day: `2026-01-0${i + 1}`, lat: 40 + i / 10, lng: -75 - i / 10, inches: 2 - i / 10, cells: 9 - i, deadline: `2027-01-0${i + 1}`, daysLeft });
const zones = (n: number) => Array.from({ length: n }, (_, i) => zone(i));
const base = (over: Partial<ProspectInput> = {}): ProspectInput => ({
  date: "2026-12-23", timezone: "America/New_York", timezoneNote: "", scope: "company", center: { lat: 40, lng: -75, label: "Test home (company home area on this device)" },
  settings: { miles: 30, claimMonths: 12, warnDays: 120 }, zones: zones(6), reps: reps(5), saved: [], existingPlans: [], activeMemberIds: reps(5).map((r) => r.user_id), goals: emptyPlanGoals(), ...over,
});
const existing = (over: Partial<ProspectExistingPlan>): ProspectExistingPlan => ({ id: "p1", status: "draft", title: "Earlier plan", audience_type: "members", team_id: null, created_by: "x", territory_id: null, target_area: "Somewhere", recipient_ids: [], ...over });

describe("Stormy prospecting recommendation", () => {
  it("gives exactly five reps five different areas in the existing ranking order", () => {
    const plan = buildProspectingPlan(base());
    expect(plan.assignments).toHaveLength(5);
    expect(plan.assignments.map((row) => row.zone?.id)).toEqual(zones(5).map((z) => z.id));
    expect(new Set(plan.assignments.map((row) => row.zone?.id)).size).toBe(5);
    expect(plan.spareZones.map((z) => z.id)).toEqual([zone(5).id]);
  });
  it("does not invent areas when there are fewer zones than reps", () => {
    const plan = buildProspectingPlan(base({ zones: zones(3) }));
    expect(plan.assignments.filter((row) => row.zone)).toHaveLength(3);
    expect(plan.assignments.slice(3).every((row) => row.zone === null && /None was invented/.test(row.notes.join(" ")))).toBe(true);
    expect(plan.notes.join(" ")).toMatch(/Only 3 distinct/);
    expect(prospectRepDraft(plan, plan.assignments[4]!)).toBeNull();
  });
  it("says plainly when no stored hail history qualifies", () => {
    const plan = buildProspectingPlan(base({ zones: [] }));
    expect(plan.zonesFound).toBe(0);
    expect(plan.assignments.every((row) => row.zone === null)).toBe(true);
    expect(plan.notes.join(" ")).toMatch(/No areas were invented/);
    expect(buildProspectingPlan(base({ partialData: true })).notes.join(" ")).toMatch(/may be incomplete/);
  });
  it("labels areas by coordinates or a saved list name only, and always carries the limits", () => {
    const plan = buildProspectingPlan(base({ saved: [{ id: zone(1).id, place: "Saved List One", done: false }] }));
    expect(plan.assignments[0]!.zone).toMatchObject({ labelKind: "coordinates", label: "Area near 40.000, -75.000 (map coordinates)", stormDate: "2026-01-01", radarEstimatedInches: 2, assumedDaysLeft: 20 });
    expect(plan.assignments[1]!.zone).toMatchObject({ labelKind: "saved_place", label: "Saved List One (saved canvassing list)" });
    expect(plan.disclaimers.join(" ")).toContain("verify actual individual policy/claim requirements; not established damage or eligibility");
    expect(plan.disclaimers.join(" ")).toContain("not turn-by-turn routing or a verified door list");
  });
  it("leaves out worked areas and areas already on a plan for that date, and never duplicates a rep's plan", () => {
    const all = reps(5);
    const plan = buildProspectingPlan(base({
      saved: [{ id: zone(0).id, place: "Worked", done: true }],
      existingPlans: [existing({ territory_id: zone(1).id, recipient_ids: [all[0]!.user_id], status: "published", title: "Rep A plan" })],
    }));
    expect(plan.excluded).toEqual({ worked: 1, alreadyAssigned: 1 });
    expect(plan.assignments[0]).toMatchObject({ existingPlan: { id: "p1", status: "published" }, zone: { id: zone(1).id } });
    expect(prospectRepDraft(plan, plan.assignments[0]!)).toBeNull();
    const others = plan.assignments.slice(1).map((row) => row.zone?.id);
    expect(others).toEqual([zone(2).id, zone(3).id, zone(4).id, zone(5).id]);
    expect(others).not.toContain(zone(0).id);
  });
  it("flags plans whose recipients have left the company", () => {
    const plan = buildProspectingPlan(base({ existingPlans: [existing({ recipient_ids: ["gone-user"] })] }));
    expect(plan.stalePlans).toEqual([{ id: "p1", title: "Earlier plan", staleRecipients: 1 }]);
    expect(buildProspectingPlan(base({ scope: "none", reps: reps(1), activeMemberIds: null, existingPlans: [existing({ recipient_ids: ["gone-user"] })] })).stalePlans).toEqual([]);
  });
  it("uses the real roster and says when it differs from the number asked about", () => {
    expect(buildProspectingPlan(base({ reps: reps(3), requestedReps: 5 })).notes.join(" ")).toMatch(/asked about 5 salespeople; the authorized roster shows 3/);
    expect(buildProspectingPlan(base({ requestedReps: 5 })).notes.join(" ")).not.toMatch(/asked about/);
  });
});

describe("Prospecting scope", () => {
  const members: ProspectRep[] = [...reps(2), { user_id: "m", name: "Manager", role: "sales_manager" }, { user_id: "o", name: "Office", role: "office" }];
  it("owners and managers plan only for sales reps they are authorized to see", () => {
    expect(prospectRoster("company", "o", members, false).map((m) => m.name)).toEqual(["Rep A", "Rep B"]);
    expect(prospectRoster("managed_teams", "m", members, true).map((m) => m.name)).toEqual(["Rep A", "Rep B", "Manager"]);
  });
  it("a rep sees only themselves and cannot assign anyone", () => {
    const self = reps(2)[1]!;
    expect(prospectRoster("none", self.user_id, members, true)).toEqual([self]);
    const plan = buildProspectingPlan(base({ scope: "none", reps: [self], activeMemberIds: null }));
    expect(plan.canAssign).toBe(false);
    expect(prospectRepDraft(plan, plan.assignments[0]!)).toBeNull();
    expect(prospectTeamDraft(plan, { id: "t", name: "Team" })).toBeNull();
    expect(plan.notes.join(" ")).toMatch(/read-only view/);
  });
  it("refuses a person who is not a member of the company before reading anything else", async () => {
    const calls: string[] = [];
    const denied = { from: (table: string) => { calls.push(table); const q: Record<string, unknown> = {}; for (const m of ["select", "eq", "order", "limit", "in"]) q[m] = () => q; q["maybeSingle"] = async () => ({ data: null, error: null }); return q; } };
    await expect(loadProspecting(denied as never, "outsider", "c0000000-0000-4000-8000-000000000001", { day: "tomorrow" })).rejects.toThrow("not a member");
    expect(calls).toEqual(["company_members"]);
  });
});

describe("Prospecting dates and window assumptions", () => {
  it("resolves the day against the company-local date and rejects past or far dates", () => {
    expect(resolveProspectDate(undefined, "2026-12-22")).toBe("2026-12-23");
    expect(resolveProspectDate("today", "2026-12-31")).toBe("2026-12-31");
    expect(resolveProspectDate("Tomorrow", "2026-12-31")).toBe("2027-01-01");
    expect(resolveProspectDate("2026-12-21", "2026-12-22")).toBeNull();
    expect(resolveProspectDate("2027-02-01", "2026-12-22")).toBeNull();
    expect(resolveProspectDate("next week", "2026-12-22")).toBeNull();
  });
  it("keeps the editable Where to Knock defaults and ranges, measured from the plan date", () => {
    expect(cleanKnockSettings({})).toEqual({ miles: 30, claimMonths: 12, warnDays: 120 });
    expect(cleanKnockSettings({ miles: 500, claimMonths: 1, warnDays: 60 })).toEqual({ miles: 75, claimMonths: 6, warnDays: 60 });
    const cells = [{ lat: 40, lng: -75, inches: 1.5 }];
    const ranked = knockZones([{ day: "2026-01-10", cells }], "2026-12-23", 12, 120);
    expect(ranked[0]).toMatchObject({ deadline: "2027-01-10", daysLeft: 18 });
    expect(knockZones([{ day: "2026-01-10", cells }], "2026-12-23", 6, 120)).toEqual([]);
  });
});

describe("Manager hand-off into the Daily Team Plan", () => {
  it("prefills an unsaved per-rep form with provenance that still needs manager review", () => {
    const plan = buildProspectingPlan(base());
    const draft = prospectRepDraft(plan, plan.assignments[0]!)!;
    expect(draft).toMatchObject({ plan_date: "2026-12-23", audience_type: "members", member_ids: [reps(1)[0]!.user_id], target_lat: 40, target_lng: -75, territory: { id: zone(0).id, source: PROSPECT_SOURCE, source_date: "2026-01-01", kind: "storm_zone" } });
    expect(draft.instructions).toContain(PROSPECT_DISCLAIMER);
    expect("status" in draft).toBe(false);
    // Meeting place and targets are deliberately left for the manager, so it cannot be saved unreviewed.
    expect(validateDailyPlan(draft).join(" ")).toMatch(/meeting location/);
    expect(validateDailyPlan({ ...draft, meeting_location: "Office", goals: { ...draft.goals, daily_doors: 40 } })).toEqual([]);
  });
  it("gives a team manager one team plan listing each rep's area", () => {
    const plan = buildProspectingPlan(base({ scope: "managed_teams", reps: reps(2) }));
    expect(prospectRepDraft(plan, plan.assignments[0]!)).toBeNull();
    const draft = prospectTeamDraft(plan, { id: "11111111-1111-4111-8111-111111111111", name: "North" })!;
    expect(draft).toMatchObject({ audience_type: "team", team_id: "11111111-1111-4111-8111-111111111111", member_ids: [] });
    expect(draft.instructions).toMatch(/- Rep A: .*\n- Rep B: /);
  });
});

describe("Stormy prospecting capability", () => {
  const canFor = (role: Role) => (area: Parameters<typeof defaultScope>[1], action: Parameters<typeof defaultScope>[2]) => defaultScope(role, area, action) !== "none";
  it("routes the example request to the read-only prospecting skill", () => {
    expect(routeIntent("Stormy, where should my five salespeople prospect tomorrow?")?.id).toBe("prospecting");
    const skill = STORMY_SKILLS.find((s) => s.id === "prospecting")!;
    expect(skill.tools).toEqual(["prospectingPlan"]);
    expect(skill.writes ?? []).toEqual([]);
    expect(WRITE_TOOLS.has("prospectingPlan")).toBe(false);
    expect(allowedTools(canFor("owner")).has("prospectingPlan")).toBe(true);
    expect(allowedTools(canFor("crew")).has("prospectingPlan")).toBe(false);
  });
  it("never saves, publishes or sends on its own", () => {
    for (const file of ["stormy-prospecting.ts", "stormy-prospecting.server.ts", "stormy-prospecting.functions.ts"]) {
      const source = readFileSync(`src/lib/${file}`, "utf8");
      expect(source).not.toMatch(/save_daily_plan|saveDailyPlan|\.insert\(|\.update\(|\.upsert\(|\.delete\(|\.rpc\(|fetch\(|sendTemplateEmail/);
    }
    expect(readFileSync("src/components/app/PlanProspecting.tsx", "utf8")).not.toMatch(/saveDailyPlan|saveDailyPlanSeries/);
  });
});
