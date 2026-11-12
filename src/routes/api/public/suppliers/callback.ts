import { createFileRoute } from "@tanstack/react-router";
import { isSupplier, normalizeEnvironment } from "@/lib/supplier";

function redirect(value: string): Response {
  const origin = process.env["APP_ORIGIN"] ?? "https://newlook.stormbuddy.co";
  return new Response(null, { status: 302, headers: { Location: `${origin}/dashboard/materials?supplierConnection=${encodeURIComponent(value)}` } });
}

/** Public OAuth callback: a hashed, single-use, expiring state is the only lookup key. */
export const Route = createFileRoute("/api/public/suppliers/callback")({
  server: { handlers: { GET: async ({ request }) => {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state) return redirect("invalid");
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state)))).map((b) => b.toString(16).padStart(2, "0")).join("");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin.from("supplier_oauth_states").select("id,company_id,supplier,environment,created_by,expires_at,used_at").eq("state_hash", hash).maybeSingle();
    if (!row || row.used_at || Date.parse(row.expires_at) < Date.now()) return redirect("expired");
    const { data: consumed } = await supabaseAdmin.from("supplier_oauth_states").update({ used_at: new Date().toISOString() }).eq("id", row.id).is("used_at", null).select("id");
    if (!consumed?.length) return redirect("expired");
    try {
      if (!isSupplier(row.supplier)) return redirect("invalid");
      const supplier = row.supplier;
      const environment = normalizeEnvironment(supplier, row.environment);
      const server = await import("@/lib/supplier-auth.server");
      const origin = process.env["APP_ORIGIN"] ?? "https://newlook.stormbuddy.co";
      const tokens = await server.exchangeSupplierCode(supplier, code, `${origin}/api/public/suppliers/callback`);
      await server.storeSupplierTokens(row.company_id, supplier, environment, tokens, row.created_by);
      return redirect("connected");
    } catch (error) {
      console.error("Supplier OAuth exchange failed", error instanceof Error ? error.message : "unknown");
      return redirect("exchange_failed");
    }
  } } },
});
