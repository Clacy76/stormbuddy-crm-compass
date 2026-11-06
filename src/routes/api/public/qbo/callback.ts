// QuickBooks Online OAuth2 callback. Intuit redirects here after the tenant admin
// approves access. The state parameter is a single-use, 15-minute, hashed token
// created by qbo_create_oauth_state — CSRF protection and tenant binding in one.
// This route is public (Intuit calls it), so it performs no reads beyond the state
// row and writes tokens only through the encrypted server helpers.
import { createFileRoute } from "@tanstack/react-router";

function redirect(path: string): Response {
  const origin = process.env["APP_ORIGIN"] ?? "https://newlook.stormbuddy.co";
  return new Response(null, { status: 302, headers: { Location: `${origin}${path}` } });
}

export const Route = createFileRoute("/api/public/qbo/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const realmId = url.searchParams.get("realmId");
        if (!code || !state || !realmId) return redirect("/dashboard/integrations?qbo=error");

        if (!process.env["QBO_CLIENT_ID"] || !process.env["QBO_CLIENT_SECRET"] || !process.env["QBO_TOKEN_KEY"]) {
          return redirect("/dashboard/integrations?qbo=not_configured");
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Consume the state atomically: hash match + not expired + not used.
        const hashBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state));
        const stateHash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
        const { data: row } = await supabaseAdmin
          .from("qbo_oauth_states")
          .select("id, company_id, created_by, expires_at, used_at")
          .eq("state_hash", stateHash)
          .maybeSingle();
        if (!row || row.used_at || Date.parse(row.expires_at as string) < Date.now()) {
          return redirect("/dashboard/integrations?qbo=invalid_state");
        }
        const { data: consumed } = await supabaseAdmin
          .from("qbo_oauth_states")
          .update({ used_at: new Date().toISOString() })
          .eq("id", row.id)
          .is("used_at", null)
          .select("id");
        if (!consumed || consumed.length === 0) return redirect("/dashboard/integrations?qbo=invalid_state");

        try {
          const server = await import("@/lib/qbo.server");
          const origin = process.env["APP_ORIGIN"] ?? "https://newlook.stormbuddy.co";
          const tokens = await server.exchangeCode(code, `${origin}/api/public/qbo/callback`);
          await server.storeTokens(row.company_id as string, realmId, tokens, row.created_by as string);
          await server.logEvent(row.company_id as string, "connected", `Realm ${realmId} connected; sync off until enabled`, row.created_by as string);
        } catch {
          return redirect("/dashboard/integrations?qbo=exchange_failed");
        }
        return redirect("/dashboard/integrations?qbo=connected");
      },
    },
  },
});
