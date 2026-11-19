import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { imageryRightsFromFlags } from "@/lib/imagery-rights";
import { hasIncludedCrmSubscription, measurementAccess } from "@/lib/billing-bridge";
import { accountOperational, effectiveScope, inviteState, measurementBlocker, nearMissEmail, norm, scopeAllows } from "@/lib/access-matrix";
import { companyScoped, platformRead, publicDiagnosticScope, requireDiagnosticScope, userScoped } from "@/lib/diagnostic-access";

/** Owner-only access inventory. Returns no passwords, hashes, tokens, invite codes or key values. */
export const getAccessMatrix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const scope = await requireDiagnosticScope(context);
    const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
    const memberRows = await companyScoped(a.from("company_members").select("user_id, company_id, role"), scope);
    if (memberRows.error) throw new Error("Access diagnostics could not load company memberships.");
    const memberUserIds = [...new Set((memberRows.data ?? []).map((row) => row.user_id))];

    const [usersRes, companies, platform, pInv, cInv, reqs, ents, grants, sandboxes, supplier, qxo, mail, phones, agents, intKeys] = await Promise.all([
      a.auth.admin.listUsers({ perPage: 500 }),
      companyScoped(a.from("companies").select("id, name"), scope),
      platformRead(scope, () => a.from("platform_roles").select("user_id, role, is_owner")),
      platformRead(scope, () => a.from("platform_admin_invites").select("email, role, expires_at, accepted_at, revoked_at, created_at")),
      companyScoped(a.from("company_invites").select("email, role, company_id, expires_at, used_at, revoked_at, delivery_status"), scope),
      companyScoped(a.from("crm_access_requests").select("email, company_name, status, created_at, company_id"), scope),
      companyScoped(a.from("billing_entitlements").select("company_id, product_area, environment, status, current_period_end"), scope),
      companyScoped(a.from("measurement_access_grants").select("id, company_id, kind, scope, reason, granted_by, granted_at, revoked_at"), scope),
      userScoped(a.from("sandbox_users").select("user_id"), scope, memberUserIds),
      companyScoped(a.from("supplier_connections").select("company_id", { count: "exact", head: true }), scope),
      companyScoped(a.from("qxo_connections").select("company_id", { count: "exact", head: true }), scope),
      userScoped(a.from("app_user_connections").select("id", { count: "exact", head: true }), scope, memberUserIds),
      companyScoped(a.from("phone_numbers").select("id", { count: "exact", head: true }), scope),
      companyScoped(a.from("phone_agents").select("id", { count: "exact", head: true }), scope),
      companyScoped(a.from("integration_keys").select("id", { count: "exact", head: true }), scope),
    ]);
    if (usersRes.error) throw new Error("Could not list sign-in accounts.");
    const failed = Object.entries({ companies, platform, pInv, cInv, reqs, ents, grants, sandboxes, supplier, qxo, mail, phones, agents, intKeys }).filter(([, r]) => r.error).map(([k]) => k);
    const controlsQuery = a.from("platform_controls").select("scope, company_id, account_enabled");
    const [overrides, controls, sandboxCos] = await Promise.all([
      companyScoped(a.from("role_permissions").select("company_id, role, scope").eq("area", "leads").eq("action", "edit"), scope),
      scope.global ? controlsQuery : controlsQuery.or(`scope.eq.global,company_id.in.(${scope.companyIds.join(",")})`),
      companyScoped(a.from("companies").select("id").eq("is_sandbox", true), scope),
    ]);
    if (overrides.error) failed.push("role_permissions");
    if (controls.error) failed.push("platform_controls");
    if (sandboxCos.error) failed.push("sandbox companies");
    if (failed.length) throw new Error(`Access diagnostics could not load: ${failed.join(", ")}. Nothing is shown rather than partial data.`);
    const coName = new Map((companies.data ?? []).map((c) => [c.id, c.name]));
    const sandboxIds = new Set((sandboxCos.data ?? []).map((c) => c.id));
    const roles = [...new Set((memberRows.data ?? []).map((m) => m.role))];
    const defaults = new Map<string, string>();
    for (const r of roles) {
      const { data, error } = await a.rpc("default_scope", { _role: r, _area: "leads", _action: "edit" });
      if (error) throw new Error(`Access diagnostics could not load the default lead scope for role ${r}.`);
      defaults.set(r, String(data ?? "none"));
    }
    const leadEditScope = (companyId: string, role: string) => effectiveScope({
      role, operational: accountOperational(controls.data ?? [], companyId),
      override: (overrides.data ?? []).find((o) => o.company_id === companyId && o.role === role)?.scope ?? null,
      defaultScope: defaults.get(role),
    });
    const providerKey = Boolean(process.env["LOVABLE_API_KEY"] && process.env["GOOGLE_MAPS_API_KEY"]);
    const now = Date.now();
    const visibleAuthUsers = scope.global ? usersRes.data.users : usersRes.data.users.filter((user) => memberUserIds.includes(user.id));
    const users = visibleAuthUsers.map((u) => {
      const mine = (memberRows.data ?? []).filter((m) => m.user_id === u.id);
      return {
        id: u.id, email: norm(u.email),
        providers: (u.app_metadata?.["providers"] as string[] | undefined) ?? [],
        confirmed: Boolean(u.email_confirmed_at), lastSignIn: u.last_sign_in_at ?? null,
        platform: scope.global ? (platform.data ?? []).filter((p) => p.user_id === u.id).map((p) => p.role + (p.is_owner ? " (owner)" : "")) : [],
        demoWorkspace: (sandboxes.data ?? []).some((s) => s.user_id === u.id),
        companies: mine.map((m) => {
          const e = (ents.data ?? []).filter((x) => x.company_id === m.company_id);
          const g = (grants.data ?? []).filter((x) => x.company_id === m.company_id);
          const leadScope = leadEditScope(m.company_id, m.role);
          const access = measurementAccess(e, g, now);
          return { companyId: m.company_id, name: coName.get(m.company_id) ?? "Unknown", role: m.role, leadScope,
            measurement: measurementBlocker({ isMember: true, canEditLeads: scopeAllows(leadScope), isSandbox: sandboxIds.has(m.company_id),
              hasSubscription: access.basis === "subscription", hasOwnerGrant: access.basis === "owner_internal", providerKeyConfigured: providerKey }) };
        }),
      };
    });
    const known = users.map((u) => u.email);
    const invites = [
      ...(pInv.data ?? []).map((i) => ({ type: "platform admin", email: norm(i.email), role: i.role, company: null as string | null, state: inviteState(i, now), expires: i.expires_at })),
      ...(cInv.data ?? []).filter((i) => i.email).map((i) => ({ type: "company", email: norm(i.email), role: i.role, company: coName.get(i.company_id) ?? null, state: inviteState(i, now), expires: i.expires_at })),
    ].map((i) => ({ ...i, hasAccount: known.includes(i.email), nearMiss: known.includes(i.email) ? null : nearMissEmail(i.email, known) }));
    const env = (k: string) => Boolean(process.env[k]);
    const rights = imageryRightsFromFlags(process.env as Record<string, string | undefined>);
    const providers = [
      { name: "Address measurement (Google Solar via connector)", scope: "platform", status: providerKey ? "configured, untested here" : "missing" },
      { name: "Google Solar general-roofing use rights", scope: "platform", status: rights.googleSolarUseReviewed ? "owner-verified" : "unverified" },
      { name: "Google satellite tracing rights", scope: "platform", status: rights.googleTracing ? "owner-verified" : "paused (unverified)" },
      { name: "Licensed ortho imagery provider", scope: "platform", status: "not connected" },
      { name: "QXO / ABC / SRS supplier connections", scope: "company", status: `${(supplier.count ?? 0) + (qxo.count ?? 0)} connected` },
      { name: "App email (own domain)", scope: "platform", status: env("LOVABLE_API_KEY") ? "configured" : "missing" },
      { name: "Personal Gmail/Outlook mailboxes", scope: "user", status: `${mail.count ?? 0} connected; Gmail OAuth pending Google verification` },
      { name: "Stripe", scope: "platform", status: env("STRIPE_LIVE_API_KEY") ? "live key present" : env("STRIPE_SANDBOX_API_KEY") ? "test mode only" : "missing" },
      { name: "Billing bridge secret", scope: "platform", status: env("BILLING_BRIDGE_SECRET") ? "configured" : "missing" },
      { name: "Stormy AI", scope: "platform", status: env("LOVABLE_API_KEY") ? "configured" : "missing" },
      { name: "Jackie / phone agents (Twilio)", scope: "company", status: `${env("TWILIO_API_KEY") ? "key present" : "no key"}; ${phones.count ?? 0} numbers, ${agents.count ?? 0} agents` },
      { name: "Buddy Scope intake keys", scope: "company", status: `${intKeys.count ?? 0} issued` },
    ];
    return {
      scope: publicDiagnosticScope(scope),
      users, invites, requests: reqs.data ?? [],
      grants: (grants.data ?? []).map((g) => ({ ...g, company: coName.get(g.company_id) ?? "Unknown" })),
      paidCompanies: new Set((ents.data ?? []).filter((e) => hasIncludedCrmSubscription([e], now)).map((e) => e.company_id)).size,
      providers,
    };
  });

export const revokeMeasurementGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { grantId: string; reason: string }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d.grantId)) throw new Error("Invalid grant");
    return { grantId: d.grantId, reason: String(d.reason ?? "").slice(0, 300) };
  })
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("revoke_owner_internal_measurement", { _grant: data.grantId, _reason: data.reason });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const grantMeasurementAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; reason: string }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d.companyId)) throw new Error("Invalid company");
    return { companyId: d.companyId, reason: String(d.reason ?? "").slice(0, 300) };
  })
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("grant_owner_internal_measurement", { _company: data.companyId, _reason: data.reason });
    if (error) throw new Error(error.message);
    return { id };
  });
