import { createFileRoute } from "@tanstack/react-router";

// Plain HTML landing page: posts the one-time code to the opener, which exchanges it server-side.
export const Route = createFileRoute("/api/oauth/mail/return")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const connectorId = url.searchParams.get("connector_id") ?? "";
        const code = url.searchParams.get("code") ?? "";
        const success = url.searchParams.get("success") === "true";
        const offline = url.searchParams.get("offline_access_allowed");
        // Provider error codes are safe to relay; never relay descriptions, codes, state, or credentials on failure.
        const error = (url.searchParams.get("error") ?? "").slice(0, 120) || null;
        const result = success && offline === "false" ? { success: true, connectorId, code: null }
          : success && code ? { success: true, connectorId, code }
          : { success: false, connectorId, error: error ?? (success ? "Missing code" : "Connection failed") };
        // Reason code only, so a failed connection can be diagnosed; never the code, state or description.
        if (!result.success) console.error(`Mailbox connection return failed for ${connectorId.slice(0, 40)}: ${"error" in result ? result.error : "unknown"}`);
        const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        const safeJson = JSON.stringify(result).replace(/</g, "\\u003c");
        const html = `<!DOCTYPE html><html><head><title>Finishing connection…</title><meta name="robots" content="noindex"></head><body style="font-family:sans-serif;padding:2rem">
<p>${result.success ? "Connection complete, closing…" : "Failed: " + esc(("error" in result ? result.error : "") ?? "Unknown error")}</p>
<script>const r=${safeJson};const m={type:r.success?"appUserConnectorOAuthComplete":"appUserConnectorOAuthFailed",connectorId:r.connectorId,code:r.code??null,error:r.success?null:r.error??"oauth_failed"};
if(window.opener&&window.opener!==window){window.opener.postMessage(m,window.location.origin);}window.close();</script></body></html>`;
        return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
      },
    },
  },
});
