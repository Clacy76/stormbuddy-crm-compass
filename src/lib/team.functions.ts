import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canManageCompanyMembers, newTeamInviteCode, normalizeTeamEmail, teamInviteFailureNote, teamInviteLink, TEAM_INVITE_ROLES, workspaceSeatLimit, type TeamDeliveryStatus, type TeamInvite, type TeamOverview } from "./team-invites";

const companyInput = z.object({ companyId: z.string().uuid() });
const inviteInput = companyInput.extend({ email: z.string().trim().email().max(320), role: z.enum(TEAM_INVITE_ROLES) });
const resendInput = z.object({ code: z.string().regex(/^[A-Fa-f0-9]{64}$/) });

type InviteRow = {
  code: string; company_id: string; email: string | null; role: string; expires_at: string; created_at: string;
  used_at: string | null; revoked_at: string | null; last_sent_at: string | null; delivery_status: string; delivery_note: string;
};

function inviteDto(row: InviteRow): TeamInvite & { company_id: string } {
  return {
    code: row.code, company_id: row.company_id, email: row.email, role: row.role, expires_at: row.expires_at,
    created_at: row.created_at, used_at: row.used_at, revoked_at: row.revoked_at, last_sent_at: row.last_sent_at,
    delivery_status: row.delivery_status as TeamDeliveryStatus, delivery_note: row.delivery_note,
  };
}

async function deliverInvite(row: InviteRow, companyName: string, isSandbox: boolean) {
  const invite = inviteDto(row);
  const link = teamInviteLink(invite.code);
  let status: TeamDeliveryStatus = "failed";
  let note = "Invitation saved, but the configured sender did not accept the email. Share the invitation link directly or repair email setup before resending.";
  try {
    const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
    const result = await sendTemplateEmail("team-invite", invite.email ?? "", {
      templateData: { companyName, role: invite.role, link, sandbox: isSandbox, expires: new Date(invite.expires_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) },
      idempotencyKey: `team-invite-${invite.code}`,
    });
    if (result.sent) {
      status = "sent";
      note = "The configured sender accepted the email. Inbox delivery is not guaranteed; the invitation remains pending until accepted.";
    } else {
      status = "suppressed";
      note = "The recipient has opted out or is suppressed. The invitation is saved; share the link directly only after confirming they want it.";
    }
  } catch (error) {
    note = teamInviteFailureNote(error);
    console.error("Team invitation email was not accepted", error instanceof Error ? error.message : "unknown error");
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error: updateError } = await supabaseAdmin.from("company_invites").update({
    delivery_status: status,
    delivery_note: note,
    last_sent_at: status === "sent" ? new Date().toISOString() : null,
  }).eq("company_id", invite.company_id).eq("code", invite.code);
  if (updateError) console.error("Team invitation delivery status could not be recorded", updateError.message);
  return { invite, link, delivery: { status, note, statusRecorded: !updateError } };
}

