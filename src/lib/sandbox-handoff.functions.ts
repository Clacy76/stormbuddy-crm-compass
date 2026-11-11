import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { verifyHandoff } from "./sandbox-handoff";

const MESSAGES: Record<string, string> = {
  not_configured: "Sandbox handoff is not activated yet.",
  expired: "This sandbox link expired. Go back to stormbuddy.co/sandbox and enter your code again.",
};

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
