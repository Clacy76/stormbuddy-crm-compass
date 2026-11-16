import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { verifyHandoff } from "./sandbox-handoff";
import { sandboxHandoffEmailRedirect } from "./sandbox-handoff-url";

const MESSAGES: Record<string, string> = {
  not_configured: "Sandbox handoff is not activated yet.",
  expired: "This sandbox link expired. Go back to stormbuddy.co/sandbox and enter your code again.",
};

/** A signed, unexpired, email-bound website handoff can authorize first-time email setup. */
export const requestSandboxHandoffSignIn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ token: z.string().min(10).max(4096) }).parse(d))
  .handler(async ({ data }) => {
    const v = await verifyHandoff(data.token, process.env["SANDBOX_HANDOFF_SECRET"] ?? "");
    if (!v.ok) throw new Error(MESSAGES[v.reason] ?? "This sandbox link is not valid. Request a new one from stormbuddy.co/sandbox.");
    if (!v.claims.email) throw new Error("This handoff requires an existing account. Use password sign-in or request an email-bound code.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: setting, error: settingError } = await supabaseAdmin.from("sandbox_handoff_settings").select("enabled").eq("partner", v.claims.partner).maybeSingle();
    if (settingError || !setting?.enabled) throw new Error("This partner sandbox is not accepting sign-ins right now.");
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Sandbox sign-in is not configured.");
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
    const { error } = await auth.auth.signInWithOtp({
      email: v.claims.email,
      options: { shouldCreateUser: true, emailRedirectTo: sandboxHandoffEmailRedirect(origin, data.token) },
    });
    if (error) {
      console.error("Sandbox handoff email was not accepted", error.message);
      throw new Error("The setup email could not be sent. Use an existing account or request a new handoff.");
    }
    return { ok: true, message: `Check ${v.claims.email} for the one-time setup link. Open it before this five-minute sandbox handoff expires.` };
  });

export const redeemSandboxHandoff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ token: z.string().min(10).max(4096) }).parse(d))
  .handler(async ({ data, context }): Promise<{ companyId: string }> => {
    const v = await verifyHandoff(data.token, process.env["SANDBOX_HANDOFF_SECRET"] ?? "");
    if (!v.ok) throw new Error(MESSAGES[v.reason] ?? "This sandbox link is not valid. Request a new one from stormbuddy.co/sandbox.");
    const c = v.claims;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const rpc = supabaseAdmin.rpc as unknown as (n: string, a: Record<string, unknown>) => Promise<{ data: string | null; error: { message: string } | null }>;
    const { data: cid, error } = await rpc.call(supabaseAdmin, "redeem_sandbox_handoff", {
      _user: context.userId, _jti: c.jti, _partner: c.partner, _code_id: c.code_id, _email: c.email, _exp: new Date(c.exp * 1000).toISOString(),
    });
    if (error) throw new Error(error.message);
    if (!cid) throw new Error("This login can't open that sandbox. Use the work email the code was issued to, with a login that isn't part of a real company.");
    return { companyId: cid };
  });
