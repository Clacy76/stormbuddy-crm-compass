import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { recentSignIn } from "@/lib/login-access";

export interface ConsolidationCompany {
  companyId: string;
  company: string;
  role: string;
  action: string;
  grantedAt?: string;
  revokedAt?: string | null;
}
export interface ConsolidationPreview {
  status: string;
  primaryEmail?: string;
  alternateEmail?: string;
  expiresAt?: string;
  companies: ConsolidationCompany[];
}

function preview(value: unknown): ConsolidationPreview {
  const p = value as ConsolidationPreview | null;
  if (!p || !Array.isArray(p.companies)) throw new Error("The consolidation preview could not be loaded.");
  return p;
}

const requestFields = "id, primary_user_id, alternate_user_id, primary_email, alternate_email, status, primary_verified_at, alternate_verified_at, completed_at, cancelled_at, revoked_at, revoke_reason, expires_at, created_at";

export const getLoginAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: auth, error: authError }, { data: memberships, error: membershipError }, { data: platform }, { data: requests, error: requestError }] = await Promise.all([
      context.supabase.auth.getUser(),
      context.supabase.from("company_members").select("company_id, role, companies(name, is_sandbox)").eq("user_id", context.userId).order("created_at"),
      context.supabase.from("platform_roles").select("role, is_owner").eq("user_id", context.userId).maybeSingle(),
      context.supabase.from("account_consolidations").select(requestFields).order("created_at", { ascending: false }),
    ]);
    if (authError || !auth.user) throw new Error("Your sign-in could not be verified.");
    if (membershipError) throw new Error(`Your company access could not be loaded: ${membershipError.message}`);
    if (requestError) throw new Error(`Your connected-account status could not be loaded: ${requestError.message}`);
    const withPreviews = await Promise.all((requests ?? []).map(async (r) => {
      const { data, error } = await context.supabase.rpc("preview_account_consolidation", { _request: r.id });
      if (error) throw new Error(`Consolidation preview failed: ${error.message}`);
      return { ...r, preview: preview(data) };
    }));
    return {
      current: {
        id: context.userId,
        email: (auth.user.email ?? "").toLowerCase(),
        providers: (auth.user.app_metadata["providers"] as string[] | undefined) ?? [],
        confirmed: Boolean(auth.user.email_confirmed_at),
        fresh: recentSignIn(context.claims["auth_time"]),
        platformRole: platform?.role ?? null,
        platformOwner: platform?.is_owner ?? false,
      },
      memberships: (memberships ?? []).map((m) => ({
        companyId: m.company_id,
        company: (m.companies as { name: string; is_sandbox: boolean } | null)?.name ?? "Unknown company",
        role: m.role,
        isSandbox: (m.companies as { name: string; is_sandbox: boolean } | null)?.is_sandbox ?? false,
      })),
      requests: withPreviews,
    };
  });

export const startLoginConsolidation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { alternateEmail: string; token: string }) => {
    if (!/^[a-f0-9]{64}$/i.test(d.token ?? "")) throw new Error("A secure handoff code is required.");
    return { alternateEmail: String(d.alternateEmail ?? "").trim().toLowerCase(), token: d.token.toLowerCase() };
  })
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("start_account_consolidation", { _alternate_email: data.alternateEmail, _token: data.token });
    if (error) throw new Error(error.message);
    return { requestId: id as string };
  });

export const verifyLoginConsolidation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string; token: string }) => ({ requestId: String(d.requestId ?? ""), token: String(d.token ?? "").toLowerCase() }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("verify_account_consolidation", { _request: data.requestId, _token: data.token });
    if (error) throw new Error(error.message);
    return preview(result);
  });

export const confirmLoginConsolidation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string }) => ({ requestId: String(d.requestId ?? "") }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("confirm_account_consolidation", { _request: data.requestId });
    if (error) throw new Error(error.message);
    return result as { granted: number; alreadyPresent: number };
  });

export const cancelLoginConsolidation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string }) => ({ requestId: String(d.requestId ?? "") }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("cancel_account_consolidation", { _request: data.requestId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const revokeLoginConsolidation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string; reason: string }) => ({ requestId: String(d.requestId ?? ""), reason: String(d.reason ?? "").slice(0, 300) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("revoke_account_consolidation", { _request: data.requestId, _reason: data.reason });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
