import { describe, expect, it } from "vitest";
import { acknowledgementProgress, briefingSignal, currentAcknowledgement, dailyPlanManageScope, dateForTimeZone, emptyPlanGoals, emptyPlanTerritory, mondayForDate, parsePlanList, plansForToday, unreadLeadershipPlans, validateDailyPlan, weekDates, type DailyPlan, type DailyPlanInput } from "./daily-plan";

const valid: DailyPlanInput = {
  title: "Morning canvass", plan_date: "2026-11-16", start_time: "08:00", end_time: "12:00", timezone: "America/Chicago",
  meeting_location: "Office", target_area: "Main Street", target_lat: 33.1, target_lng: -96.7,
  instructions: "Check in before knocking.", checklist: ["Safety check"], materials: ["Clipboards"], audience_type: "members", team_id: null,
  member_ids: ["00000000-0000-0000-0000-000000000001"],
  series_id: null, week_start: null, territory: emptyPlanTerritory(), goals: { ...emptyPlanGoals(), daily_doors: 20 },
};
const plan = (patch: Partial<DailyPlan>): DailyPlan => ({ ...valid, id: "p1", company_id: "c1", status: "published", created_by: "u1", updated_by: "u1", created_at: "", updated_at: "", ...patch });

describe("daily plan rules", () => {
  it("accepts a complete selected-member plan", () => expect(validateDailyPlan(valid)).toEqual([]));
  it("requires end after start on the same local plan date", () => expect(validateDailyPlan({ ...valid, end_time: "07:59" })).toContain("End time must be after start time on the plan date."));
  it("rejects invalid timezones instead of assuming UTC", () => expect(validateDailyPlan({ ...valid, timezone: "Mars/Olympus" })).toContain("Enter a valid IANA timezone, such as America/Chicago."));
  it("rejects impossible calendar dates", () => expect(validateDailyPlan({ ...valid, plan_date: "2026-02-31" })).toContain("Enter a valid plan date."));
  it("requires selected recipients", () => expect(validateDailyPlan({ ...valid, member_ids: [] })).toContain("Select at least one teammate."));
  it("requires a team for team assignment", () => expect(validateDailyPlan({ ...valid, audience_type: "team" })).toContain("Choose a team."));
  it("rejects partial or nonfinite map coordinates", () => {
    expect(validateDailyPlan({ ...valid, target_lat: null })).toContain("Target coordinates must come from a valid address suggestion.");
    expect(validateDailyPlan({ ...valid, target_lat: Number.NaN })).toContain("Target coordinates must come from a valid address suggestion.");
  });
  it("requires instructions and a target area", () => {
    expect(validateDailyPlan({ ...valid, instructions: " " })).toContain("Enter work instructions.");
    expect(validateDailyPlan({ ...valid, target_area: " " })).toContain("Enter a target knocking area or address.");
  });
  it("enforces list limits", () => expect(validateDailyPlan({ ...valid, checklist: Array.from({ length: 41 }, (_, i) => String(i)) })).toContain("Keep each list to 40 items of 300 characters or fewer."));
  it("uses each plan's timezone for today across a UTC boundary", () => {
    const now = new Date("2026-11-17T02:00:00Z");
    expect(dateForTimeZone(now, "America/Chicago")).toBe("2026-11-16");
    expect(plansForToday([plan({})], now)).toHaveLength(1);
    expect(plansForToday([plan({ timezone: "UTC" })], now)).toHaveLength(0);
  });
  it("never shows drafts in today's staff assignments", () => expect(plansForToday([plan({ status: "draft" })], new Date("2026-11-16T15:00:00Z"))).toHaveLength(0));
  it("trims one-per-line checklist and material entries", () => expect(parsePlanList(" Safety \n\n Clipboards \n")).toEqual(["Safety", "Clipboards"]));
  it("counts current-version acknowledgements only from current recipients", () => expect(acknowledgementProgress(plan({ updated_at: "2026-11-16T18:00:00Z" }), [{ plan_id: "p1", user_id: "u1" }, { plan_id: "p1", user_id: "u2" }], [{ plan_id: "p1", user_id: "u1", acknowledged_at: "2026-11-16T18:01:00Z" }, { plan_id: "p1", user_id: "removed", acknowledged_at: "2026-11-16T18:01:00Z" }])).toEqual({ assigned: 2, acknowledged: 1 }));
  it("requires a fresh Got it after an update while retaining the earlier response", () => {
    const updated = plan({ updated_at: "2026-11-16T18:05:00Z" });
    const earlier = [{ plan_id: "p1", user_id: "sales", acknowledged_at: "2026-11-16T18:00:00Z" }];
    expect(currentAcknowledgement(updated, earlier, "sales")).toBeUndefined();
    expect(acknowledgementProgress(updated, [{ plan_id: "p1", user_id: "sales" }], earlier)).toEqual({ assigned: 1, acknowledged: 0 });
    expect(currentAcknowledgement(updated, [{ plan_id: "p1", user_id: "sales", acknowledged_at: "2026-11-16T18:06:00Z" }], "sales")?.acknowledged_at).toBe("2026-11-16T18:06:00Z");
  });
  it("maps only owner/admin to company publishing and sales/production managers to managed teams", () => {
    expect(dailyPlanManageScope("owner")).toBe("company");
    expect(dailyPlanManageScope("admin")).toBe("company");
    expect(dailyPlanManageScope("sales_manager")).toBe("managed_teams");
    expect(dailyPlanManageScope("pm")).toBe("managed_teams");
    expect(dailyPlanManageScope("sales")).toBe("none");
    expect(dailyPlanManageScope("crew")).toBe("none");
  });
  it("marks an assigned published plan unread until its current version is read", () => {
    const current = plan({ updated_at: "2026-11-16T18:00:00Z" });
    expect(unreadLeadershipPlans([current], [{ plan_id: "p1", user_id: "sales" }], [], "sales")).toHaveLength(1);
    expect(unreadLeadershipPlans([current], [{ plan_id: "p1", user_id: "sales" }], [{ plan_id: "p1", user_id: "sales", read_at: "2026-11-16T18:00:00Z" }], "sales")).toHaveLength(0);
  });
  it("makes a later plan update unread again without changing acknowledgement", () => {
    const updated = plan({ updated_at: "2026-11-16T18:05:00Z" });
    expect(unreadLeadershipPlans([updated], [{ plan_id: "p1", user_id: "sales" }], [{ plan_id: "p1", user_id: "sales", read_at: "2026-11-16T18:00:00Z" }], "sales")).toHaveLength(1);
  });
  it("does not mark drafts or another recipient's plan unread for this user", () => {
    expect(unreadLeadershipPlans([plan({ status: "draft" })], [{ plan_id: "p1", user_id: "sales" }], [], "sales")).toHaveLength(0);
    expect(unreadLeadershipPlans([plan({})], [{ plan_id: "p1", user_id: "crew" }], [], "sales")).toHaveLength(0);
  });
  it("builds consistent Monday-Sunday daily assignments without duplicate dates", () => {
    expect(mondayForDate("2026-11-15")).toBe("2026-11-09");
    expect(weekDates("2026-11-16", [4, 0, 2, 0])).toEqual(["2026-11-16", "2026-11-18", "2026-11-20"]);
    expect(weekDates("2026-11-16", [7, -1, Number.NaN])).toEqual([]);
    expect(validateDailyPlan({ ...valid, series_id: "series", week_start: "2026-11-16", plan_date: "2026-11-23" })).toContain("Daily assignments must remain inside their Monday–Sunday week.");
  });
  it("requires explicit nonzero targets and real provenance for suggested territories", () => {
    expect(validateDailyPlan({ ...valid, goals: emptyPlanGoals() })).toContain("Set at least one weekly or daily activity target.");
    expect(validateDailyPlan({ ...valid, goals: { ...valid.goals, daily_doors: -1 } })).toContain("Targets must be whole numbers between 0 and 100,000.");
    expect(validateDailyPlan({ ...valid, territory: { id: "zone-1", label: "A", source: "", source_date: null, kind: "storm_zone" } })).toContain("A suggested territory needs its real source and source date.");
  });
  it("gives green leadership precedence while retaining the blue pending-task badge", () => {
    expect(briefingSignal(1, 3)).toEqual({ tone: "leadership", showPendingBadge: true });
    expect(briefingSignal(0, 3)).toEqual({ tone: "tasks", showPendingBadge: true });
    expect(briefingSignal(0, 0)).toEqual({ tone: "none", showPendingBadge: false });
  });
});
