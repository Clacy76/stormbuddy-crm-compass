import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeCorporateEmail, safeQxoRedirect } from "@/lib/qxo-enrollment";

export type QxoEnrollmentResult = { ok: boolean; message: string };

export const requestQxoMagicLink = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; origin: string }) => ({ email: String(input.email ?? ""), origin: String(input.origin ?? "") }))
  .handler(async ({ data }): Promise<QxoEnrollmentResult> => {
    const parsed = normalizeCorporateEmail(data.email);
    if (!parsed) return { ok: false, message: "Enter a valid work email address." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const rpc = (supabaseAdmin.rpc as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>).bind(supabaseAdmin);
    const { data: rows, error } = await rpc("authorize_qxo_enrollment", { _email: parsed.email });
    const decision = Array.isArray(rows) ? rows[0] as { allowed?: boolean; message?: string } | undefined : undefined;
    if (error) {
      console.error("QXO enrollment authorization failed", error.message);
      return { ok: false, message: "Enrollment is temporarily unavailable. Please try again later." };
    }
    if (!decision?.allowed) return { ok: false, message: decision?.message ?? "This email domain is not approved for QXO enrollment." };

    const { error: sendError } = await supabaseAdmin.auth.signInWithOtp({
      email: parsed.email,
      options: { shouldCreateUser: true, emailRedirectTo: safeQxoRedirect(data.origin) },
    });
    await rpc("record_qxo_enrollment_event", {
      _email: parsed.email,
      _action: sendError ? "magic_link_failed" : "magic_link_sent",
      _detail: sendError ? { reason: sendError.message.slice(0, 300) } : {},
    });
    if (sendError) {
      console.error("QXO magic link failed", sendError.message);
      return { ok: false, message: "We could not send the verification email. Please try again later." };
    }
    return { ok: true, message: "Check your email for a secure sign-in link. The link expires and works only once." };
  });

export const completeQxoEnrollment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ companyId: string }> => {
    const rpc = (context.supabase.rpc as unknown as (name: string) => Promise<{ data: string | null; error: { message: string } | null }>).bind(context.supabase);
    const { data, error } = await rpc("complete_qxo_enrollment");
    if (error || !data) throw new Error(error?.message ?? "Could not open the QXO demo");
    return { companyId: data };
  });
