// First on the Door voice allowance — per-company monthly pool shared with any
// future Jackie allowance so customers are never double-charged. No calls are
// placed from here; this is the usage ledger, balance and overage-preference
// layer that the voice provider integration writes to once the tier is
// approved and activated. First on the Door subscription fees remain
// UNAPPROVED and disabled for live checkout.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { COMMERCIAL_TERMS_VERSION, VOICE_TERMS, callCountsTowardUsage, voiceUsageState } from "./commercial-terms";

type Ctx = { supabase: any; userId: string };

/** Monthly billing cycle anchor: first of the current UTC month. */
export function currentCycleStart(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

async function requireVoiceRole(ctx: Ctx, companyId: string, write: boolean): Promise<void> {
  const { data: ok } = write
    ? await ctx.supabase.rpc("has_company_role", { _company: companyId, _roles: ["owner"] })
    : await ctx.supabase.rpc("is_member", { _company: companyId });
  if (!ok) throw new Error(write ? "Only the company owner can change voice overage settings" : "Not a member of this company");
}

/** Per-company voice balance for the current cycle: usage, remaining, alerts, overage state. */
export const getVoiceUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    await requireVoiceRole(ctx, data.companyId, false);
    const cycle = currentCycleStart();
    const { data: calls } = await ctx.supabase
      .from("voice_usage")
      .select("connected, is_retry, connected_seconds")
      .eq("company_id", data.companyId)
      .eq("product", "outbound_jackie") // inbound receptionist minutes are a separate allowance
      .eq("cycle_start", cycle);
    const connectedSeconds = (calls ?? []).reduce(
      (sum: number, c: any) => sum + (callCountsTowardUsage(c) ? c.connected_seconds : 0), 0,
    );
    const { data: settings } = await ctx.supabase
      .from("voice_company_settings")
      .select("*")
      .eq("company_id", data.companyId)
      .maybeSingle();
    const state = voiceUsageState(connectedSeconds, {
      overageEnabled: settings?.overage_enabled ?? false,
      overageCapCents: settings?.overage_cap_cents ?? null,
    });
    return {
      cycleStart: cycle,
      termsVersion: COMMERCIAL_TERMS_VERSION,
      terms: VOICE_TERMS,
      tierStatus: "proposed_unapproved" as const,
      ...state,
    };
  });

/**
 * Owner-only: enable/disable metered overage. Enabling requires explicit
 * approval of the current $0.30/minute rate and a positive spending cap.
 * Default stays paused-at-exhaustion.
 */
export const setVoiceOverage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; enabled: boolean; capCents?: number | undefined; rateApproved: boolean }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "setVoiceOverage", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireVoiceRole(ctx, data.companyId, true);
    if (data.enabled) {
      if (!data.rateApproved) throw new Error("You must explicitly approve the $0.30 per additional minute rate");
      if (!data.capCents || data.capCents <= 0) throw new Error("A positive monthly overage spending cap is required");
    }
    const { error } = await ctx.supabase.from("voice_company_settings").upsert({
      company_id: data.companyId,
      overage_enabled: data.enabled,
      overage_cap_cents: data.enabled ? Math.floor(data.capCents!) : null,
      rate_approved_at: data.enabled ? new Date().toISOString() : null,
      terms_version: data.enabled ? COMMERCIAL_TERMS_VERSION : null,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Record a connected call against the shared pool. Idempotent by provider
 * call id — duplicate callbacks/retries never double-charge. Ringing and
 * unanswered calls record zero seconds. Domestic US only initially.
 */
export const recordVoiceCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; callId: string; connected: boolean; connectedSeconds: number; isRetry?: boolean | undefined; destinationCountry?: string | undefined; source?: string | undefined }) => d)
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "recordVoiceCall", data.companyId);
    const ctx = context as unknown as Ctx;
    await requireVoiceRole(ctx, data.companyId, true);
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(data.callId)) throw new Error("Invalid call id");
    if ((data.destinationCountry ?? "US") !== "US") throw new Error("Voice allowance is domestic US only at launch");
    const { error } = await ctx.supabase.from("voice_usage").upsert({
      company_id: data.companyId,
      cycle_start: currentCycleStart(),
      call_id: data.callId,
      connected: data.connected,
      is_retry: data.isRetry ?? false,
      connected_seconds: data.connected ? Math.max(0, Math.floor(data.connectedSeconds)) : 0,
      destination_country: "US",
      source: "first_on_door",
      product: "outbound_jackie",
    }, { onConflict: "company_id,call_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
