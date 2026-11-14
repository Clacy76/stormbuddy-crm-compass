import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeTeamEmail } from "./team-invites";
import { normalizeSandboxCode, sandboxInviteEmailAllowed } from "./sandbox-rules";

const FAILURE = "That sandbox code and email could not be verified. Check the details or ask your StormBuddy partner manager for a new code.";

async function sha256Hex(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Validates a supplier training code before allowing its verified-email account setup. */
export const requestSandboxCodeLink = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: z.string().min(3).max(128), email: z.string().trim().email().max(320) }).parse(value))
  .handler(async ({ data }) => {
    let code = "";
    let email = "";
    try {
      code = normalizeSandboxCode(data.code);
      email = normalizeTeamEmail(data.email);
    } catch {
      return { ok: false, message: FAILURE };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const digest = await sha256Hex(code.replace(/\s/g, ""));
    const [inviteResult, partnerResult] = await Promise.all([
      supabaseAdmin.from("sandbox_invites").select("partner,rep_email,allow_forwarding,used_by,expires_at").eq("code", code).maybeSingle(),
      supabaseAdmin.from("partner_access_codes").select("partner,status,expires_at").eq("code_hash", digest).maybeSingle(),
    ]);
    if (inviteResult.error || partnerResult.error) {
      console.error("Sandbox enrollment validation failed", inviteResult.error?.message ?? partnerResult.error?.message);
      return { ok: false, message: FAILURE };
    }
    const invite = inviteResult.data;
    const inviteAllowed = Boolean(invite && ["SRS", "ABC"].includes(invite.partner) && !invite.used_by && Date.parse(invite.expires_at) > Date.now()
      && sandboxInviteEmailAllowed({ accountEmail: email, invitedEmail: invite.rep_email, allowForwarding: invite.allow_forwarding }));
    const partner = partnerResult.data;
    const partnerAllowed = Boolean(partner && ["SRS", "ABC"].includes(partner.partner) && partner.status === "active" && (!partner.expires_at || Date.parse(partner.expires_at) > Date.now()));
    if (!inviteAllowed && !partnerAllowed) return { ok: false, message: FAILURE };

    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) return { ok: false, message: FAILURE };
    const auth = createClient(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: { fetch: (request, init) => {
        const headers = new Headers(typeof Request !== "undefined" && request instanceof Request ? request.headers : undefined);
        if (init?.headers) new Headers(init.headers).forEach((value, name) => headers.set(name, value));
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(request, { ...init, headers });
      } },
    });
    const origin = new URL(getRequest().url).origin;
    const { error } = await auth.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: `${origin}/sandbox/redeem` } });
    if (error) {
      console.error("Authorized sandbox email was not accepted", error.message);
      return { ok: false, message: "The setup email could not be sent. Your code is still saved; try again or ask your partner manager for help." };
    }
    return { ok: true, message: "Check your email for the secure sandbox setup link. It expires and works only once." };
  });

export const redeemSandboxCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({ code: z.string().min(3).max(128) }).parse(value))
  .handler(async ({ data, context }) => {
    const code = normalizeSandboxCode(data.code);
    const { data: companyId, error } = await context.supabase.rpc("accept_sandbox_invite", { _code: code });
    if (error || !companyId) throw new Error(error?.message ?? "That sandbox code is invalid, used or expired");
    return { companyId };
  });
