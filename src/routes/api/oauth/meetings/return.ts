import { createFileRoute } from "@tanstack/react-router";
import { parseMeetingOAuthReturn } from "@/lib/meeting-oauth-return";

export const Route = createFileRoute("/api/oauth/meetings/return")({
  server: { handlers: { GET: async ({ request }) => {
    const result = parseMeetingOAuthReturn(request.url);
    const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const safeJson = JSON.stringify(result).replace(/</g, "\\u003c");
    const html = `<!DOCTYPE html><html><head><title>Finishing host connection…</title><meta name="robots" content="noindex"></head><body style="font-family:sans-serif;padding:2rem"><p>${result.success ? "Connection complete, closing…" : "Failed: " + esc(result.error ?? "Unknown error")}</p><script>const r=${safeJson};const m={type:r.success?"appUserConnectorOAuthComplete":"appUserConnectorOAuthFailed",connectorId:r.connectorId,code:r.code??null,state:r.state??null,error:r.success?null:String(r.error??"oauth_failed").slice(0,120)};if(window.opener&&window.opener!==window){window.opener.postMessage(m,window.location.origin);}window.close();</script></body></html>`;
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } } },
});
