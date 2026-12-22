import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { dailyPlanManageScope, dateForTimeZone, isValidTimeZone } from "./daily-plan";
import { cleanKnockSettings } from "./knock-zones";
import { loadKnockZones } from "./knock-zones.server";
import { validLatLng } from "./noaa";
import { estimateDailyTargets } from "./plan-scorecard";
import { activityTargetBasis, authorizedMembers } from "./plan-scorecard.server";
import { buildProspectingPlan, prospectRoster, resolveProspectDate, PROSPECT_MAX_DAYS_AHEAD, type ProspectExistingPlan, type ProspectingResult, type ProspectSavedPlace } from "./stormy-prospecting";

export interface ProspectRequest {
  day?: string | undefined; timezone?: string | undefined;
  home?: { lat: number; lng: number; address?: string | undefined } | undefined;
  miles?: number | undefined; claimMonths?: number | undefined; warnDays?: number | undefined;
  includeManagers?: boolean | undefined; requestedReps?: number | undefined;
}

/**
 * Reads everything as the signed-in user, so company isolation and role rules come from the database.
 * Read-only: no plan is created, published or sent, and no outside service is called.
 */
export async function loadProspecting(client: SupabaseClient<Database>, userId: string, companyId: string, request: ProspectRequest, now = new Date()): Promise<ProspectingResult> {
  const { data: membership, error: membershipError } = await client.from("company_members").select("role").eq("company_id", companyId).eq("user_id", userId).maybeSingle();
  if (membershipError || !membership) throw new Error("You are not a member of this company");
  const scope = dailyPlanManageScope(membership.role);

  const { data: recent } = await client.from("daily_plans").select("timezone,target_lat,target_lng,target_area").eq("company_id", companyId).order("updated_at", { ascending: false }).limit(20);
  let timezone = "UTC", timezoneNote = "No company-local timezone was available, so dates use UTC. Open Stormy or the Daily Team Plan on your device to use your local date.";
  if (request.timezone && isValidTimeZone(request.timezone)) { timezone = request.timezone; timezoneNote = `Dates use ${timezone}, the timezone of the device that asked.`; }
  else { const planZone = (recent ?? []).find((row) => isValidTimeZone(row.timezone))?.timezone; if (planZone) { timezone = planZone; timezoneNote = `Dates use ${timezone}, the timezone of your most recent Daily Team Plan.`; } }
  const date = resolveProspectDate(request.day, dateForTimeZone(now, timezone));
  if (!date) return { ok: false, needs: "date", reason: `Give a planning date from today through ${PROSPECT_MAX_DAYS_AHEAD} days ahead, such as "tomorrow" or YYYY-MM-DD.` };

  let center: { lat: number; lng: number; label: string } | null = null;
  if (request.home && validLatLng(Number(request.home.lat), Number(request.home.lng))) center = { lat: Number(request.home.lat), lng: Number(request.home.lng), label: `${(request.home.address ?? "").trim().slice(0, 120) || "Saved company home area"} (company home area on this device)` };
  else {
    const target = (recent ?? []).find((row) => row.target_lat !== null && row.target_lng !== null && validLatLng(Number(row.target_lat), Number(row.target_lng)));
    if (target) center = { lat: Number(target.target_lat), lng: Number(target.target_lng), label: `${target.target_area || "Saved plan target"} (target of your most recent Daily Team Plan)` };
  }
  if (!center) return { ok: false, needs: "home_area", reason: "No company home area is saved on this device and no earlier Daily Team Plan has a mapped target. Set the company home area in Storm Intelligence, then ask again." };

  const members = await authorizedMembers(client, userId, companyId);
  const reps = prospectRoster(scope, userId, members.map((member) => ({ user_id: member.user_id, name: member.name, role: member.role })), request.includeManagers === true);
  const settings = cleanKnockSettings(request);

  const [zoneResult, listResult, planResult, memberResult, basis] = await Promise.all([
    loadKnockZones(client, { lat: center.lat, lng: center.lng, ...settings }, date),
    client.from("company_records").select("data").eq("company_id", companyId).eq("kind", "knock_lists").maybeSingle(),
    client.from("daily_plans").select("id,status,title,audience_type,team_id,created_by,territory,target_area").eq("company_id", companyId).eq("plan_date", date),
    scope === "none" ? Promise.resolve({ data: null, error: null }) : client.from("company_members").select("user_id").eq("company_id", companyId),
    activityTargetBasis(client, userId, companyId, date, timezone).catch(() => null),
  ]);
  if (planResult.error) throw new Error("Plans for that date could not be read");
  const planRows = planResult.data ?? [];
  const planIds = planRows.map((row) => row.id);
  const { data: recipientRows, error: recipientError } = planIds.length ? await client.from("daily_plan_recipients").select("plan_id,user_id").eq("company_id", companyId).in("plan_id", planIds) : { data: [], error: null };
  if (recipientError) throw new Error("Plan recipients could not be read");
  const existingPlans: ProspectExistingPlan[] = planRows.map((row) => {
    const territory = row.territory as { id?: unknown } | null;
    return { id: row.id, status: row.status === "published" ? "published" : "draft", title: row.title, audience_type: row.audience_type, team_id: row.team_id, created_by: row.created_by, territory_id: typeof territory?.id === "string" ? territory.id : null, target_area: row.target_area, recipient_ids: (recipientRows ?? []).filter((recipient) => recipient.plan_id === row.id).map((recipient) => recipient.user_id) };
  });
  const rawLists: unknown = listResult.data?.data;
  const saved: ProspectSavedPlace[] = Array.isArray(rawLists) ? rawLists.flatMap((item) => {
    const row = item as { id?: unknown; place?: unknown; done?: unknown } | null;
    return row && typeof row.id === "string" ? [{ id: row.id, place: typeof row.place === "string" ? row.place : "", done: row.done === true }] : [];
  }) : [];

  return buildProspectingPlan({
    date, timezone, timezoneNote, scope, center, settings, zones: zoneResult.zones, reps, saved, existingPlans,
    activeMemberIds: memberResult.error || !memberResult.data ? null : memberResult.data.map((row) => row.user_id),
    goals: estimateDailyTargets(basis ?? { doors: 0, calls: 0, leads: 0, followups: 0, neighborhoods: 0, activeDays: 0, from: date, to: date, visibility: "" }),
    partialData: zoneResult.failedTiles > 0,
    ...(request.requestedReps !== undefined ? { requestedReps: request.requestedReps } : {}),
  });
}