export const getTeamOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => companyInput.parse(input))
  .handler(async ({ data, context }): Promise<TeamOverview> => {
    const { supabase, userId } = context;
    const { data: membership, error: membershipError } = await supabase.from("company_members").select("role, companies(name, is_sandbox)").eq("company_id", data.companyId).eq("user_id", userId).maybeSingle();
    if (membershipError || !membership) throw new Error("You are not a member of this company");
    const company = membership.companies as { name: string; is_sandbox: boolean } | null;
    const isSandbox = company?.is_sandbox ?? false;
    const canManage = canManageCompanyMembers(membership.role);
    const [membersResult, invitesResult, billingResult] = await Promise.all([
      supabase.from("company_members").select("user_id, role, created_at").eq("company_id", data.companyId).order("created_at"),
      canManage ? supabase.from("company_invites").select("code, email, role, expires_at, created_at, used_at, revoked_at, last_sent_at, delivery_status, delivery_note").eq("company_id", data.companyId).order("created_at", { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      supabase.from("billing_entitlements").select("environment, status, product_area, seat_limit, current_period_end").eq("company_id", data.companyId).eq("product_area", "crm"),
    ]);
    if (membersResult.error || invitesResult.error || billingResult.error) throw new Error("Could not load the company team");
    const ids = (membersResult.data ?? []).map((member) => member.user_id);
    const profilesResult = ids.length ? await supabase.from("profiles").select("id, display_name, email").in("id", ids) : { data: [], error: null };
    if (profilesResult.error) throw new Error("Could not load member profiles");
    const profiles = profilesResult.data ?? [];
    const seatLimit = workspaceSeatLimit(billingResult.data ?? [], isSandbox);
    return {
      companyId: data.companyId,
      isSandbox,
      canManage: Boolean(canManage),
      members: (membersResult.data ?? []).map((member) => {
        const profile = profiles.find((row) => row.id === member.user_id);
        return { ...member, name: profile?.display_name || profile?.email || "Company member", email: profile?.email ?? "" };
      }),
      invites: (invitesResult.data ?? []).map((invite) => inviteDto({ ...invite, company_id: data.companyId })),
      seatLimit,
      entitlementSource: isSandbox ? "sandbox" : seatLimit == null ? "not_synced" : "billing",
    };
  });

export const createTeamInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => inviteInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: membership, error: membershipError } = await context.supabase.from("company_members").select("role, companies(name, is_sandbox)").eq("company_id", data.companyId).eq("user_id", context.userId).maybeSingle();
    if (membershipError || !membership || !canManageCompanyMembers(membership.role)) throw new Error("Only a company owner or administrator can manage invitations");
    const company = membership.companies as { name: string; is_sandbox: boolean } | null;
    if (!company) throw new Error("Company not found");
    const { data: row, error } = await context.supabase.rpc("create_company_invite", {
      _company: data.companyId, _email: normalizeTeamEmail(data.email), _role: data.role, _code: newTeamInviteCode(),
    });
    if (error || !row) throw new Error(error?.message ?? "Invitation could not be saved");
    return deliverInvite(row as InviteRow, company.name, company.is_sandbox);
  });

export const resendTeamInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => resendInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: current, error: currentError } = await context.supabase.from("company_invites").select("company_id, companies(name, is_sandbox)").eq("code", data.code.toUpperCase()).single();
    if (currentError || !current) throw new Error("Invitation not found or you cannot manage it");
    const { data: membership, error: membershipError } = await context.supabase.from("company_members").select("role").eq("company_id", current.company_id).eq("user_id", context.userId).maybeSingle();
    if (membershipError || !membership || !canManageCompanyMembers(membership.role)) throw new Error("Only a company owner or administrator can manage invitations");
    const company = current.companies as { name: string; is_sandbox: boolean } | null;
    const { data: row, error } = await context.supabase.rpc("resend_company_invite", { _code: data.code.toUpperCase(), _new_code: newTeamInviteCode() });
    if (error || !row) throw new Error(error?.message ?? "Invitation could not be resent");
    return deliverInvite(row as InviteRow, company?.name ?? "Your company", company?.is_sandbox ?? false);
  });

export const revokeTeamInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => resendInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: current, error: currentError } = await context.supabase.from("company_invites").select("company_id").eq("code", data.code.toUpperCase()).single();
    if (currentError || !current) throw new Error("Invitation not found or you cannot manage it");
    const { data: membership, error: membershipError } = await context.supabase.from("company_members").select("role").eq("company_id", current.company_id).eq("user_id", context.userId).maybeSingle();
    if (membershipError || !membership || !canManageCompanyMembers(membership.role)) throw new Error("Only a company owner or administrator can manage invitations");
    const { error } = await context.supabase.rpc("revoke_company_invite", { _code: data.code.toUpperCase() });
    if (error) throw new Error(error.message);
    return { revoked: true };
  });

export const acceptTeamInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ token: z.string().regex(/^[A-Fa-f0-9]{64}$/) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: companyId, error } = await context.supabase.rpc("accept_invite", { _code: data.token.toUpperCase() });
    if (error || !companyId) throw new Error(error?.message ?? "This invitation could not be accepted");
    const { data: company, error: companyError } = await context.supabase.from("companies").select("is_sandbox").eq("id", companyId).single();
    if (companyError || !company) throw new Error("Invitation accepted, but the workspace could not be loaded");
    return { companyId, isSandbox: company.is_sandbox };
  });
